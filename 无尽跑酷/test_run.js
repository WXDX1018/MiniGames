/*
 * 无尽跑酷 · 离线自测
 * 运行：node test_run.js
 */
"use strict";

const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "runner.html"), "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];

/* ------------------------------ DOM 桩 ------------------------------ */
const noop = () => {};
const grad = { addColorStop: noop };
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
    if (k === "measureText") return () => ({ width: 40 });
    if (k in t) return t[k];
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; },
});

function makeEl(id) {
  return {
    id: id, textContent: "", innerHTML: "", value: "0",
    className: "", dataset: {}, children: [],
    style: { setProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop, appendChild: noop, closest: () => null,
    getContext: () => ctxStub,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
  };
}
const els = {};
globalThis.document = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id)),
  querySelectorAll: () => [], createElement: () => makeEl("tmp"), addEventListener: noop,
};
globalThis.window = { devicePixelRatio: 1, addEventListener: noop };
globalThis.requestAnimationFrame = () => 0;
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

eval(code);
const A = globalThis.__run;
const G = A.G;

/* ------------------------------ 断言 ------------------------------ */
let fails = 0, passes = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log("  PASS  " + name); }
  else { fails++; console.log("  FAIL  " + name + (extra !== undefined ? "   → " + extra : "")); }
}
function section(t) { console.log("\n" + t); }

// 跑 n 帧
function run(frames, dt) {
  const step = dt || 1 / 60;
  for (let i = 0; i < frames; i++) {
    if (G.state !== "play") break;
    A.tick(step);
  }
}

/* ================================================================ */
section("[1] 无限世界生成");
A.start(20241127);
{
  const P = G.platforms;
  check("开局就有平台", P.length > 0, P.length + " 块");
  check("第一块覆盖出生点",
        P[0].x <= A.PX && P[0].x + P[0].w >= A.PX, `[${P[0].x}, ${P[0].x + P[0].w}]`);
  check("出生点正好站在地面上",
        Math.abs(G.player.y + A.PH / 2 - A.BASE_Y) < 0.5,
        "feet=" + (G.player.y + A.PH / 2).toFixed(1));

  let ordered = true, noOverlap = true, yOK = true, gapOK = true, stepOK = true;
  for (let i = 0; i < P.length; i++) {
    if (P[i].y < 250 || P[i].y > 452) yOK = false;
    if (i === 0) continue;
    const gap = P[i].x - (P[i - 1].x + P[i - 1].w);
    if (gap <= 0) noOverlap = false;
    if (P[i].x < P[i - 1].x) ordered = false;
    if (gap > 300) gapOK = false;
    if (Math.abs(P[i].y - P[i - 1].y) > 82) stepOK = false;
  }
  check("平台按 x 递增", ordered);
  check("平台之间不重叠（一定有坑）", noOverlap);
  check("平台高度都在可用范围内", yOK);
  check("坑宽不超过 300px", gapOK);
  check("相邻高度差 ≤ 82px（一次跳跃够得着）", stepOK);

  // 尖刺不能紧贴平台左缘：跳完坑落地后会没有反应距离
  A.start(20241127);
  A.setAuto(true);
  run(60 * 40);
  let spikeMargins = [];
  for (const sp of G.spikes) {
    const pf = G.platforms.find((q) => sp.x >= q.x && sp.x <= q.x + q.w);
    if (pf) spikeMargins.push(sp.x - pf.x);
  }
  check("尖刺离平台左缘 ≥ 150px（落地后有反应距离）",
        spikeMargins.length === 0 || Math.min.apply(null, spikeMargins) >= 150,
        `共 ${spikeMargins.length} 个刺，最小间距 ${spikeMargins.length ? Math.min.apply(null, spikeMargins).toFixed(0) : "-"}px`);

  // 预生成要覆盖前方视野
  check("初始预生成超过一屏", G.lastEnd > A.W, "lastEnd=" + G.lastEnd);
}

