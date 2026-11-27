// tetris.html 的离线自测：DOM/Canvas 桩 + 直接驱动游戏逻辑
// 用法： node test_tetris.js
const fs = require("fs");

const html = fs.readFileSync(__dirname + "/tetris.html", "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];
code = code.replace(
  /requestAnimationFrame\(loop\);\s*\}\)\(\);/,
  `globalThis.__api = { G, start, update, draw, drawHold, drawNext,
     spawnPiece, nextPiece, tryMove, tryRotate, hardDrop, lockPiece, holdPiece,
     collide, rotateCW, rotateCCW, finishClear, dropIntervalFor, bagPull, SOFT_DROP_INTERVAL,
     SHAPES, TYPES, COLORS, COLS, ROWS, emptyBoard };
   requestAnimationFrame(loop);})();`
);

// ---------------- Canvas 2D 桩 ----------------
const gradient = { addColorStop() {} };
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => gradient;
    if (k === "measureText") return () => ({ width: 8 });
    if (k in t) return t[k];
    return () => {};
  },
  set(t, k, v) { t[k] = v; return true; },
});

function mkEl(id) {
  const cls = new Set(id === "menu" ? ["show"] : []);
  return {
    id, textContent: "", className: "", style: {}, dataset: {}, children: [],
    _cls: cls,
    classList: {
      add: (c) => cls.add(c),
      remove: (c) => cls.delete(c),
      toggle: (c, on) => {
        if (on === undefined) cls.has(c) ? cls.delete(c) : cls.add(c);
        else if (on) cls.add(c);
        else cls.delete(c);
      },
      contains: (c) => cls.has(c),
    },
    addEventListener() {},
    getContext() { return ctxStub; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 300, height: 600 }; },
  };
}

const els = {};
["board", "hold", "next", "score", "level", "lines", "combo", "menu",
 "pause", "over", "finalScore", "btnStart", "btnRetry"]
  .forEach((id) => { els[id] = mkEl(id); });

globalThis.document = { getElementById: (id) => els[id] || (els[id] = mkEl(id)) };
globalThis.window = { devicePixelRatio: 1, addEventListener() {}, AudioContext: undefined };
globalThis.requestAnimationFrame = () => 0;

eval(code);
const A = globalThis.__api;
const G = A.G;

let fails = 0;
function check(name, cond, extra) {
  if (cond) console.log("  PASS  " + name);
  else { console.log("  FAIL  " + name + (extra ? "  " + extra : "")); fails++; }
}
const blank = () => A.emptyBoard();

// ---------------------------------------------------------------- 随机袋
console.log("\n[1] 7-bag 随机");
(function () {
  G.bag = [];                 // 清空当前袋，从整组开始统计
  const seen = [];
  for (let i = 0; i < 70; i++) seen.push(A.bagPull());
  let ok = true;
  for (let g = 0; g < 10; g++) {
    const group = seen.slice(g * 7, g * 7 + 7).sort().join("");
    if (group !== "IJLOSTZ") ok = false;
  }
  check("每 7 个一组恰好包含 7 种方块", ok, seen.slice(0, 7).join(""));
  check("方块种类齐全", A.TYPES.length === 7 && Object.keys(A.SHAPES).length === 7);
})();

// ---------------------------------------------------------------- 旋转
console.log("\n[2] 旋转");
(function () {
  let ok = true;
  for (const t of A.TYPES) {
    let m = A.SHAPES[t].map((r) => r.slice());
    const orig = JSON.stringify(m);
    for (let i = 0; i < 4; i++) m = A.rotateCW(m);
    if (JSON.stringify(m) !== orig) ok = false;

    let n = A.SHAPES[t].map((r) => r.slice());
    for (let i = 0; i < 4; i++) n = A.rotateCCW(n);
    if (JSON.stringify(n) !== orig) ok = false;
  }
  check("顺时针 / 逆时针旋转 4 次回到原状", ok);

  const T = A.SHAPES.T.map((r) => r.slice());
  const cw = A.rotateCW(T);
  const back = A.rotateCCW(cw);
  check("顺时针再逆时针可还原", JSON.stringify(back) === JSON.stringify(T));
})();

