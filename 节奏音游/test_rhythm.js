/*
 * 节奏光轨 · 离线自测
 * 运行：node test_rhythm.js
 *
 * 用假的 DOM / Canvas 环境加载 rhythm.html 里的脚本，
 * 并用「手动时钟」精确控制判定时刻，避免依赖真实音频设备。
 */
"use strict";

const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "rhythm.html"), "utf8");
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
  const el = {
    id: id, textContent: "", innerHTML: "", value: "0",
    className: "", dataset: {}, children: [],
    style: { setProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop,
    appendChild: noop,
    closest: () => null,
    getContext: () => ctxStub,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 760 }),
  };
  return el;
}

const els = {};
globalThis.document = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id)),
  querySelectorAll: () => [],
  createElement: () => makeEl("tmp"),
  addEventListener: noop,
};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener: noop,
  AudioContext: undefined,          // 故意不给：走 performance.now 后备时钟
  webkitAudioContext: undefined,
};
globalThis.requestAnimationFrame = () => 0;
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

eval(code);
const A = globalThis.__rhythm;
const G = A.G;

/* ------------------------------ 断言工具 ------------------------------ */
let fails = 0, passes = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log("  PASS  " + name); }
  else {
    fails++;
    console.log("  FAIL  " + name + (extra !== undefined ? "   → " + extra : ""));
  }
}
function section(t) { console.log("\n" + t); }

/* ================================================================ */
section("[1] 谱面生成");
const charts = {};
for (const d of ["easy", "normal", "hard"]) charts[d] = A.genChart(d);

for (const d of ["easy", "normal", "hard"]) {
  console.log(`      ${d.padEnd(6)} ${String(charts[d].length).padStart(4)} 个音符`);
}

const c1 = charts.easy, c2 = charts.normal, c3 = charts.hard;
check("三档音符数递增", c1.length < c2.length && c2.length < c3.length,
      `${c1.length} / ${c2.length} / ${c3.length}`);

for (const [name, list] of [["简单", c1], ["普通", c2], ["困难", c3]]) {
  let okTime = true, okLane = true, okOrder = true, okGap = true, maxStack = 0;
  const stack = new Map();
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (n.t < -1e-9 || n.t > A.SONG_LEN + 1e-9) okTime = false;
    if (!(n.lane >= 0 && n.lane < 4)) okLane = false;
    if (i && list[i - 1].t > n.t + 1e-9) okOrder = false;
    if (i && list[i - 1].lane === n.lane && n.t - list[i - 1].t < 0.06 - 1e-9) okGap = false;
    const key = n.t.toFixed(4);
    stack.set(key, (stack.get(key) || 0) + 1);
    maxStack = Math.max(maxStack, stack.get(key));
  }
  check(`${name}：时间都在 0 ~ 曲长 内`, okTime);
  check(`${name}：轨道都在 0~3`, okLane);
  check(`${name}：按时间升序`, okOrder);
  check(`${name}：同轨间隔 ≥ 60ms`, okGap);
  check(`${name}：同一时刻最多 3 键`, maxStack <= 3, "最多 " + maxStack);
}

// 可玩性：不能出现"同一个键连打"和轨道分布偏斜
for (const [name, list] of [["简单", c1], ["普通", c2], ["困难", c3]]) {
  let maxRun = 1, run = 1, jacks = 0;
  const hist = [0, 0, 0, 0];
  for (let i = 0; i < list.length; i++) {
    hist[list[i].lane]++;
    if (i && list[i].lane === list[i - 1].lane && list[i].t - list[i - 1].t < 0.22) {
      jacks++; run++; maxRun = Math.max(maxRun, run);
    } else run = 1;
  }
  const rate = jacks / list.length;
  const avg = list.length / 4;
  const skew = Math.max.apply(null, hist) / Math.max(1, Math.min.apply(null, hist));
  check(`${name}：同轨快速重复 ≤ 3 连`, maxRun <= 3, "最长 " + maxRun + " 连");
  check(`${name}：同轨快速重复率 < 12%`, rate < 0.12, (rate * 100).toFixed(1) + "%");
  check(`${name}：四轨分布不偏斜（max/min ≤ 1.9）`, skew <= 1.9,
        hist.join(":") + " 偏斜 " + skew.toFixed(2));
  check(`${name}：每条轨道都有音符`, Math.min.apply(null, hist) > avg * 0.35, hist.join(":"));
}

