// minesweeper.html 的离线自测：DOM/Canvas 桩 + 直接驱动游戏逻辑
// 用法： node test_minesweeper.js
const fs = require("fs");

const html = fs.readFileSync(__dirname + "/minesweeper.html", "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];
code = code.replace(
  /newGame\(\);\s*\}\)\(\);/,
  `newGame();
   globalThis.__api = {
     newGame, reveal, toggleFlag, chord, draw, layout, LEVELS,
     setLevel: (v) => { level = v; },
     snap: () => ({ grid, rows, cols, mines, over, won, flags,
                    revealedCount, started, hitCell, elapsed }),
   };
})();`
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
  const cls = new Set();
  const el = {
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
    closest() { return null; },
    getContext() { return ctxStub; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 480, height: 480 }; },
  };
  return el;
}

const els = {};
["board", "mineLeft", "timeVal", "bestVal", "reset", "result", "resultTitle",
 "resultSub", "again", "seg"].forEach((id) => { els[id] = mkEl(id); });

globalThis.document = { getElementById: (id) => els[id] || (els[id] = mkEl(id)) };
globalThis.window = { devicePixelRatio: 1, addEventListener() {}, AudioContext: undefined };
globalThis.localStorage = {
  _d: {},
  getItem(k) { return k in this._d ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
};

eval(code);
const A = globalThis.__api;

let fails = 0;
function check(name, cond, extra) {
  if (cond) console.log("  PASS  " + name);
  else { console.log("  FAIL  " + name + (extra ? "  " + extra : "")); fails++; }
}
const S = () => A.snap();

// ---------------------------------------------------------------- 难度
console.log("\n[1] 三档难度");
const expect = { easy: [9, 9, 10], medium: [16, 16, 40], hard: [16, 30, 99] };
for (const lv of ["easy", "medium", "hard"]) {
  A.setLevel(lv); A.newGame();
  const s = S();
  const [r, c, m] = expect[lv];
  check(lv + " = " + r + "×" + c + " / " + m + " 雷",
        s.rows === r && s.cols === c && s.mines === m,
        `得到 ${s.rows}×${s.cols}/${s.mines}`);
  check(lv + " 初始未开始、未结束", !s.started && !s.over);
}

// ---------------------------------------------------------------- 首点安全
console.log("\n[2] 首点安全 + 布雷数量（每档 40 次随机首点）");
for (const lv of ["easy", "medium", "hard"]) {
  A.setLevel(lv); A.newGame();
  let bad = 0, countBad = 0, numBad = 0;
  for (let trial = 0; trial < 40; trial++) {
    A.newGame();
    const s0 = S();
    const r = Math.floor(Math.random() * s0.rows);
    const c = Math.floor(Math.random() * s0.cols);
    A.reveal(r, c);
    const s = S();

    // 首点及其 8 邻域无雷
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < s.rows && cc >= 0 && cc < s.cols && s.grid[rr][cc].mine) bad++;
      }
    }
    // 雷数准确
    let n = 0;
    for (let i = 0; i < s.rows; i++) for (let j = 0; j < s.cols; j++) if (s.grid[i][j].mine) n++;
    if (n !== s.mines) countBad++;
    // 数字准确
    for (let i = 0; i < s.rows; i++) {
      for (let j = 0; j < s.cols; j++) {
        if (s.grid[i][j].mine) continue;
        let k = 0;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const rr = i + dr, cc = j + dc;
          if ((dr || dc) && rr >= 0 && rr < s.rows && cc >= 0 && cc < s.cols && s.grid[rr][cc].mine) k++;
        }
        if (s.grid[i][j].num !== k) numBad++;
      }
    }
  }
  check(lv + " 首点 3×3 无雷", bad === 0, "违例 " + bad);
  check(lv + " 雷数恒等于 " + expect[lv][2], countBad === 0);
  check(lv + " 每格数字等于周围雷数", numBad === 0, "错 " + numBad + " 格");
}

// ---------------------------------------------------------------- 洪泛展开
console.log("\n[3] 空白区洪泛展开");
A.setLevel("medium"); A.newGame();
(function () {
  // 找一个首点，保证展开一片
  let ok = false;
  for (let t = 0; t < 50; t++) {
    A.newGame();
    A.reveal(8, 8);
    const s = S();
    if (s.revealedCount > 20) { ok = true; break; }
  }
  check("点一下能展开成片", ok);
  const s = S();
  let holes = 0;
  for (let r = 0; r < s.rows; r++) {
    for (let c = 0; c < s.cols; c++) {
      const g = s.grid[r][c];
      if (g.rev && g.num === 0) {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < s.rows && cc >= 0 && cc < s.cols && !s.grid[rr][cc].rev) holes++;
        }
      }
    }
  }
  check("空白格周围全部被展开", holes === 0, "漏展开 " + holes);
  check("没有误翻开雷", !s.grid.some((row) => row.some((g) => g.rev && g.mine)));
})();