// ---------------------------------------------------------------- 碰撞
console.log("\n[3] 边界与碰撞");
(function () {
  A.start();
  G.board = blank();
  G.state = "playing";
  A.spawnPiece("O");          // O 占 2×2
  G.cur.x = 0; G.cur.y = 0;
  check("不能移出左墙", A.tryMove(-1, 0) === false);
  check("可以向右移", A.tryMove(1, 0) === true);
  G.cur.x = A.COLS - 2;
  check("不能移出右墙", A.tryMove(1, 0) === false);

  G.cur.y = A.ROWS - 2;
  check("不能穿地板", A.tryMove(0, 1) === false);

  G.board[5][5] = "I";
  G.cur.x = 4; G.cur.y = 4;
  check("撞到已有方块", A.collide(G.cur.m, 5, 5) === true);
  G.board[5][5] = null;
})();

// ---------------------------------------------------------------- 直落
console.log("\n[4] 硬降");
(function () {
  A.start();
  G.board = blank();
  G.state = "playing";
  A.spawnPiece("T");
  const before = G.score;
  A.hardDrop();
  // 落到底部：方块应在最下方，且不越界
  let occupied = [];
  for (let r = 0; r < A.ROWS; r++) for (let c = 0; c < A.COLS; c++) if (G.board[r][c]) occupied.push(r);
  check("方块已落到最底层", occupied.length > 0 && Math.max(...occupied) === A.ROWS - 1);
  check("硬降有加分", G.score > before, "score=" + G.score);
  check("落地后生成下一块", !!G.cur);
})();

// ---------------------------------------------------------------- 消行
console.log("\n[5] 消行与计分");
(function () {
  A.start();
  G.board = blank();
  G.state = "playing";
  G.level = 1;
  G.score = 0;
  G.lines = 0;
  // 第 19 行填满 4~9 列，留 0~3 给 I 型
  for (let c = 4; c < A.COLS; c++) G.board[19][c] = "J";
  G.cur = { type: "I", m: A.SHAPES.I.map((r) => r.slice()), x: 0, y: 18 };
  A.lockPiece();
  check("填满一整行会被标记消除", !!G.clear && G.clear.rows.includes(19), JSON.stringify(G.clear));
  check("消除得分 100", G.score >= 100, "score=" + G.score);
  A.finishClear();
  check("该行已被清空", G.board[19].every((v) => !v));
  check("消行数 +1", G.lines === 1, "lines=" + G.lines);
  check("棋盘始终 20 行", G.board.length === A.ROWS);
})();

// ---------------------------------------------------------------- 多行消除
console.log("\n[6] 一次消四行");
(function () {
  A.start();
  G.board = blank();
  G.state = "playing";
  G.score = 0; G.lines = 0; G.level = 1;
  // 四行都只缺第 2 列，再用竖着的 I 一次填满
  for (let r = 16; r < 20; r++) {
    for (let c = 0; c < A.COLS; c++) if (c !== 2) G.board[r][c] = "L";
  }
  const vI = A.rotateCW(A.SHAPES.I.map((r) => r.slice()));
  G.cur = { type: "I", m: vI, x: 0, y: 16 };   // 竖 I 落在相对第 2 列
  A.lockPiece();
  check("四行同时被标记", !!G.clear && G.clear.rows.length === 4, JSON.stringify(G.clear && G.clear.rows));
  const s0 = G.score;
  A.finishClear();
  check("Tetris 得分 ≥ 800", s0 >= 800, "score=" + s0);
  check("底部四行已清空", [16, 17, 18, 19].every((r) => G.board[r].every((v) => !v)));
})();