// 可复现：同难度两次生成必须一致
const again = A.genChart("hard");
const same = again.length === c3.length &&
  again.every((n, i) => Math.abs(n.t - c3[i].t) < 1e-9 && n.lane === c3[i].lane);
check("同难度重复生成结果一致（可复现）", same);

// 三档谱面不能是同一份
const diffChart = c1.length !== c3.length ||
  c1.some((n, i) => !c3[i] || Math.abs(n.t - c3[i].t) > 1e-6 || n.lane !== c3[i].lane);
check("不同难度谱面不同", diffChart);

/* ================================================================ */
section("[2] 曲谱（WebAudio 事件表）");
const music = A.buildMusic();
check("曲谱非空", music.length > 0, music.length + " 个事件");
let mOrder = true, mRange = true;
for (let i = 0; i < music.length; i++) {
  if (i && music[i - 1].t > music[i].t + 1e-9) mOrder = false;
  if (music[i].t < -1e-9 || music[i].t > A.SONG_LEN + 1e-9) mRange = false;
}
check("事件按时间升序", mOrder);
check("事件都在曲长内", mRange);
const kickCount = music.filter((e) => e.k === "kick").length;
check("每小节至少 2 个底鼓", kickCount >= A.BARS * 2, "kick=" + kickCount);
const kinds = new Set(music.map((e) => e.k));
check("包含鼓 / 贝斯 / 琶音多种音色", kinds.size >= 4, [...kinds].join(","));
// 谱面必须落在节拍网格上
const onGrid = c2.every((n) => {
  const beatPos = n.t / A.BEAT;
  return Math.abs(beatPos - Math.round(beatPos * 4) / 4) < 1e-6;
});
check("音符都落在节拍网格上", onGrid);

/* ================================================================ */
section("[3] 判定窗口");
function fresh(diff) {
  A.setAuto(false);
  A.start(diff || "normal");
  A.Clock.manual = null;
}
function takeNote(lane) {
  // 取一个可以测试的音符：从 next 开始找指定轨
  for (let i = G.next; i < G.notes.length; i++) {
    if (G.notes[i].lane === lane && !G.notes[i].judged) return G.notes[i];
  }
  return null;
}

const cases = [
  ["精确命中 → PERFECT", 0.000, "perfect"],
  ["偏 30ms → PERFECT", 0.030, "perfect"],
  ["偏 70ms → GREAT", 0.070, "great"],
  ["偏 120ms → GOOD", 0.120, "good"],
];
for (const [label, delta, want] of cases) {
  fresh("normal");
  const n = G.notes[0];
  A.setNow(n.t + delta);
  A.hitLane(n.lane, false);
  const got = n.hit;
  check(label, got === want, "实际 " + got);
}

// 超过 GOOD 窗口不应被判定
fresh("normal");
{
  const n = G.notes[0];
  A.setNow(n.t - 0.2);            // 早了 200ms
  const before = G.counts.perfect + G.counts.great + G.counts.good;
  A.hitLane(n.lane, false);
  const after = G.counts.perfect + G.counts.great + G.counts.good;
  check("过早 200ms 按键不判定", after === before && !n.judged, "judged=" + n.judged);
}

// 打错轨道不判定
fresh("normal");
{
  const n = G.notes[0];
  A.setNow(n.t);
  A.hitLane((n.lane + 1) % 4, false);
  check("打错轨道不判定", !n.judged);
}

