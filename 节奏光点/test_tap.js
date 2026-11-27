/*
 * 节奏光点 · 离线自测
 * 运行：node test_tap.js
 *
 * 用假的 DOM / Canvas 环境加载 tap.html 里的脚本，用"手动时钟"精确控制判定时刻。
 */
"use strict";

const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "tap.html"), "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];

/* ------------------------------ DOM 桩 ------------------------------ */
const noop = () => {};
const grad = { addColorStop: noop };
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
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
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 880, height: 620 }),
  };
}
const els = {};
globalThis.document = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id)),
  querySelectorAll: () => [],
  createElement: () => makeEl("tmp"),
  addEventListener: noop,
};
globalThis.window = {
  devicePixelRatio: 1, addEventListener: noop,
  AudioContext: undefined, webkitAudioContext: undefined,
};
globalThis.requestAnimationFrame = () => 0;
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

eval(code);
const A = globalThis.__tap;
const G = A.G;

/* ------------------------------ 断言 ------------------------------ */
let fails = 0, passes = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log("  PASS  " + name); }
  else { fails++; console.log("  FAIL  " + name + (extra !== undefined ? "   → " + extra : "")); }
}
function section(t) { console.log("\n" + t); }

/* ================================================================ */
section("[1] 谱面");
const charts = {};
for (const d of ["easy", "normal", "hard"]) charts[d] = A.genChart(d);
for (const d of ["easy", "normal", "hard"]) {
  const c = charts[d];
  const holds = c.filter((n) => n.hold > 0).length;
  console.log(`      ${d.padEnd(6)} ${String(c.length).padStart(3)} 个音符（其中长条 ${holds}）`);
}

const c1 = charts.easy, c2 = charts.normal, c3 = charts.hard;
check("三档音符数递增", c1.length < c2.length && c2.length < c3.length,
      `${c1.length} / ${c2.length} / ${c3.length}`);

for (const [name, list] of [["简单", c1], ["普通", c2], ["困难", c3]]) {
  let okTime = true, okPos = true, okOrder = true, okGap = true, dupTime = false;
  const F = A.FIELD, R = A.R;
  const times = new Set();
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (n.t < 0 || n.t > A.SONG_LEN) okTime = false;
    if (n.x < F.x0 || n.x > F.x1 || n.y < F.y0 || n.y > F.y1) okPos = false;
    if (i && list[i - 1].t > n.t + 1e-9) okOrder = false;
    if (i && n.t - list[i - 1].t < 0.13 - 1e-9) okGap = false;
    const key = n.t.toFixed(4);
    if (times.has(key)) dupTime = true;
    times.add(key);
  }
  check(`${name}：时间都在曲长内`, okTime);
  check(`${name}：圆圈都在场地内`, okPos);
  check(`${name}：按时间升序`, okOrder);
  check(`${name}：相邻间隔 ≥ 130ms（鼠标上限）`, okGap);
  check(`${name}：同一时刻不会有两个（鼠标点不了双押）`, !dupTime);
}

// 跳距：相邻圆圈的屏幕距离要够得着
for (const [name, list, d] of [["简单", c1, "easy"], ["普通", c2, "normal"], ["困难", c3, "hard"]]) {
  const cfg = A.DIFF[d];
  let tooFar = 0;
  for (let i = 1; i < list.length; i++) {
    const dist = Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y);
    if (dist > cfg.maxJump + 1) tooFar++;
  }
  check(`${name}：相邻圆圈距离不超过 ${cfg.maxJump}px`, tooFar === 0, tooFar + " 个超距");
}

// 长条比例
const holdRate = (l) => l.filter((n) => n.hold > 0).length / l.length;
check("三档都有长条", holdRate(c1) > 0 && holdRate(c2) > 0 && holdRate(c3) > 0,
      [holdRate(c1), holdRate(c2), holdRate(c3)].map((x) => (x * 100).toFixed(1) + "%").join(" / "));
check("长条时长合理（0.3~1.2s）",
      c2.every((n) => n.hold === 0 || (n.hold > 0.3 && n.hold < 1.2)),
      [...new Set(c2.filter((n) => n.hold > 0).map((n) => n.hold.toFixed(2)))].join(","));

// 可复现
const again = A.genChart("hard");
check("同难度重复生成一致", again.length === c3.length &&
      again.every((n, i) => Math.abs(n.t - c3[i].t) < 1e-9 &&
                            Math.abs(n.x - c3[i].x) < 1e-9 &&
                            Math.abs(n.y - c3[i].y) < 1e-9));

// 编号 1~9 循环
const nums = c2.slice(0, 12).map((n) => n.num);
check("圆圈编号 1~9 循环", nums.join(",") === "1,2,3,4,5,6,7,8,9,1,2,3", nums.join(","));