// ---------------------------------------------------------------- 等级
console.log("\n[7] 等级与速度");
(function () {
  A.start();
  G.state = "playing";
  G.lines = 0; G.level = 1;
  const t1 = A.dropIntervalFor(1);
  const t5 = A.dropIntervalFor(5);
  const t10 = A.dropIntervalFor(10);
  check("等级越高下落越快", t1 > t5 && t5 > t10, `${t1.toFixed(2)} > ${t5.toFixed(2)} > ${t10.toFixed(2)}`);
  check("最低速度有下限", A.dropIntervalFor(30) >= 0.05);
})();

// ---------------------------------------------------------------- 暂存
console.log("\n[8] 暂存（Hold）");
(function () {
  A.start();
  G.board = blank();
  G.state = "playing";
  const first = G.cur ? G.cur.type : null;
  A.holdPiece();
  check("第一次暂存会存下方块", G.hold !== null, "hold=" + G.hold);
  check("暂存后不可再存", G.canHold === false);
  const holdBefore = G.hold;
  A.holdPiece();
  check("同一块内不能连续暂存", G.hold === holdBefore);
  check("开局有当前方块", first !== null || G.cur !== null);
})();

// ---------------------------------------------------------------- 游戏结束
console.log("\n[9] 堆到顶部判定结束");
(function () {
  A.start();
  G.state = "playing";
  G.board = blank();
  for (let r = 0; r < 3; r++) for (let c = 0; c < A.COLS; c++) G.board[r][c] = "Z";
  const spawned = A.spawnPiece("O");
  check("出生即碰撞 → 生成失败", spawned === false);
  check("状态变为 over", G.state === "over", G.state);
  check("结算面板弹出", els.over._cls.has("show"));
})();

// ---------------------------------------------------------------- 渲染
console.log("\n[10] 渲染");
(function () {
  A.start();
  for (let i = 0; i < 60; i++) A.update(1 / 60);
  A.draw();
  A.drawHold();
  A.drawNext();
  check("60 帧更新 + 三块画布绘制无异常", true);
})();


// ---------------------------------------------------------------- 软降
console.log("\n[11] 软降速度与状态");
(function () {
  const SOFT = A.SOFT_DROP_INTERVAL;      // 跟着参数走，改数值不用改测试
  const ROWS = A.ROWS;

  A.start();
  G.state = "playing";
  G.board = blank();
  A.spawnPiece("T");
  G.cur.y = 0;
  G.softDrop = true;

  let frames = 0, maxJump = 0, prevY = G.cur.y;
  while (frames < 900) {
    A.update(1 / 60);
    frames++;
    if (G.board.some((r) => r.some((v) => v))) break;
    if (G.cur) { maxJump = Math.max(maxJump, G.cur.y - prevY); prevY = G.cur.y; }
  }
  const seconds = frames / 60;
  const expect = (ROWS - 3) * SOFT;       // 理论下落时间（不含锁定延迟）
  check("单帧最多只掉 1~2 格（不会瞬移）", maxJump <= 2, "maxJump=" + maxJump);
  check("到底耗时符合当前参数（≥ " + (expect * 0.9).toFixed(2) + "s）",
        seconds >= expect * 0.9, seconds.toFixed(2) + "s");

  // 按住 0.5 秒应推进 ≈ 0.5/SOFT 格
  A.start();
  G.state = "playing";
  G.board = blank();
  A.spawnPiece("T");
  G.cur.y = 0;
  G.softDrop = true;
  for (let i = 0; i < 30; i++) A.update(1 / 60);
  const moved = G.cur.y;
  const want = 0.5 / SOFT;
  check("按住 0.5 秒推进 " + Math.max(1, Math.floor(want) - 1) + "~" + Math.ceil(want + 1) + " 格",
        moved >= Math.max(1, Math.floor(want) - 1) && moved <= Math.ceil(want + 1), "y=" + moved);

  G.softDrop = false;
  const yf = G.cur.y;
  for (let i = 0; i < 10; i++) A.update(1 / 60);
  check("松开后 10 帧几乎不动", G.cur.y - yf <= 1, `Δ=${G.cur.y - yf}`);
})();

console.log("\n" + (fails === 0 ? "全部通过" : fails + " 项失败"));
process.exit(fails === 0 ? 0 : 1);