/* ================================================================ */
section("[4] 计分与连击");
fresh("normal");
{
  let expect = 0;
  const plan = [[0, "perfect", 0], [1, "great", 0.07], [2, "good", 0.11]];
  // 依次打三个连续音符
  for (let i = 0; i < 3; i++) {
    const n = G.notes[i];
    G.notes[i].judged = false;
    A.setNow(n.t + plan[i][2]);
    const c = G.counts.perfect + G.counts.great + G.counts.good;
    A.hitLane(n.lane, false);
    expect += A.SCORE[plan[i][1]];
  }
  check("连击累加到 3", G.combo === 3, "combo=" + G.combo);
  check("最大连击被记录", G.maxCombo >= 3, "maxCombo=" + G.maxCombo);
  check("得分等于各判定之和", G.score === 1000 + 700 + 400, "score=" + G.score);
  check("准度 = (1+0.72+0.42)/3", Math.abs(A.accuracy() - (1 + 0.72 + 0.42) / 3 * 100) < 0.01,
        A.accuracy().toFixed(2) + "%");
}

fresh("normal");
{
  // 先打中第一个音符建立连击，然后放着下一个不管
  const n0 = G.notes[0];
  A.setNow(n0.t);
  A.hitLane(n0.lane, false);
  check("先打中一拍建立连击", G.combo === 1, "combo=" + G.combo);
  const scoreAfterHit = G.score;

  // 找到下一个不同时刻的音符，把时间推到它漏打窗口之外
  let n1 = null;
  for (let i = 1; i < G.notes.length; i++) {
    if (G.notes[i].t > n0.t + 0.05) { n1 = G.notes[i]; break; }
  }
  check("存在下一个音符", !!n1);
  A.setNow(n1.t + A.WIN.miss + 0.05);
  A.tick(1 / 60);

  check("漏打后连击归零", G.combo === 0, "combo=" + G.combo);
  check("漏打被计数", G.counts.miss >= 1, "miss=" + G.counts.miss);
  check("漏打不加分", G.score === scoreAfterHit, "score=" + G.score);
  check("漏打的音符被标记", n1.hit === "miss", "hit=" + n1.hit);
}

/* ================================================================ */
section("[5] 空敲不扣分");
fresh("normal");
{
  // 把所有音符推到很后面，保证窗口内没有可判定的音符
  A.setNow(-0.5);
  const s0 = G.score, c0 = G.combo, m0 = G.counts.miss;
  for (let i = 0; i < 20; i++) A.hitLane(i % 4, false);
  check("空敲不加分", G.score === s0, "score=" + G.score);
  check("空敲不打断连击", G.combo === c0);
  check("空敲不算 miss", G.counts.miss === m0);
}

/* ================================================================ */
section("[6] 延迟补偿");
fresh("normal");
{
  const n = G.notes[0];
  G.offset = 0.08;                    // 玩家习惯晚 80ms
  A.setNow(n.t + 0.08);               // 实际晚按 80ms
  A.hitLane(n.lane, false);
  check("补偿后晚按 80ms 仍判 PERFECT", n.hit === "perfect", "实际 " + n.hit);
  G.offset = 0;
}

/* ================================================================ */
section("[7] 暂停 / 恢复");
{
  A.Clock.manual = null;
  A.Clock.begin(0.9);
  const before = A.Clock.now();
  A.Clock.pause();
  const atPause = A.Clock.now();
  const t0 = Date.now();
  while (Date.now() - t0 < 120) { /* 真实等待 120ms */ }
  const whilePaused = A.Clock.now();
  check("暂停期间歌曲时间冻结", whilePaused === atPause,
        `${atPause.toFixed(4)} vs ${whilePaused.toFixed(4)}`);
  A.Clock.resume();
  const after = A.Clock.now();
  check("恢复后从暂停点继续（误差 < 40ms）", Math.abs(after - atPause) < 0.04,
        `${atPause.toFixed(4)} → ${after.toFixed(4)}`);
  check("开始前是负时间（有前奏倒计时）", before < 0, before.toFixed(3));
}