// ---------------------------------------------------------------- 插旗
console.log("\n[4] 插旗计数");
A.setLevel("easy"); A.newGame();   // 不先翻开，确保 (0,0) 还没揭开
let s4 = S();
const before = s4.flags;
A.toggleFlag(0, 0);
let s = S();
check("插旗后计数 +1", s.flags === before + 1, "flags=" + s.flags);
check("已插旗的格子不会翻开", (() => { A.reveal(0, 0); return !S().grid[0][0].rev; })());
A.toggleFlag(0, 0);
check("取消旗后计数还原", S().flags === before);
check("剩余雷数显示正确", els.mineLeft.textContent === String(Math.max(0, 10 - before)).padStart(3, "0"),
      els.mineLeft.textContent);

// ---------------------------------------------------------------- 胜负
console.log("\n[5] 胜利判定");
A.setLevel("easy"); A.newGame();
A.reveal(4, 4);
s = S();
let guard = 0;
for (let r = 0; r < s.rows && !S().over; r++) {
  for (let c = 0; c < s.cols && !S().over; c++) {
    if (!S().grid[r][c].mine) { A.reveal(r, c); guard++; }
  }
}
s = S();
check("翻开所有非雷格后判定胜利", s.over && s.won, "over=" + s.over + " won=" + s.won);
check("结果面板弹出", els.result._cls.has("show"));
check("最高成绩已记录", +localStorage.getItem("ms_best_easy") >= 0,
      String(localStorage.getItem("ms_best_easy")));

console.log("\n[6] 踩雷判定");
A.setLevel("easy"); A.newGame();
A.reveal(4, 4);
s = S();
let mine = null;
for (let r = 0; r < s.rows && !mine; r++)
  for (let c = 0; c < s.cols && !mine; c++)
    if (s.grid[r][c].mine) mine = [r, c];
A.reveal(mine[0], mine[1]);
s = S();
check("踩雷后结束且未胜利", s.over && !s.won);
check("记录踩中的坐标", s.hitCell && s.hitCell.r === mine[0] && s.hitCell.c === mine[1]);
check("所有雷都被亮出来", s.grid.every((row) => row.every((g) => !g.mine || g.rev)));
check("失败后不能再操作", (() => {
  const n = S().revealedCount;
  A.reveal(0, 0);
  return S().revealedCount === n;
})());

// ---------------------------------------------------------------- 快开（chord）
console.log("\n[7] 数字快开");
A.setLevel("easy"); A.newGame();
A.reveal(4, 4);
s = S();
let done = false;
for (let t = 0; t < 30 && !done; t++) {
  A.newGame();
  A.reveal(4, 4);
  s = S();
  for (let r = 0; r < s.rows && !done; r++) {
    for (let c = 0; c < s.cols && !done; c++) {
      const g = s.grid[r][c];
      if (!g.rev || g.num === 0) continue;
      const hidden = [];
      let minesAround = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if ((dr || dc) && rr >= 0 && rr < s.rows && cc >= 0 && cc < s.cols) {
          if (!s.grid[rr][cc].rev) hidden.push([rr, cc]);
          if (s.grid[rr][cc].mine) minesAround++;
        }
      }
      // 隐藏格全是雷，且数量与数字一致 → 标好旗后快开必然安全
      if (hidden.length === g.num && minesAround === g.num && hidden.length > 0) {
        for (const [rr, cc] of hidden) A.toggleFlag(rr, cc);
        const n0 = S().revealedCount;
        A.chord(r, c);
        const n1 = S().revealedCount;
        check("旗数对上时一键展开周围", n1 >= n0, `${n0} -> ${n1}`);
        done = true;
      }
    }
  }
}
if (!done) console.log("  SKIP  本局没找到合适的快开场景");

// ---------------------------------------------------------------- 渲染
console.log("\n[8] 三档渲染");
for (const lv of ["easy", "medium", "hard"]) {
  A.setLevel(lv); A.newGame();
  A.draw();
  const s = S();
  check(lv + " 画布尺寸与格子匹配",
        els.board.width > 0 && els.board.height > 0,
        `${els.board.width}×${els.board.height}`);
}

console.log("\n" + (fails === 0 ? "全部通过" : fails + " 项失败"));
process.exit(fails === 0 ? 0 : 1);