// 跑一段，检查"无限延伸"和回收
A.start(20241127);
A.setAuto(true);
run(60 * 20);
{
  check("20 秒后仍在跑", G.state === "play", "state=" + G.state);
  check("已经跑出相当距离", G.camX > 6000, "camX=" + Math.round(G.camX));
  check("前方始终有地", G.lastEnd > G.camX + A.W, `lastEnd=${Math.round(G.lastEnd)} camX=${Math.round(G.camX)}`);
  check("平台数量受控（会回收身后的）", G.platforms.length < 24, G.platforms.length + " 块");
  check("尖刺数量受控", G.spikes.length < 30, G.spikes.length + " 个");
  check("金币数量受控", G.coinList.length < 60, G.coinList.length + " 个");
}

// 可复现
A.start(777);
const sig1 = G.platforms.map((p) => `${p.x}|${p.w}|${p.y}`).join(",");
A.start(777);
const sig2 = G.platforms.map((p) => `${p.x}|${p.w}|${p.y}`).join(",");
check("同 seed 生成完全一致", sig1 === sig2);
A.start(778);
const sig3 = G.platforms.map((p) => `${p.x}|${p.w}|${p.y}`).join(",");
check("不同 seed 生成不同", sig1 !== sig3);

/* ================================================================ */
section("[2] 跳跃物理");
function fresh() {
  A.start(20241127);
  A.setAuto(false);
  // 铺一块足够长的平地，隔离地形对物理测试的干扰
  G.platforms = [{ x: -10000, w: 40000, y: A.BASE_Y }];
  G.spikes = [];
  G.coinList = [];
}
function jumpArc(holdFrames, doubleAt) {
  fresh();
  const p = G.player;
  const y0 = p.y;
  let minY = y0;
  A.tryJump();
  for (let i = 0; i < 120; i++) {
    if (i === holdFrames) A.releaseJump();
    if (doubleAt !== undefined && i === doubleAt) A.tryJump();
    A.tick(1 / 60);
    if (G.state !== "play") break;
    minY = Math.min(minY, G.player.y);
    if (G.player.onGround && i > 10) break;
  }
  return y0 - minY;
}

const fullH = jumpArc(-1);          // 全程按住
const tapH = jumpArc(2);            // 2 帧就松手
const dblH = jumpArc(-1, 22);       // 空中再点一下

console.log(`      长按跳高 ${fullH.toFixed(1)}px / 轻点 ${tapH.toFixed(1)}px / 二段跳 ${dblH.toFixed(1)}px`);
check("长按能跳到 115~140px", fullH > 115 && fullH < 140, fullH.toFixed(1));
check("轻点明显更低（小跳）", tapH < fullH * 0.62, tapH.toFixed(1));
check("二段跳比单跳更高", dblH > fullH + 55, `${dblH.toFixed(1)} vs ${fullH.toFixed(1)}`);

// 落地回弹：跳跃后必须回到地面高度
fresh();
{
  const p = G.player;
  const groundY = p.y;
  A.tryJump();
  run(90);
  check("跳完会落回地面", Math.abs(G.player.y - groundY) < 1.5, `y=${G.player.y.toFixed(1)}`);
  check("落地后 onGround 为真", G.player.onGround === true);
}

// 站立不下沉
fresh();
{
  const y0 = G.player.y;
  run(30);
  check("站着不会往下沉", Math.abs(G.player.y - y0) < 0.5);
}

/* ================================================================ */
section("[3] 碰撞");
fresh();
{
  const p = G.player;
  const wx = G.camX + A.PX;
  G.coinList.push({ x: wx, y: p.y, taken: false, spin: 0 });
  const before = G.coins;
  A.tick(1 / 60);
  check("吃到金币计数 +1", G.coins === before + 1, "coins=" + G.coins);
  check("金币被标记为已吃", G.coinList[G.coinList.length - 1].taken === true);
}

fresh();
{
  const p = G.player;
  const wx = G.camX + A.PX;
  G.spikes.push({ x: wx - 12, y: p.y + A.PH / 2 - 34, w: 26, h: 34 });
  run(2);
  check("撞尖刺会死", G.player.dead === true, "dead=" + G.player.dead);
  check("死因被记录", G.deadReason === "撞上尖刺", G.deadReason);
}

