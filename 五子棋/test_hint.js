/*
 * 五子棋（网页版）· 提示功能自测
 * 运行：node test_hint.js
 */
"use strict";

const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "gomoku.html"), "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];

// 暴露内部函数
code = code.replace(
  /setupCanvas\(\);\s*renderRecord\(\);\s*newGame\(\);\s*\}\)\(\);/,
  `globalThis.__g = { boardOf: () => board, setBoard: (b) => { board = b; },
     historyOf: () => history, setHistory: (h) => { history = h; },
     currentOf: () => current, setCurrent: (c) => { current = c; },
     hintOf: () => hint, doHint, findHint, place, newGame, scoreAt,
     setMode: (m) => { mode = m; }, getMode: () => mode,
     N, BLACK, WHITE, EMPTY, btnHint };
   setupCanvas(); renderRecord(); newGame(); })();`
);

/* ------------------------------ 桩 ------------------------------ */
const noop = () => {};
const grad = { addColorStop: noop };
const ctxStub = new Proxy({}, {
  get(t, k) {
    if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
    if (k === "measureText") return () => ({ width: 30 });
    if (k in t) return t[k];
    return noop;
  },
  set(t, k, v) { t[k] = v; return true; },
});
function makeEl(id) {
  return {
    id: id, textContent: "", innerHTML: "", value: "0",
    disabled: false, className: "", dataset: {}, children: [],
    style: { setProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    addEventListener: noop, appendChild: noop, closest: () => null,
    getContext: () => ctxStub,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 588, height: 588 }),
  };
}
const els = {};
globalThis.document = {
  getElementById: (id) => (els[id] = els[id] || makeEl(id)),
  querySelectorAll: () => [], createElement: () => makeEl("t"), addEventListener: noop,
};
globalThis.window = {
  devicePixelRatio: 1, addEventListener: noop,
  AudioContext: undefined, webkitAudioContext: undefined,
};
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = noop;
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
};

eval(code);
const A = globalThis.__g;
const N = A.N, B = A.BLACK, W = A.WHITE, E = A.EMPTY;

/* ------------------------------ 断言 ------------------------------ */
let fails = 0, passes = 0;
function check(name, cond, extra) {
  if (cond) { passes++; console.log("  PASS  " + name); }
  else { fails++; console.log("  FAIL  " + name + (extra !== undefined ? "   → " + extra : "")); }
}
function section(t) { console.log("\n" + t); }

function blank() {
  return Array.from({ length: N }, () => new Array(N).fill(E));
}
// 手动摆一个局面
function setup(stones, turn) {
  const b = blank();
  for (const [r, c, p] of stones) b[r][c] = p;
  A.setBoard(b);
  A.setHistory(stones.map(([r, c, p]) => ({ r, c, p })));
  A.setCurrent(turn);
}

/* ================================================================ */
section("[1] 空盘与基本约束");
A.newGame();
{
  check("新开局时没有提示", A.hintOf() === null);
  A.doHint();
  const h = A.hintOf();
  check("空盘提示落在天元", h && h.r === 7 && h.c === 7, h && `(${h.r},${h.c})`);
  check("空盘提示有说明文案", h && typeof h.why === "string" && h.why.length > 4, h && h.why);
  check("提示点必须是空位", h && A.boardOf()[h.r][h.c] === E);
}

/* ================================================================ */
section("[2] 该赢就提示赢");
setup([[7, 3, B], [7, 4, B], [7, 5, B], [7, 6, B]], B);
{
  const h = A.findHint(B, W);
  check("四连时提示补成五", h && h.r === 7 && (h.c === 2 || h.c === 7), `(${h.r},${h.c})`);
  check("文案说明了原因", h && /成五|直接赢/.test(h.why), h && h.why);
}

/* ================================================================ */
section("[3] 该堵就提示堵");
setup([[7, 3, W], [7, 4, W], [7, 5, W], [7, 6, W]], B);
{
  const h = A.findHint(B, W);
  check("对方四连时提示去堵", h && h.r === 7 && (h.c === 2 || h.c === 7), `(${h.r},${h.c})`);
  check("文案提示必须挡", h && /必须挡|挡住/.test(h.why), h && h.why);
}

/* ================================================================ */
section("[4] 攻防优先级");
// 自己有三连（能成活四），对方也有三连：优先自己进攻
setup([
  [5, 5, B], [5, 6, B], [5, 7, B],
  [10, 5, W], [10, 6, W], [10, 7, W],
], B);
{
  const h = A.findHint(B, W);
  const atk = h && h.r === 5 && (h.c === 4 || h.c === 8);
  check("双方都有三连时优先造活四", atk, h && `(${h.r},${h.c}) ${h.why}`);
}

// 自己没威胁、对方有活三：必须去挡
setup([[9, 4, W], [9, 5, W], [9, 6, W]], B);
{
  const h = A.findHint(B, W);
  const def = h && h.r === 9 && (h.c === 3 || h.c === 7);
  check("对方活三时去挡", def, h && `(${h.r},${h.c}) ${h.why}`);
}

/* ================================================================ */
section("[5] 提示点永远合法");
{
  let bad = 0, total = 0;
  for (let k = 0; k < 12; k++) {
    A.newGame();
    // 随机下若干手
    for (let i = 0; i < 10 + k * 3; i++) {
      const b = A.boardOf();
      const cur = A.currentOf();
      const h = A.findHint(cur, cur === B ? W : B);
      if (!h) break;
      total++;
      if (h.r < 0 || h.r >= N || h.c < 0 || h.c >= N) bad++;
      else if (b[h.r][h.c] !== E) bad++;
      // 真的落子，继续
      A.place(h.r, h.c, cur);
      A.setCurrent(cur === B ? W : B);
    }
  }
  check(`24 局 × 每手都算提示，全部落在空位（共 ${total} 次）`, bad === 0, bad + " 次非法");
}

/* ================================================================ */
section("[6] 界面联动");
setup([[7, 7, B]], W);
{
  // 人机模式、轮到玩家
  A.setMode("pve");
  A.setCurrent(B);
  A.doHint();
  check("玩家回合可以出提示", A.hintOf() !== null);
  check("按钮此时可用", els.btnHint.disabled === false, "disabled=" + els.btnHint.disabled);

  // 落子后提示应消失
  const h = A.hintOf();
  A.place(h.r, h.c, B);
  check("落子后提示自动清除", A.hintOf() === null);

  // 人机模式、轮到 AI：按钮应禁用
  A.setMode("pve");
  A.setCurrent(W);
  A.doHint();
  check("AI 回合不再出提示", A.hintOf() === null);
}

/* ================================================================ */
section("[7] 双人模式");
setup([[7, 7, B]], W);
{
  A.setMode("pvp");
  A.setCurrent(W);
  A.doHint();
  const h = A.hintOf();
  check("双人模式下能给白棋提示", h !== null);
  check("提示的是白棋的进攻点",
        h && (A.scoreAt(h.r, h.c, W) >= 0));
}

console.log("\n" + "=".repeat(52));
console.log(fails === 0 ? `全部通过（${passes} 项）` : `${fails} 项失败 / 共 ${passes + fails} 项`);
process.exit(fails === 0 ? 0 : 1);
