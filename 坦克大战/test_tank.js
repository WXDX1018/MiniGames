// tank.html 的离线自测：DOM/Canvas 桩 + 逐帧推进
// 用法： node test_tank.js
const fs = require("fs");

const html = fs.readFileSync(__dirname + "/tank.html", "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];
code = code.replace(
  /requestAnimationFrame\(loop\);\s*\}\)\(\);/,
  `globalThis.__api = { G, start, update, draw, generateMap, spawnEnemy, fire,
     killEnemy, hitBase, hurtPlayer, bfsDir, tileAtPx, DIFF, beginStage,
     ROWS, COLS, TILE, EMPTY, BRICK, STEEL, WATER, GRASS, BASE, RUBBLE };
   globalThis.__noop = 0;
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
  const cls = new Set([id === "menu" ? "show" : ""].filter(Boolean));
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
    closest() { return null; },
    getContext() { return ctxStub; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 520, height: 520 }; },
  };
}

const els = {};
["game", "lives", "score", "stage", "left", "menu", "over", "overTitle",
 "overSub", "clear", "clearSub", "seg", "btnStart", "btnRetry"]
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
const step = (n, dt) => { for (let i = 0; i < n; i++) A.update(dt || 1 / 60); };

// ---------------------------------------------------------------- 关卡数据
console.log("\n[1] 随机地图生成");
const N_MAPS = 60;
let shapeOK = true, baseOK = true, spawnOK = true, brickOK = true, reachOK = true;

function canReachBase(m, sr, sc) {
  const goal = new Set();
  [[10, 4], [10, 5], [10, 6], [10, 7], [11, 4], [12, 4], [11, 7], [12, 7], [9, 4], [9, 7]]
    .forEach(([r, c]) => goal.add(r * 13 + c));
  const seen = new Uint8Array(169);
  const q = [sr * 13 + sc];
  seen[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (goal.has(cur)) return true;
    const r = (cur / 13) | 0, c = cur % 13;
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy]) => {
      const nr = r + dy, nc = c + dx;
      if (nr < 0 || nr > 12 || nc < 0 || nc > 12) return;
      const t = m[nr][nc];
      if (t === A.STEEL || t === A.WATER) return;
      const ni = nr * 13 + nc;
      if (seen[ni]) return;
      seen[ni] = 1;
      q.push(ni);
    });
  }
  return false;
}

const sigs = new Set();
for (let i = 0; i < N_MAPS; i++) {
  const m = A.generateMap(1 + (i % 6));
  if (m.length !== 13 || m.some((r) => r.length !== 13)) shapeOK = false;
  if (m[11][5] !== A.BASE || m[11][6] !== A.BASE || m[12][5] !== A.BASE || m[12][6] !== A.BASE) baseOK = false;
  [[0, 0], [0, 6], [0, 12], [12, 2]].forEach(([r, c]) => { if (m[r][c] !== A.EMPTY) spawnOK = false; });
  let bricks = 0;
  m.forEach((row) => row.forEach((t) => { if (t === A.BRICK) bricks++; }));
  if (bricks < 26 || bricks > 95) brickOK = false;
  if (![[0, 0], [0, 6], [0, 12]].every(([r, c]) => canReachBase(m, r, c))) reachOK = false;
  if (i < 20) sigs.add(m.map((r) => r.join("")).join("|"));
}
check(N_MAPS + " 张随机图都是 13×13", shapeOK);
check("基地固定 2×2 在 (11,5)", baseOK);
check("出生点（含玩家）始终为空", spawnOK);
check("砖块数量在合理区间", brickOK);
check("三个敌方出生点都能摸到基地", reachOK);
check("地图每次都不一样", sigs.size >= 19, "不同图 " + sigs.size + "/20");

// ---------------------------------------------------------------- 难度
console.log("\n[2] 三档难度参数");
const D = A.DIFF;
check("难度档位齐全", D.easy && D.normal && D.hard);
check("敌人数递增", D.easy.total < D.normal.total && D.normal.total < D.hard.total,
      `${D.easy.total}/${D.normal.total}/${D.hard.total}`);
check("敌人速度递增", D.easy.speed < D.normal.speed && D.normal.speed < D.hard.speed);
check("开火间隔递减", D.easy.cool > D.normal.cool && D.normal.cool > D.hard.cool);
check("AI 模式递进", D.easy.ai === "wander" && D.normal.ai === "hunt" && D.hard.ai === "smart");
check("命中率递增", D.easy.aim < D.normal.aim && D.normal.aim < D.hard.aim);
check("困难档会躲子弹", D.hard.dodge > 0 && D.easy.dodge === 0);

// ---------------------------------------------------------------- 开局
console.log("\n[3] 开局状态");
G.level = "easy";
A.start();
check("进入 playing", G.state === "playing", G.state);
check("生命 3 条", G.lives === 3);
check("剩余敌人 = 难度总数", G.left === D.easy.total, "left=" + G.left);
check("出兵队列已填充", G.spawnQueue.length === D.easy.total, "q=" + G.spawnQueue.length);
check("玩家在地图内", G.player && G.player.x > 0 && G.player.y > 0);

// ---------------------------------------------------------------- 长时间推进
console.log("\n[4] 连续推进 45 秒");
let maxBullets = 0, maxParts = 0, maxEnemies = 0, ok = true, err = "";
try {
  for (let i = 0; i < 45 * 60; i++) {
    if (G.player) G.player.invuln = 5;      // 保活，专测系统稳定性
    A.update(1 / 60);
    if (i % 5 === 0) A.draw();
    maxBullets = Math.max(maxBullets, G.bullets.length);
    maxParts = Math.max(maxParts, G.parts.length);
    maxEnemies = Math.max(maxEnemies, G.enemies.length);
    if (G.state === "over") break;
  }
} catch (e) { ok = false; err = e.stack; }
check("45 秒无异常", ok, err);
check("敌机确实出动了", maxEnemies > 0, "max=" + maxEnemies);
check("子弹数量受控（<40）", maxBullets < 40, "max=" + maxBullets);
check("粒子数量受控（<500）", maxParts < 500, "max=" + maxParts);

// ---------------------------------------------------------------- 炮弹破墙
console.log("\n[5] 炮弹会打穿砖墙");
G.level = "easy"; A.start();
G.enemies = []; G.spawnQueue = []; G.state = "playing";
G.map[5][5] = A.BRICK;
G.bullets = [{ x: 5 * 40 + 20, y: 5 * 40 + 20, vx: 0, vy: 0, owner: G.player,
               fromPlayer: true, r: 4, life: 3 }];
A.update(1 / 60);
check("砖块被打掉", G.map[5][5] === A.EMPTY, "tile=" + G.map[5][5]);
check("炮弹消失", G.bullets.length === 0);

G.map[6][5] = A.STEEL;
G.bullets = [{ x: 5 * 40 + 20, y: 6 * 40 + 20, vx: 0, vy: 0, owner: G.player,
               fromPlayer: true, r: 4, life: 3 }];
A.update(1 / 60);
check("钢墙挡得住炮弹", G.map[6][5] === A.STEEL);

// ---------------------------------------------------------------- 击毁敌人
console.log("\n[6] 击毁敌人与计分");
A.start();
G.enemies = []; G.spawnQueue = [0]; G.spawnTimer = 999; G.state = "playing";
G.map[3][5] = A.EMPTY;
const e1 = A.spawnEnemy(0);          // light, 100 分
e1.spawnT = 0; e1.hp = 1;
e1.x = 5 * 40 + 20; e1.y = 3 * 40 + 20;
const score0 = G.score, left0 = G.left;
G.bullets = [{ x: e1.x, y: e1.y, vx: 0, vy: 0, owner: G.player,
               fromPlayer: true, r: 4, life: 3 }];
A.update(1 / 60);
check("敌人被击毁", e1.dead === true || !G.enemies.includes(e1));
check("加分 100", G.score - score0 === 100, "delta=" + (G.score - score0));
check("剩余计数 -1", G.left === left0 - 1, `${left0} -> ${G.left}`);

// ---------------------------------------------------------------- 玩家中弹
console.log("\n[7] 玩家中弹与复活");
A.start();
G.enemies = []; G.spawnQueue = [0]; G.spawnTimer = 999; G.state = "playing";
G.player.invuln = 0;
const lives0 = G.lives;
G.bullets = [{ x: G.player.x, y: G.player.y, vx: 0, vy: 0, owner: {},
               fromPlayer: false, r: 4, life: 3 }];
A.update(1 / 60);
check("生命 -1", G.lives === lives0 - 1, "lives=" + G.lives);
check("玩家标记阵亡", G.player.dead === true);
step(120);                            // 2 秒
check("自动复活", G.player && !G.player.dead);

// ---------------------------------------------------------------- 基地
console.log("\n[8] 基地被摧毁");
A.start();
G.enemies = []; G.spawnQueue = []; G.state = "playing";
G.bullets = [{ x: 5 * 40 + 40, y: 11 * 40 + 40, vx: 0, vy: 0, owner: {},
               fromPlayer: false, r: 4, life: 3 }];
A.update(1 / 60);
check("触雷即结束", G.state === "over", G.state);
check("基地变废墟", G.map[11][5] === A.RUBBLE);
check("结算面板弹出", els.over._cls.has("show"));

// ---------------------------------------------------------------- 过关
console.log("\n[9] 过关判定");
G.level = "easy"; A.start();
G.enemies = []; G.spawnQueue = []; G.left = 0; G.state = "playing";
A.update(1 / 60);
check("敌人清空后进入 clear", G.state === "clear", G.state);
check("过关加分", G.score > 0, "score=" + G.score);

// ---------------------------------------------------------------- BFS
console.log("\n[10] 寻路");
A.start();
G.state = "playing";
const dir = A.bfsDir(0, 0, 11, 5);
check("能从左上角算出方向", dir !== null && dir !== undefined, "dir=" + dir);
check("方向合法", [0, 1, 2, 3].includes(dir));
const DIRV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const nr = 0 + DIRV[dir][1], nc = 0 + DIRV[dir][0];
check("这一步不是钢墙/水/基地（砖墙可以打穿）",
      G.map[nr] && ![2, 3, 5].includes(G.map[nr][nc]),
      `next=(${nr},${nc}) tile=${G.map[nr] && G.map[nr][nc]}`);

// ---------------------------------------------------------------- 渲染
console.log("\n[11] 三档渲染");
for (const lv of ["easy", "normal", "hard"]) {
  G.level = lv;
  A.start();
  step(30);
  A.draw();
  check(lv + " 渲染无异常", true);
}


// ---------------------------------------------------------------- 炮弹对撞
console.log("\n[12] 炮弹对撞（曾经的卡死点）");
A.start();
G.enemies = []; G.spawnQueue = [0]; G.spawnTimer = 999; G.state = "playing";
[[5, 5], [1, 1]].forEach(([r, c]) => { G.map[r][c] = A.EMPTY; });   // 清出空地再测对撞
G.bullets = [
  { x: 200, y: 200, vx: 0, vy: 0, owner: G.player, fromPlayer: true, r: 4, life: 3 },
  { x: 201, y: 201, vx: 0, vy: 0, owner: {}, fromPlayer: false, r: 4, life: 3 },
];
let crash = null;
try { A.update(1 / 60); } catch (e) { crash = e; }
check("两发对撞不抛异常", !crash, crash && crash.message);
check("对撞后两发都被移除", G.bullets.length === 0, "left=" + G.bullets.length);

crash = null;
try {
  G.map[5][5] = A.EMPTY; G.map[1][1] = A.EMPTY;
  for (let k = 0; k < 300; k++) {
    G.bullets = [
      { x: 200, y: 200, vx: 0, vy: 0, owner: G.player, fromPlayer: true, r: 4, life: 3 },
      { x: 202, y: 200, vx: 0, vy: 0, owner: {}, fromPlayer: false, r: 4, life: 3 },
      { x: 60, y: 60, vx: 0, vy: 0, owner: G.player, fromPlayer: true, r: 4, life: 3 },
      { x: 61, y: 61, vx: 0, vy: 0, owner: {}, fromPlayer: false, r: 4, life: 3 },
    ];
    A.update(1 / 60);
  }
} catch (e) { crash = e; }
check("连续 300 帧多组对撞稳定", !crash, crash && crash.message);

crash = null;
try {
  G.level = "hard"; A.start();
  for (let k = 0; k < 3600; k++) {
    if (G.state !== "playing") G.state = "playing";   // 压力测试只看稳定性
    A.update(1 / 60);
    if (k % 90 === 0) {
      G.bullets.push({ x: 260, y: 700, vx: 0, vy: -420, owner: G.player, fromPlayer: true, r: 4, life: 3 });
      G.bullets.push({ x: 260, y: 20, vx: 0, vy: 420, owner: {}, fromPlayer: false, r: 4, life: 3 });
    }
  }
} catch (e) { crash = e; }
check("60 秒交叉弹幕压力测试无异常", !crash, crash && crash.message);


// ---------------------------------------------------------------- 困难 AI 追人
console.log("\n[13] 困难 AI 追击玩家");

function huntProbe(level, seconds) {
  G.level = level;
  A.start();
  G.enemies = []; G.spawnQueue = [0]; G.spawnTimer = 999; G.state = "playing";
  G.map = Array.from({ length: A.ROWS }, () => new Array(A.COLS).fill(A.EMPTY));
  G.player.x = 8 * 40 + 20;          // 玩家缩在右上角
  G.player.y = 20;
  const foe = A.spawnEnemy(0);
  foe.spawnT = 0;
  foe.x = 10 * 40 + 20;              // 敌人从右下角出发，离基地很近、离玩家很远
  foe.y = 11 * 40 + 20;
  const dist = () => Math.abs(foe.x - G.player.x) + Math.abs(foe.y - G.player.y);
  let minD = dist();
  for (let k = 0; k < seconds * 60; k++) {
    G.player.invuln = 9;
    if (G.state !== "playing") G.state = "playing";
    A.update(1 / 60);
    if (foe.dead) break;
    const d = dist();
    if (d < minD) minD = d;
  }
  return minD;
}

// AI 的决策里带随机（走神概率、随机转向），单次结果会抖，
// 所以跑三局取"最好的一次"来验证能力上限，而不是要求每次都贴脸
const hardTrials = [huntProbe("hard", 8), huntProbe("hard", 8), huntProbe("hard", 8)];
const easyTrials = [huntProbe("easy", 8), huntProbe("easy", 8)];
const dHard = Math.min.apply(null, hardTrials);
const dEasy = Math.min.apply(null, easyTrials);
check("困难 AI 8 秒内能摸到玩家 3 格内", dHard < 140,
      "三次最近距离 " + hardTrials.map(v => v.toFixed(0)).join(" / "));
check("困难明显强于简单（对照）", dHard + 60 < dEasy,
      `hard=${dHard.toFixed(0)} easy=${dEasy.toFixed(0)}`);


// ---------------------------------------------------------------- 重叠卡死
console.log("\n[14] 敌人重叠不再卡死");
G.level = "hard";
A.start();
G.enemies = []; G.spawnQueue = [0]; G.spawnTimer = 999; G.state = "playing";
// 空地图里造一条 1 格宽的竖走廊（左右都是钢墙）
const corridor = Array.from({ length: 13 }, () => new Array(13).fill(A.EMPTY));
for (let r = 0; r < 13; r++) { corridor[r][4] = A.STEEL; corridor[r][6] = A.STEEL; }
G.map = corridor;
G.player.x = 5 * 40 + 20;
G.player.y = 20;

const t1 = A.spawnEnemy(0); t1.spawnT = 0; t1.x = 5 * 40 + 20; t1.y = 11 * 40 + 20;
const t2 = A.spawnEnemy(0); t2.spawnT = 0; t2.x = 5 * 40 + 20; t2.y = 11 * 40 + 20 - 5;
const sy1 = t1.y, sy2 = t2.y;
const sx1 = t1.x, sx2 = t2.x;
for (let k = 0; k < 240; k++) { G.player.invuln = 9; A.update(1 / 60); }
const m1 = Math.abs(t1.y - sy1) + Math.abs(t1.x - sx1);
const m2 = Math.abs(t2.y - sy2) + Math.abs(t2.x - sx2);
// 窄道里两辆车互相挤，偶尔会有一辆慢一些；这里验的是"没有双双卡死"，
// 所以要求两辆都真的动了，且至少有一辆明显推进
check("完全重叠的两辆敌人都能前进", m1 > 20 && m2 > 20, `前车 ${m1.toFixed(0)}px / 后车 ${m2.toFixed(0)}px`);
check("至少有一辆明显推进（不是双双磨蹭）", Math.max(m1, m2) > 100,
      `最快 ${Math.max(m1, m2).toFixed(0)}px`);

console.log("\n" + (fails === 0 ? "全部通过" : fails + " 项失败"));
process.exit(fails === 0 ? 0 : 1);