fresh();
{
  // 把玩家放到坑上方让它掉下去
  G.camX = 5000;
  G.platforms = [{ x: 5000, w: 200, y: 430 }];
  G.spikes = []; G.coinList = [];
  G.player.y = 720;
  G.player.onGround = false;
  G.player.vy = 200;
  run(3);
  check("掉出屏幕会死", G.player.dead === true);
  check("死因是掉坑", G.deadReason === "掉进坑里", G.deadReason);
}

/* ================================================================ */
section("[4] 结算与存档");
A.start(20241127);
A.setAuto(true);
{
  let guard = 0;
  while (G.state === "play" && guard++ < 60 * 90) A.tick(1 / 60);
  check("跑完会进入结算", G.state === "over", "state=" + G.state);
  check("结算里有距离", G.result && G.result.dist >= 0, G.result && G.result.dist);
  check("分数 = 距离×2 + 金币×10",
        G.result.score === G.result.dist * 2 + G.result.coins * 10,
        `${G.result.score} vs ${G.result.dist * 2 + G.result.coins * 10}`);

  const saved = JSON.parse(store["mg_run_v1"] || "{}");
  check("写入最远距离", saved.bestDist > 0, "bestDist=" + saved.bestDist);
  check("写入游玩次数", saved.plays >= 1, "plays=" + saved.plays);
  check("存档记录了总里程", saved.totalDist > 0, "totalDist=" + saved.totalDist);
}

/* ================================================================ */
section("[5] 自动驾驶能否一直跑下去");
{
  const seeds = [11, 22, 33];
  const results = [];
  for (const sd of seeds) {
    A.start(sd);
    A.setAuto(true);
    let guard = 0, minSpeedOK = true;
    while (G.state === "play" && guard++ < 60 * 45) {
      A.tick(1 / 60);
      if (G.player.dead) break;
      if (G.speed < A.SPEED0 - 1) minSpeedOK = false;
    }
    results.push({ seed: sd, state: G.state, dist: G.dist, t: +G.t.toFixed(1), ok: minSpeedOK });
  }
  results.forEach((r) => console.log(`      seed ${r.seed}: ${r.state === "play" ? "存活" : "死亡"} ${r.t}s / ${r.dist} 米`));
  check("三个 seed 都能存活 30 秒以上",
        results.every((r) => r.t > 30), results.map((r) => r.t).join(" / "));
  check("速度一直在爬升", results.every((r) => r.ok));
}

/* ================================================================ */
section("[6] 难度曲线");
A.start(20241127);
{
  const s0 = G.speed;
  run(60 * 30);
  const s1 = G.speed;
  check("速度随时间上升", s1 > s0, `${s0} → ${s1}`);
  check("速度有上限", s1 <= A.SPEED_MAX + 0.01, s1.toFixed(1));

  // 坑宽必须随速度保持在"跳得过去"的范围内
  let worst = 0;
  for (let i = 1; i < G.platforms.length; i++) {
    worst = Math.max(worst, G.platforms[i].x - (G.platforms[i - 1].x + G.platforms[i - 1].w));
  }
  const airSpan = (2 * A.JUMP_V / A.GRAV) * G.speed;
  check("最宽的坑仍在跳跃跨度内", worst < airSpan * 0.85,
        `坑 ${Math.round(worst)} / 跨度 ${Math.round(airSpan)}`);
}

/* ================================================================ */
section("[7] 渲染");
{
  let err = null;
  A.start(20241127);
  try {
    A.render();                 // 菜单背景
    A.setAuto(true);
    for (let i = 0; i < 120; i++) { A.tick(1 / 60); }
    A.render();                 // 游戏中
    A.die("测试");
    for (let i = 0; i < 60; i++) A.tick(1 / 60);
    A.render();                 // 死亡 + 结算
  } catch (e) { err = e; }
  check("菜单 / 游戏 / 结算三态渲染无异常", !err, err && err.message);
}

console.log("\n" + "=".repeat(52));
console.log(fails === 0 ? `全部通过（${passes} 项）` : `${fails} 项失败 / 共 ${passes + fails} 项`);
process.exit(fails === 0 ? 0 : 1);
