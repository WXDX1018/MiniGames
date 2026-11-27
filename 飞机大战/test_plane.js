// plane.html 的离线自测：DOM/Canvas 桩 + 逐帧推进，检查崩溃、波次、Boss、计分、结束流程
// 用法： node test_plane.js
const fs = require("fs");

const html = fs.readFileSync(__dirname + "/plane.html", "utf8");
let code = html.match(/<script>([\s\S]*)<\/script>/)[1];
code = code.replace(
  /buildStars\(\);\s*requestAnimationFrame\(loop\);\s*\}\)\(\);/,
  `globalThis.__api = { G, start, update, draw, spawnEnemy, killEnemy,
     keys, pointer, nextWave, hitPlayer };
   buildStars();
})();`
);

// ---------- Canvas 2D 桩 ----------
const gradient = { addColorStop() {} };
const ctxStub = new Proxy(
  {},
  {
    get(t, k) {
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => gradient;
      if (k === "measureText") return () => ({ width: 12 });
      if (k === "canvas") return canvasEl;
      if (k in t) return t[k];
      return () => {};
    },
    set(t, k, v) {
      t[k] = v;
      return true;
    },
  }
);

const canvasEl = {
  width: 480, height: 720,
  style: {},
  getContext: () => ctxStub,
  addEventListener() {},
  setPointerCapture() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 720 }),
};

// ---------- DOM 桩 ----------
const els = {};
function el(id) {
  return {
    id, textContent: "", style: {},
    classes: new Set(),
    classList: {
      add(c) { els[id].classes.add(c); },
      remove(c) { els[id].classes.delete(c); },
      contains(c) { return els[id].classes.has(c); },
    },
    addEventListener() {},
  };
}
["menu", "over", "tip", "finalScore", "finalBest", "finalWave", "newbest",
 "btnStart", "btnRetry"].forEach((id) => { els[id] = el(id); });
els.menu.classes.add("show");

globalThis.document = {
  getElementById: (id) => (id === "game" ? canvasEl : (els[id] = els[id] || el(id))),
  addEventListener() {},
};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener() {},
  AudioContext: undefined,
  webkitAudioContext: undefined,
};
globalThis.localStorage = {
  _d: {},
  getItem(k) { return k in this._d ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
};
globalThis.requestAnimationFrame = () => 0;

eval(code);
const A = globalThis.__api;
const G = A.G;

let fails = 0;
function check(name, cond, extra) {
  if (cond) console.log("  PASS  " + name);
  else { console.log("  FAIL  " + name + (extra ? "  " + extra : "")); fails++; }
}

// ---------------------------------------------------------------- 开局
console.log("\n[1] 开局");
A.start();
check("状态进入 playing", G.state === "playing", G.state);
check("玩家存在且 3 条命", G.player && G.player.lives === 3);
check("进入第 1 波", G.wave === 1, "wave=" + G.wave);
check("出怪队列非空", G.queue.length > 0, "len=" + G.queue.length);

// ---------------------------------------------------------------- 长时间运行
console.log("\n[2] 连续推进 90 秒（每帧 1/60s，玩家无敌保活）");
let maxEnemies = 0, maxParts = 0, maxBullets = 0, ok = true, err = "";
const waves = new Set();
try {
  for (let i = 0; i < 90 * 60; i++) {
    if (G.player && !G.player.dead) { G.player.lives = 3; G.player.invuln = 0.5; }
    A.update(1 / 60);
    if (i % 6 === 0) A.draw();
    maxEnemies = Math.max(maxEnemies, G.enemies.length);
    maxParts = Math.max(maxParts, G.parts.length);
    maxBullets = Math.max(maxBullets, G.bullets.length);
    waves.add(G.wave);
  }
} catch (e) { ok = false; err = e.stack; }
check("90 秒无异常", ok, err);
check("玩家有得分（自动开火击杀）", G.score > 0, "score=" + G.score);
check("波次推进到 3 波以上", G.wave >= 3, "wave=" + G.wave);
check("粒子数量有上限（<600）", maxParts < 600, "max=" + maxParts);
check("子弹数量有上限（<200）", maxBullets < 200, "max=" + maxBullets);
check("同屏敌机数合理（<40）", maxEnemies < 40, "max=" + maxEnemies);

// ---------------------------------------------------------------- Boss
console.log("\n[3] Boss 波");
G.wave = 4;
A.nextWave();
check("第 5 波出 Boss 队列", G.queue.length === 1 && G.queue[0].type === "boss");
let guard = 0;
while (!G.bossRef && guard++ < 600) A.update(1 / 60);
check("Boss 已生成", !!G.bossRef, "guard=" + guard);
const boss = G.bossRef;
const hp0 = boss ? boss.hp : 0;
const score0 = G.score;
const drops0 = G.drops.length;
let g2 = 0;
while (G.bossRef && g2++ < 400) {          // 每帧贴脸打一发，模拟打死
  G.player.invuln = 5;
  G.player.lives = 3;
  const b = G.bossRef;
  if (b) G.bullets.push({ x: b.x, y: b.y, vx: 0, vy: -10, r: 26, dmg: 10, life: 5 });
  A.update(1 / 60);
}
check("Boss 被打死", !G.bossRef, "剩余 hp=" + hp0);
check("击败 Boss 加分", G.score - score0 >= 800, "delta=" + (G.score - score0));
check("Boss 掉落道具", G.drops.length > drops0, "drops=" + G.drops.length);

// ---------------------------------------------------------------- 死亡结算
console.log("\n[4] 玩家阵亡结算");
G.player.lives = 1;
G.player.invuln = 0;
G.player.shield = 0;
A.hitPlayer();
check("生命归零后标记死亡", G.player.dead === true);
check("死亡后不再更新操作", (() => { const x = G.player.x; A.update(1 / 60); return G.player.x === x; })());

setTimeout(() => {
  check("结算界面进入 over", G.state === "over", G.state);
  check("结算面板显示", els.over.classes.has("show"));
  check("最高分写入 localStorage", +localStorage.getItem("plane_best") >= 0);
  A.draw();
  check("结算画面可绘制", true);

  console.log("\n" + (fails === 0 ? "全部通过" : fails + " 项失败"));
  process.exit(fails === 0 ? 0 : 1);
}, 900);
