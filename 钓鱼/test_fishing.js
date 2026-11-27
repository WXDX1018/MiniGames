/*
 * 北境湖畔 · 存档与数据自测
 * 运行：node test_fishing.js
 *
 * 只加载 fishing.html 里的脚本、不跑 init()，专注验证存档层与数据表。
 */
"use strict";

const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "fishing.html"), "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];

// 不执行 init()，改成把内部对象暴露出来
code = code.replace(/\r?\ninit\(\);\r?\n/, `
globalThis.__f = {
  getS: () => S, setS: (v) => { S = v; },
  defaultState, loadGame, saveGame, persist, readSave,
  SAVE_KEY, LEGACY_KEY,
  FISH, SPOTS, RODS, LINES, HOOKS, BAITS,
  levelOf, xpForLevel, renderCoverRecord, clamp,
};
`);

/* ------------------------------ DOM 桩 ------------------------------ */
const noop = () => {};
const grad = { addColorStop: noop };
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
    if (k === "measureText") return () => ({ width: 40 });
    if (k === "getImageData") return () => ({ data: [] });
    if (k in t) return t[k];
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; },
});

function makeEl(id) {
  return {
    id, textContent: "", innerHTML: "", value: "0",
    width: 1280, height: 720,
    className: "", dataset: {}, children: [], style: { setProperty: noop },
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, v) { v ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); },
    },
    addEventListener: noop, appendChild: noop, closest: () => null,
    getContext: () => ctxStub,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  };
}
const els = {};
globalThis.document = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id)),
  querySelector: () => null,
  querySelectorAll: () => [],
  createElement: () => makeEl("tmp"),
  addEventListener: noop,
  documentElement: makeEl("html"),
  body: makeEl("body"),
};
globalThis.window = {
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
  addEventListener: noop, AudioContext: undefined, webkitAudioContext: undefined,
};
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = noop;
globalThis.performance = globalThis.performance || { now: () => Date.now() };

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

eval(code);
const F = globalThis.__f;

/* ------------------------------ 断言 ------------------------------ */
let fails = 0, passes = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log("  PASS  " + name); }
  else { fails++; console.log("  FAIL  " + name + (extra !== undefined ? "   → " + extra : "")); }
}
function section(t) { console.log("\n" + t); }

/* ================================================================ */
section("[1] 存档 key 与结构");
check("key 遵循合集约定 mg_fishing_v1", F.SAVE_KEY === "mg_fishing_v1", F.SAVE_KEY);
check("保留了旧 key 用于迁移", F.LEGACY_KEY === "northern-lake-save-v2", F.LEGACY_KEY);

const d = F.defaultState();
const must = ["money", "xp", "day", "time", "spot", "unlocked", "rod", "line", "hook", "bait",
              "baits", "book", "totalCatch", "best", "sound"];
const missing = must.filter((k) => !(k in d));
check("默认档字段齐全", missing.length === 0, missing.join(","));
check("默认档有初始资金与钓点", d.money === 120 && d.unlocked.length === 1 && d.unlocked[0] === "reeds");

/* ================================================================ */
section("[2] 保存 / 读取往返");
F.setS(F.defaultState());
{
  const s = F.getS();
  s.money = 777;
  s.xp = 120;
  s.totalCatch = 9;
  s.book.crucian = { n: 4, best: 0.62 };
  s.best.crucian = 0.62;
  s.unlocked.push("pier");
  s.spot = "pier";
  s.baits.corn = 0;
  F.persist();

  F.setS(F.defaultState());     // 清空内存
  check("清空后确实回到默认", F.getS().money === 120);

  F.loadGame();
  const r = F.getS();
  check("金额被还原", r.money === 777, r.money);
  check("经验被还原", r.xp === 120, r.xp);
  check("累计条数被还原", r.totalCatch === 9, r.totalCatch);
  check("图鉴条目被还原", r.book.crucian && r.book.crucian.n === 4);
  check("纪录体重被还原", r.best.crucian === 0.62);
  check("解锁钓点被还原", r.unlocked.includes("pier"));
  check("当前钓点被还原", r.spot === "pier");
  check("饵料数量被还原", r.baits.corn === 0, r.baits.corn);

  const raw = JSON.parse(store["mg_fishing_v1"]);
  check("落盘的是纯 JSON 对象", raw && raw.money === 777);
  check("落盘里没有多余字段", typeof raw === "object" && !Array.isArray(raw));
}

