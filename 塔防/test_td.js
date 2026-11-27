// td.html 的离线自测：DOM/Canvas 桩 + 直接驱动游戏逻辑
// 用法： node test_td.js
const fs = require("fs");

const html = fs.readFileSync(__dirname + "/td.html", "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];
code = code.replace(
  /requestAnimationFrame\(loop\);\s*\}\)\(\);/,
  `globalThis.__api = { G, startLevel, showMenu, update, draw, buildTower, upgradeTower,
     sellTower, spawnEnemy, canBuild, isRoad, damageEnemy, startWave, upgradeCost,
     towerStat, unlocked, levelClear, endWave, TOWER, ENEMY, LEVELS, TOWER_ORDER,
     posAt, CELL, COLS, ROWS, path: () => P, progress: () => progress };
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
  const e = {
    id, textContent: "", innerHTML: "", className: "",
    style: { setProperty() {} },
    dataset: {}, children: [], disabled: false, _cls: cls, onclick: null,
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
    appendChild(child) { this.children.push(child); },
    closest() { return null; },
    querySelector() { return null; },
    getContext() { return ctxStub; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 720, height: 480 }; },
  };
  return e;
}

const els = {};
["field", "lv", "lives", "gold", "wave", "alive", "btnWave", "btnSpeed", "shop",
 "info", "menu", "over", "overTitle", "overSub", "overUnlock", "btnNext", "btnBack",
 "btnContinue", "contLv", "btnRestart", "btnUp", "btnSell"]
  .forEach((id) => { els[id] = mkEl(id); });

globalThis.document = {
  getElementById: (id) => els[id] || (els[id] = mkEl(id)),
  createElement: () => mkEl("el"),
  addEventListener() {},
};
globalThis.window = { devicePixelRatio: 1, addEventListener() {}, AudioContext: undefined };
globalThis.requestAnimationFrame = () => 0;
globalThis.localStorage = {
  _d: {},
  getItem(k) { return k in this._d ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};

eval(code);
const A = globalThis.__api;
const G = A.G;
const P = () => A.path();

let fails = 0;
function check(name, cond, extra) {
  if (cond) console.log("  PASS  " + name);
  else { console.log("  FAIL  " + name + (extra ? "  " + extra : "")); fails++; }
}
const step = (n, dt) => { for (let i = 0; i < n; i++) A.update(dt || 1 / 60); };
const fresh = (lv) => {
  A.startLevel(lv || 0);
  G.breakT = 999;
  G.enemies = [];
  G.shots = [];
  G.beams = [];
  G.fx = [];
};


// 在距离路径上某一点 range 范围内找一格空地建塔
function placeNear(type, dist) {
  const pt = A.posAt(dist);
  const range = A.TOWER[type].range;
  let best = null, bestD = Infinity;
  for (let r = 0; r < A.ROWS; r++) {
    for (let c = 0; c < A.COLS; c++) {
      if (!A.canBuild(c, r)) continue;
      const cx = (c + 0.5) * A.CELL, cy = (r + 0.5) * A.CELL;
      const d = Math.hypot(cx - pt.x, cy - pt.y);
      if (d < 24 || d > range * 0.8) continue;
      if (d < bestD) { bestD = d; best = { c, r }; }
    }
  }
  return best ? A.buildTower(type, best.c, best.r) : null;
}

// ---------------------------------------------------------------- 关卡数据
console.log("\n[1] 关卡与路径");
check("共 5 个关卡", A.LEVELS.length === 5, "n=" + A.LEVELS.length);

let pathOK = true, wavOK = true, hpOK = true, edgeOK = true;
A.LEVELS.forEach((lv, i) => {
  const p = lv.path;
  if (!p.length || p.length < 3) pathOK = false;
  for (let k = 0; k < p.length - 1; k++) {
    const [c0, r0] = p[k], [c1, r1] = p[k + 1];
    if (c0 !== c1 && r0 !== r1) pathOK = false;
    if (c0 < 0 || c0 >= A.COLS || r0 < 0 || r0 >= A.ROWS) pathOK = false;
  }
  if (p[0][0] !== 0) edgeOK = false;
  if (p[p.length - 1][0] !== A.COLS - 1) edgeOK = false;
  if (i > 0 && lv.waves <= A.LEVELS[i - 1].waves) wavOK = false;
  if (i > 0 && lv.hp <= A.LEVELS[i - 1].hp) hpOK = false;
});
check("路径都是横平竖直且在网格内", pathOK);
check("起点在左边缘、终点在右边缘", edgeOK);
check("波次逐关增加", wavOK, A.LEVELS.map((l) => l.waves).join("/"));
check("难度系数逐关提高", hpOK, A.LEVELS.map((l) => l.hp).join("/"));

let buildableOK = true;
A.LEVELS.forEach((lv, i) => {
  A.startLevel(i);
  const p = P();
  if (!p.len || p.len < 400) buildableOK = false;
  let free = 0;
  for (let r = 0; r < A.ROWS; r++) {
    for (let c = 0; c < A.COLS; c++) if (A.canBuild(c, r)) free++;
  }
  if (free < 40) buildableOK = false;
});
check("每关路径长度足够、空地充足", buildableOK);

// ---------------------------------------------------------------- 解锁
console.log("\n[2] 炮塔逐关解锁");
const expectUnlock = [
  ["arrow"],
  ["arrow", "frost"],
  ["arrow", "frost", "cannon"],
  ["arrow", "frost", "cannon", "tesla"],
  ["arrow", "frost", "cannon", "tesla", "sniper"],
];
let unlockOK = true;
expectUnlock.forEach((list, i) => {
  A.startLevel(i);
  if (list.join() !== A.LEVELS[i].towers.join()) unlockOK = false;
  for (const t of A.TOWER_ORDER) {
    if (A.unlocked(t) !== (list.indexOf(t) >= 0)) unlockOK = false;
  }
});
check("五档解锁列表正确", unlockOK);

A.startLevel(0);
check("第 1 关只能用箭塔", A.unlocked("arrow") && !A.unlocked("frost"));
G.gold = 999;
check("未解锁的塔建不出来", A.buildTower("cannon", 5, 3) === null);
A.startLevel(2);
check("第 3 关已解锁炮塔", A.unlocked("cannon") === true);
check("第 3 关尚未解锁电塔", A.unlocked("tesla") === false);

// ---------------------------------------------------------------- 建造
console.log("\n[3] 建造规则");
fresh(0);
check("路面不能建塔", A.canBuild(3, 2) === false);
check("空地可以建塔", A.canBuild(5, 3) === true);
const g0 = G.gold;
const t1 = A.buildTower("arrow", 5, 3);
check("建塔成功并扣钱", !!t1 && G.gold === g0 - A.TOWER.arrow.cost, "gold=" + G.gold);
check("同一格不能重复建", A.buildTower("arrow", 5, 3) === null);

// ---------------------------------------------------------------- 三种基础塔
console.log("\n[4] 三种基础塔的输出");
fresh(0);
G.wave = 1;
check("箭塔建成", !!placeNear("arrow", 240));
const e1 = A.spawnEnemy("runner");
e1.dist = 240; e1.hp = e1.maxHp = 9999;
const hp0 = e1.hp;
step(90);
check("箭塔持续输出", e1.hp < hp0, `hp ${hp0} -> ${Math.round(e1.hp)}`);

fresh(1);                              // 第 2 关解锁冰塔
G.wave = 1;
check("冰塔建成", !!placeNear("frost", 240));
const e2 = A.spawnEnemy("runner");
e2.dist = 240; e2.hp = e2.maxHp = 9999;
step(90);
check("冰塔命中后减速", e2.slowK < 1, "slowK=" + e2.slowK.toFixed(2));

fresh(2);                              // 第 3 关解锁炮塔
G.wave = 1;
check("炮塔建成", !!placeNear("cannon", 240));
const ea = A.spawnEnemy("runner"), eb = A.spawnEnemy("runner");
ea.dist = 240; eb.dist = 258;
ea.hp = ea.maxHp = 9999; eb.hp = eb.maxHp = 9999;
step(140);
check("炮塔溅射同时命中多个", ea.hp < 9999 && eb.hp < 9999, `${Math.round(ea.hp)} / ${Math.round(eb.hp)}`);

// ---------------------------------------------------------------- 电塔 / 狙击塔
console.log("\n[5] 电塔链击与狙击破甲");
fresh(3);
G.wave = 1;
const tl = placeNear("tesla", 240);
check("电塔建成", !!tl);
const c1 = A.spawnEnemy("runner"), c2 = A.spawnEnemy("runner"), c3 = A.spawnEnemy("runner");
[c1, c2, c3].forEach((e, i) => { e.dist = 240 + i * 26; e.hp = e.maxHp = 9999; });
step(100);
const hurt = [c1, c2, c3].filter((e) => e.hp < 9999).length;
check("电塔能同时打到多个目标", hurt >= 2, "命中 " + hurt + " 个");
check("基础连锁数 = 3", tl && A.towerStat(tl, "chain") === 3);

fresh(4);
G.wave = 1;
check("狙击塔建成", !!placeNear("sniper", 240));
const tank = A.spawnEnemy("tank");
tank.armor = 6;
tank.dist = 240;
tank.hp = tank.maxHp = 9999;
const beforeHp = tank.hp;
step(180);
const dmgDealt = beforeHp - tank.hp;
check("狙击塔无视护甲", dmgDealt >= A.TOWER.sniper.dmg * 0.95,
      `实际 ${dmgDealt.toFixed(0)} / 面板 ${A.TOWER.sniper.dmg}`);

// ---------------------------------------------------------------- 漏怪
console.log("\n[6] 漏怪扣血");
fresh(0);
const lives0 = G.lives;
const e3 = A.spawnEnemy("runner");
e3.dist = P().len - 2;
step(10);
check("走到终点会被清除", G.enemies.indexOf(e3) < 0);
check("生命 -1", G.lives === lives0 - 1, "lives=" + G.lives);
const lives1 = G.lives;
const boss = A.spawnEnemy("boss");
boss.dist = P().len - 2;
step(10);
check("Boss 漏掉扣 5 点", G.lives === lives1 - 5, "lives=" + G.lives);

// ---------------------------------------------------------------- 过关与存档
console.log("\n[7] 过关解锁与存档");
localStorage.removeItem("mg_td_v1");
A.startLevel(0);
G.state = "playing";
G.wave = A.LEVELS[0].waves;
G.waveActive = true;
G.spawnQ = [];
G.enemies = [];
step(5);
check("打完最后一波触发过关",
      G.state === "over" && els.overTitle.className.indexOf("win") >= 0,
      els.overTitle.textContent);
check("解锁进度推进到第 2 关", A.progress().unlocked === 2, "unlocked=" + A.progress().unlocked);
check("解锁提示显示冰塔", els.overUnlock.innerHTML.indexOf("冰塔") >= 0, els.overUnlock.innerHTML);
const raw = localStorage.getItem("mg_td_v1");
check("存档已写入 localStorage", !!raw && JSON.parse(raw).unlocked === 2, String(raw));

A.startLevel(1);
G.state = "playing";
G.wave = A.LEVELS[1].waves;
G.waveActive = true;
G.spawnQ = [];
G.enemies = [];
step(5);
check("连续过关会继续解锁", A.progress().unlocked === 3, "unlocked=" + A.progress().unlocked);

// ---------------------------------------------------------------- 失败
console.log("\n[8] 失败判定");
fresh(0);
G.lives = 1;
const e4 = A.spawnEnemy("runner");
e4.dist = P().len - 1;
step(20);
check("生命归零 → 结束", G.state === "over", G.state);
check("失败面板弹出", els.over._cls.has("show"));
check("失败不影响已解锁进度", A.progress().unlocked >= 2);

// ---------------------------------------------------------------- 渲染
console.log("\n[9] 渲染");
A.startLevel(4);
G.build = "sniper";
G.hover = { c: 4, r: 4 };
A.buildTower("tesla", 7, 3);
A.buildTower("cannon", 9, 3);
A.spawnEnemy("tank");
step(60);
A.draw();
check("五塔 + 敌人 + 建造预览的绘制无异常", true);

console.log("\n" + (fails === 0 ? "全部通过" : fails + " 项失败"));
process.exit(fails === 0 ? 0 : 1);