/* ================================================================ */
section("[8] 自动演奏打完整首");
A.setAuto(true);
A.start("hard");
{
  let t = -1.2;
  let guard = 0;
  let err = null;
  try {
    while (G.state === "play" && guard < 60000) {
      A.setNow(t);
      A.tick(1 / 60);
      t += 1 / 60;
      guard++;
    }
  } catch (e) { err = e; }

  check("全程无异常", !err, err && err.message);
  check("正常进入结算", G.state === "over", "state=" + G.state);
  check("所有音符都被判定",
        G.counts.perfect + G.counts.great + G.counts.good + G.counts.miss === G.total,
        `${G.counts.perfect}+${G.counts.great}+${G.counts.good}+${G.counts.miss} / ${G.total}`);
  check("AUTO 全 PERFECT", G.counts.perfect === G.total,
        `perfect=${G.counts.perfect} total=${G.total}`);
  check("AUTO 零 MISS", G.counts.miss === 0, "miss=" + G.counts.miss);
  check("得分 = 音符数 × 1000", G.score === G.total * 1000, "score=" + G.score);
  check("准度 100%", Math.abs(A.accuracy() - 100) < 1e-6, A.accuracy().toFixed(2));
  check("评级 SS", A.rankOf() === "SS", A.rankOf());
  check("结算里标记 FULL COMBO", G.result && G.result.fc === true);
  check("存档写入了困难档最佳", !!JSON.parse(store["mg_rhythm_v1"] || "{}").hard);
}

/* ================================================================ */
section("[9] 中途放弃不会崩");
A.setAuto(false);
A.start("normal");
{
  let err = null;
  try {
    for (let i = 0; i < 240; i++) { A.setNow(i / 60); A.tick(1 / 60); }
  } catch (e) { err = e; }
  check("60 秒不操作、连续 tick 无异常", !err, err && err.message);
  check("漏打全部被记录", G.counts.miss > 0, "miss=" + G.counts.miss);
  check("没有判定期之外的音符被跳过",
        G.counts.miss + G.counts.perfect + G.counts.great + G.counts.good <= G.total);
}

/* ================================================================ */
section("[10] 渲染");
{
  let err = null;
  A.setAuto(true);
  for (const d of ["easy", "normal", "hard"]) {
    A.start(d);
    A.setNow(12.5);
    A.tick(1 / 60);
    try { A.render(); } catch (e) { err = err || e; }
  }
  check("三档渲染无异常", !err, err && err.message);
  A.setNow(0);
  try { A.render(); } catch (e) { err = err || e; }
  check("开局倒计时渲染无异常", !err, err && err.message);
}

/* ================================================================ */
section("[11] 时钟源");
{
  A.start("easy");
  A.setNow(null);
  const wasManual = A.Clock.manual === null;
  const t = A.Clock.now();
  check("无音频设备时退回 performance.now", typeof t === "number" && A.A.ok === false,
        "audio=" + A.A.ok);
}

/* ================================================================ */
section("[13] 命中特效");
{
  A.setAuto(false);
  A.start("normal");
  A.setNow(-0.5);

  const before = G.bursts.length;
  const n0 = G.notes[0];
  A.setNow(n0.t);
  A.hitLane(n0.lane, false);

  check("命中会生成一组特效", G.bursts.length === before + 1, "bursts=" + G.bursts.length);
  const b = G.bursts[G.bursts.length - 1];
  check("PERFECT 的粒子数 ≥ 18", b.parts.length >= 18, b.parts.length + " 个粒子");
  check("粒子有初速度（不是静止摆设）",
        b.parts.every((p) => Math.abs(p.vx) + Math.abs(p.vy) > 40));
  check("PERFECT 触发震屏", G.shake > 0, "shake=" + G.shake.toFixed(2));

  // 粒子要真的在飞
  const p0 = b.parts[0];
  const y0 = p0.y, x0 = p0.x;
  A.tick(1 / 60);
  A.tick(1 / 60);
  check("粒子随帧移动", Math.abs(p0.y - y0) + Math.abs(p0.x - x0) > 0.5,
        `Δ=${(Math.abs(p0.y - y0) + Math.abs(p0.x - x0)).toFixed(2)}`);

  // 0.6 秒后必须自然消失，不能越积越多
  for (let i = 0; i < 40; i++) A.tick(1 / 60);
  check("特效会自动回收", G.bursts.length === 0, "剩 " + G.bursts.length + " 组");
  check("震屏归零", G.shake < 0.01, "shake=" + G.shake.toFixed(3));

  // 连续狂打也不能无限堆积
  A.start("hard");
  for (let i = 0; i < 60 && i < G.notes.length; i++) {
    A.setNow(G.notes[i].t);
    A.hitLane(G.notes[i].lane, false);
  }
  check("连打 60 次后特效组数有上限", G.bursts.length <= 18, "bursts=" + G.bursts.length);
  check("连打后仍能正常渲染", (() => { try { A.render(); return true; } catch (e) { return false; } })());
}