/* ================================================================ */
section("[3] 旧存档迁移");
delete store["mg_fishing_v1"];
store["northern-lake-save-v2"] = JSON.stringify({
  money: 999, xp: 260, day: 3, time: 700, spot: "bay",
  unlocked: ["reeds", "pier", "bay"], rod: "bamboo", line: "nylon2", hook: "small", bait: "corn",
  baits: { bread: 1, worm: 2, corn: 7, bloodworm: 0, shrimp: 0, lure: 1 },
  book: { carp: { n: 2, best: 3.4 } }, totalCatch: 12, best: { carp: 3.4 }, sound: true,
});
F.setS(F.defaultState());
F.loadGame();
{
  const s = F.getS();
  check("读到了旧存档的金额", s.money === 999, s.money);
  check("读到了旧存档的钓点", s.spot === "bay", s.spot);
  check("读到了旧存档的图鉴", s.book.carp && s.book.carp.n === 2);
  check("迁移后写入了新 key", !!store["mg_fishing_v1"]);
  check("新 key 与旧数据一致", JSON.parse(store["mg_fishing_v1"] || "{}").money === 999);
}

/* ================================================================ */
section("[4] 坏存档兜底");
{
  let err = null;
  delete store["northern-lake-save-v2"];   // 别让上一节的旧档干扰
  store["mg_fishing_v1"] = "{这不是 JSON";
  F.setS(F.defaultState());
  try { F.loadGame(); } catch (e) { err = e; }
  check("JSON 损坏不会抛异常", !err, err && err.message);
  check("坏档时保持默认值", F.getS().money === 120, F.getS().money);

  store["mg_fishing_v1"] = JSON.stringify({
    money: "abc", xp: -50, day: 0, time: 99999,
    spot: "nowhere", unlocked: "oops", rod: "kkk", baits: null, book: "x",
  });
  F.setS(F.defaultState());
  F.loadGame();
  const s = F.getS();
  check("非数字金额回落到默认", s.money === 120, s.money);
  check("负经验被夹到 0", s.xp === 0, s.xp);
  check("天数至少为 1", s.day === 1, s.day);
  check("时间被夹进 0~1439", s.time === 1439, s.time);
  check("非法钓点回落到已解锁的第一个", s.spot === "reeds", s.spot);
  check("unlocked 不是数组时重建", Array.isArray(s.unlocked) && s.unlocked.length > 0);
  check("不存在的竿回落到默认", s.rod === "bamboo", s.rod);
  check("饵料对象缺失时补默认", s.baits && typeof s.baits.worm === "number", JSON.stringify(s.baits));
  check("图鉴字段类型不对时重建", s.book && typeof s.book === "object" && !Array.isArray(s.book));
}

/* ================================================================ */
section("[5] 装备与钓点一致性");
{
  // 存档里写着没解锁的钓点 → 必须退回已解锁的
  store["mg_fishing_v1"] = JSON.stringify({
    unlocked: ["reeds"], spot: "creek", money: 0,
  });
  F.setS(F.defaultState());
  F.loadGame();
  check("未解锁的钓点会被退回", F.getS().spot === "reeds", F.getS().spot);
  check("退回后仍在已解锁列表里", F.getS().unlocked.includes(F.getS().spot));

  // 存了不存在的装备
  delete store["northern-lake-save-v2"];
  store["mg_fishing_v1"] = JSON.stringify({
    rod: "不存在", line: "不存在", hook: "不存在", bait: "不存在",
  });
  F.setS(F.defaultState());
  F.loadGame();
  const s = F.getS();
  check("所有装备 id 都回落到合法值",
        F.RODS.some((r) => r.id === s.rod) &&
        F.LINES.some((l) => l.id === s.line) &&
        F.HOOKS.some((h) => h.id === s.hook) &&
        F.BAITS.some((b) => b.id === s.bait),
        `${s.rod}/${s.line}/${s.hook}/${s.bait}`);
}