/* ================================================================ */
section("[2] 曲谱");
const music = A.buildMusic();
check("曲谱非空", music.length > 0, music.length + " 个事件");
check("事件按时间升序", music.every((e, i) => i === 0 || music[i - 1].t <= e.t));
check("事件都在曲长内", music.every((e) => e.t >= 0 && e.t <= A.SONG_LEN));
check("多种音色", new Set(music.map((e) => e.k)).size >= 4);

/* ================================================================ */
section("[3] 判定窗口");
function fresh(d) {
  A.setAuto(false);
  A.start(d || "normal");
  A.Clock.manual = null;
}
function tapAt(n, dt) {
  A.setNow(n.t + (dt || 0));
  A.press(n.x, n.y);
}

const cases = [
  ["正中 + 0ms → PERFECT", 0.000, "perfect"],
  ["偏 30ms → PERFECT", 0.030, "perfect"],
  ["偏 70ms → GREAT", 0.070, "great"],
  ["偏 120ms → GOOD", 0.120, "good"],
];
for (const [label, dt, want] of cases) {
  fresh("normal");
  const n = G.notes[0];
  tapAt(n, dt);
  check(label, n.grade === want, "实际 " + n.grade);
}

fresh("normal");
{
  const n = G.notes[0];
  A.setNow(n.t);
  A.press(n.x + 140, n.y + 140);        // 点歪了
  check("点离圆圈太远不判定", !n.judged, "dist>容差");
}

fresh("normal");
{
  const n = G.notes[0];
  A.setNow(n.t - 0.3);                   // 太早
  A.press(n.x, n.y);
  check("过早 300ms 点击不判定", !n.judged);
}

/* ================================================================ */
section("[4] 计分与连击");
fresh("normal");
{
  const n0 = G.notes[0];
  tapAt(n0, 0);
  check("命中 +1 连击", G.combo === 1, "combo=" + G.combo);
  check("PERFECT 计 300 分", G.score >= 300 && G.score < 320, "score=" + G.score);

  const n1 = G.notes[1];
  tapAt(n1, 0.07);
  check("GREAT 累加连击", G.combo === 2, "combo=" + G.combo);
  check("最大连击记录", G.maxCombo >= 2);

  const acc = A.accuracy();
  const want = (300 + 100) / 600 * 100;
  check("准度按 300/100/50 加权", Math.abs(acc - want) < 0.01, acc.toFixed(2) + "%");
}

/* ================================================================ */
section("[5] 漏打");
fresh("normal");
{
  const n0 = G.notes[0];
  tapAt(n0, 0);
  const n1 = G.notes[1];
  A.setNow(n1.t + A.WIN.miss + 0.03);
  A.tick(1 / 60);
  check("漏打连击归零", G.combo === 0, "combo=" + G.combo);
  check("漏打被计数", G.counts.miss >= 1, "miss=" + G.counts.miss);
  check("漏打的圆圈被标记", n1.grade === "miss", "grade=" + n1.grade);
}

/* ================================================================ */
section("[6] 长条");
fresh("normal");
{
  const h = G.notes.find((n) => n.hold > 0);
  check("谱面里存在长条", !!h);

  A.setNow(h.t);
  A.press(h.x, h.y);
  check("按下长条进入按住状态", h.state === "holding", "state=" + h.state);
  check("按下时还不结算", !h.judged);
  check("按下时也不加分", G.score === 0, "score=" + G.score);

  // 起点早就过了漏打窗口，但仍在按住 → 不能被判漏打
  A.setNow(h.t + A.WIN.miss + 0.1);
  A.tick(1 / 60);
  check("按住期间不会被误判漏打", !h.judged && h.state === "holding", "state=" + h.state);

  // 按到结束
  A.setNow(h.t + h.hold + 0.01);
  A.tick(1 / 60);
  check("按满后结算", h.judged === true);
  check("按满算 PERFECT", h.grade === "perfect", "grade=" + h.grade);
  check("按满后连击 +1", G.combo === 1, "combo=" + G.combo);
  check("按满后加分", G.score >= 300, "score=" + G.score);
}

fresh("normal");
{
  const h = G.notes.find((n) => n.hold > 0);
  A.setNow(h.t);
  A.press(h.x, h.y);
  A.setNow(h.t + h.hold * 0.4);
  A.release();
  check("中途松手算 MISS", h.grade === "miss", "grade=" + h.grade);
  check("中途松手断连击", G.combo === 0, "combo=" + G.combo);
  check("中途松手计入 miss", G.counts.miss === 1, "miss=" + G.counts.miss);
}

fresh("normal");
{
  const h = G.notes.find((n) => n.hold > 0);
  A.setNow(h.t + A.WIN.miss + 0.05);
  A.tick(1 / 60);
  check("完全不按的长条算漏打", h.grade === "miss", "grade=" + h.grade);
}