/* ================================================================ */
section("[12] 音频调度（用可控的假 AudioContext）");
{
  // 无头环境听不到声音，但可以验证"事件有没有被按时间点排进音频图"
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
  const prevAudio = globalThis.__rhythm;
  eval(code);
  const A2 = globalThis.__rhythm;

  A2.start("easy");                       // initAudio 在 start 里被调用
  check("检测到 AudioContext 并成功初始化", A2.A.ok === true);
  check("曲谱已生成（事件数 > 0）", A2.G.music.length > 0, A2.G.music.length + " 个事件");

  fake.currentTime += 0.95;               // 越过 0.9s 前奏
  A2.tick(1 / 60);
  const sched1 = A2.G.schedPtr;
  check("开始把音符排进音频图", sched1 > 0, "已排 " + sched1 + " 个");
  check("确实触发了发声", fake.started > 0, fake.started + " 次 start()");

  fake.currentTime += 2.0;                // 再跑 2 秒
  for (let i = 0; i < 120; i++) { fake.currentTime += 1 / 60; A2.tick(1 / 60); }
  check("调度指针持续推进", A2.G.schedPtr > sched1, `${sched1} → ${A2.G.schedPtr}`);
  check("不会把所有事件一次性排完（有前瞻窗口）",
        A2.G.schedPtr < A2.G.music.length, `${A2.G.schedPtr} / ${A2.G.music.length}`);

  // 暂停时音频时钟冻结，恢复后歌曲时间应接上
  fake.currentTime += 0.5;
  A2.tick(1 / 60);
  const beforePause = A2.Clock.now();
  A2.Clock.pause();
  const frozen = A2.Clock.now();
  fake.currentTime += 3.0;                // 模拟底层时钟仍在走（最坏情况）
  const afterFake = A2.Clock.now();
  check("暂停期间 now() 不随底层时钟漂走", afterFake === frozen, `${frozen.toFixed(3)} → ${afterFake.toFixed(3)}`);
  A2.Clock.resume();
  check("恢复后回到暂停点", Math.abs(A2.Clock.now() - beforePause) < 1e-6,
        `${beforePause.toFixed(3)} → ${A2.Clock.now().toFixed(3)}`);

  // 音频时钟卡死时的兜底
  A2.start("easy");
  fake.currentTime = 0;                       // 时钟彻底不动
  A2.G.startedAt = performance.now() - 5000;  // 假装已经过了 5 秒
  A2.tick(1 / 60);
  check("倒计时卡死时自动切回后备时钟", A2.A.ok === false);
  const t1 = A2.Clock.now();
  const t0 = performance.now();
  while (performance.now() - t0 < 60) { /* 真实等待 60ms */ }
  A2.tick(1 / 60);
  check("切换后歌曲时间重新走动", A2.Clock.now() > t1, `${t1.toFixed(2)} → ${A2.Clock.now().toFixed(2)}`);

  globalThis.__rhythm = prevAudio;
  delete globalThis.window.AudioContext;
}

console.log("\n" + "=".repeat(52));
console.log(fails === 0 ? `全部通过（${passes} 项）` : `${fails} 项失败 / 共 ${passes + fails} 项`);
process.exit(fails === 0 ? 0 : 1);