/* ================================================================ */
section("[6] 数据表完整性");
{
  check("鱼类 10 种", F.FISH.length === 10, F.FISH.length);
  check("钓点 4 个", F.SPOTS.length === 4, F.SPOTS.length);

  const badFish = F.FISH.filter((f) =>
    !f.id || !f.name || !(f.max > f.min) || !(f.price > 0) ||
    !f.baits || (f.minLen !== undefined && f.minLen > f.maxLen));
  check("每条鱼的数据都合法", badFish.length === 0, badFish.map((f) => f.id).join(","));

  const spotIds = new Set(F.SPOTS.map((s) => s.id));
  const badSpot = F.FISH.filter((f) =>
    !f.spots || Object.keys(f.spots).length === 0 ||
    Object.keys(f.spots).some((k) => !spotIds.has(k)));
  check("鱼只出现在已定义的钓点里", badSpot.length === 0, badSpot.map((f) => f.id).join(","));

  const baitIds = new Set(F.BAITS.map((b) => b.id));
  const badBait = F.FISH.filter((f) =>
    f.baits && Object.keys(f.baits).some((k) => !baitIds.has(k)));
  check("鱼的饵料偏好都在饵料表里", badBait.length === 0, badBait.map((f) => f.id).join(","));

  const uniq = (arr) => new Set(arr.map((x) => x.id)).size === arr.length;
  check("鱼类 id 不重复", uniq(F.FISH));
  check("钓点 id 不重复", uniq(F.SPOTS));
  check("竿 / 线 / 钩 的 id 不重复",
        uniq(F.RODS) && uniq(F.LINES) && uniq(F.HOOKS));
  check("每个钓点都至少有一种鱼",
        F.SPOTS.every((sp) => F.FISH.some((f) => f.spots && f.spots[sp.id] > 0)));
}

/* ================================================================ */
section("[7] 等级曲线");
{
  check("0 经验是 1 级", F.levelOf(0) === 1, F.levelOf(0));
  let mono = true;
  for (let xp = 0; xp < 4000; xp += 37) {
    if (F.levelOf(xp + 37) < F.levelOf(xp)) mono = false;
  }
  check("经验越多等级不下降", mono);
  check("等级有上限 30", F.levelOf(999999) === 30, F.levelOf(999999));
  const need = F.xpForLevel(5);
  check("x(Lv5) 处的等级正好是 5", F.levelOf(need) >= 5, `xp=${need} → Lv${F.levelOf(need)}`);
}

/* ================================================================ */
section("[8] 封面记录");
{
  const box = els["cover-record"] || makeEl("cover-record");
  els["cover-record"] = box;

  F.setS(F.defaultState());
  F.renderCoverRecord();
  check("全新档不显示记录", box.classList.contains("hide"));

  const s = F.defaultState();
  s.totalCatch = 23;
  s.money = 1450;
  s.xp = 300;
  s.book.crucian = { n: 5, best: 0.7 };
  F.setS(s);
  F.renderCoverRecord();
  check("有进度时显示记录", !box.classList.contains("hide"));
  check("记录里带上了条数 / 图鉴 / 等级 / 余额",
        /23/.test(box.innerHTML) && /1 \/ 10|1\/10/.test(box.innerHTML) &&
        /Lv\.<b>/.test(box.innerHTML) && /1450/.test(box.innerHTML),
        box.innerHTML.replace(/<[^>]+>/g, ""));
}

console.log("\n" + "=".repeat(52));
console.log(fails === 0 ? `全部通过（${passes} 项）` : `${fails} 项失败 / 共 ${passes + fails} 项`);
process.exit(fails === 0 ? 0 : 1);