/* ================================================================ */
section("[7] 自动演奏打完整首");
A.setAuto(true);
A.start("normal");
{
  let t = -1.3, guard = 0, err = null;
  try {
    while (G.state === "play" && guard < 60000) {
      A.setNow(t);
      A.tick(1 / 60);
      t += 1 / 60;
      guard++;
    }
  } catch (e) { err = e; }

  check("全程无异常", !err, err && err.message);
  check("进入结算", G.state === "over", "state=" + G.state);
  check("所有音符都被判定",
        G.counts.perfect + G.counts.great + G.counts.good + G.counts.miss === G.total,
        `${G.counts.perfect}+${G.counts.great}+${G.counts.good}+${G.counts.miss} / ${G.total}`);
  check("AUTO 全 PERFECT", G.counts.perfect === G.total, `perfect=${G.counts.perfect}`);
  check("AUTO 零 MISS", G.counts.miss === 0);
  check("准度 100%", Math.abs(A.accuracy() - 100) < 1e-6, A.accuracy().toFixed(2));
  check("评级 SS", A.rankOf() === "SS", A.rankOf());
  check("标记 FULL COMBO", G.result && G.result.fc === true);
  check("写入存档", !!JSON.parse(store["mg_tap_v1"] || "{}").normal);
}

/* ================================================================ */
section("[8] 暂停 / 恢复");
{
  A.Clock.manual = null;
  A.Clock.begin(1.1);
  const before = A.Clock.now();
  A.Clock.pause();
  const atPause = A.Clock.now();
  const t0 = Date.now();
  while (Date.now() - t0 < 100) { /* 等 100ms */ }
  check("暂停期间时间冻结", A.Clock.now() === atPause,
        `${atPause.toFixed(4)} vs ${A.Clock.now().toFixed(4)}`);
  A.Clock.resume();
  check("恢复后回到暂停点", Math.abs(A.Clock.now() - atPause) < 0.04);
  check("开局前是负时间（有前奏）", before < 0, before.toFixed(3));
}

/* ================================================================ */
section("[9] 渲染");
{
  let err = null;
  A.setAuto(true);
  for (const d of ["easy", "normal", "hard"]) {
    A.start(d);
    A.setNow(20);
    A.tick(1 / 60);
    try { A.render(); } catch (e) { err = err || e; }
  }
  check("三档渲染无异常", !err, err && err.message);
  A.setNow(0.2);
  A.press(G.notes[0] ? G.notes[0].x : 400, G.notes[0] ? G.notes[0].y : 300);
  try { A.render(); } catch (e) { err = err || e; }
  check("有特效时渲染无异常", !err, err && err.message);
  check("光标坐标被限制在画布内", G.cursor.x >= 0 && G.cursor.x <= 880);
}

/* ================================================================ */
section("[10] 音频调度（可控的假 AudioContext）");
{
  const fake = {
    currentTime: 0, sampleRate: 48000, state: "running", destination: {},
    createGain: () => ({ gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    createDynamicsCompressor: () => ({ threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 }, connect() {} }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    createOscillator: () => ({
      type: "", frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect() {}, start() { fake.started++; }, stop() {},
    }),
    createBiquadFilter: () => ({
      type: "", frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {},
    }),
    createBufferSource: () => ({ buffer: null, connect() {}, start() { fake.started++; }, stop() {} }),
    suspend() {}, resume() {},
    started: 0,
  };

  globalThis.window.AudioContext = function () { return fake; };
  eval(code);
  const A2 = globalThis.__tap;

  A2.start("easy");
  check("AudioContext 初始化成功", A2.A.ok === true);
  check("曲谱已生成", A2.G.music.length > 0, A2.G.music.length + " 个事件");

  fake.currentTime += 1.15;
  A2.tick(1 / 60);
  check("开始调度音频事件", A2.G.schedPtr > 0, "已排 " + A2.G.schedPtr);
  check("确实触发发声", fake.started > 0, fake.started + " 次 start()");

  fake.currentTime += 1.5;
  for (let i = 0; i < 90; i++) { fake.currentTime += 1 / 60; A2.tick(1 / 60); }
  check("调度指针持续推进且不一次性排完",
        A2.G.schedPtr > 0 && A2.G.schedPtr < A2.G.music.length,
        `${A2.G.schedPtr} / ${A2.G.music.length}`);

  // 音频时钟卡死兜底
  A2.start("easy");
  fake.currentTime = 0;
  A2.G.startedAt = performance.now() - 5000;
  A2.tick(1 / 60);
  check("倒计时卡死时切回后备时钟", A2.A.ok === false);

  delete globalThis.window.AudioContext;
}

console.log("\n" + "=".repeat(52));
console.log(fails === 0 ? `全部通过（${passes} 项）` : `${fails} 项失败 / 共 ${passes + fails} 项`);
process.exit(fails === 0 ? 0 : 1);
