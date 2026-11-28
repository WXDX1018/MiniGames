// V1.10 完整回归测试
const fs = require('fs');
const html = fs.readFileSync(__dirname + '/fishing.html', 'utf8');

// 1. 语法
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
scripts.forEach((m, i) => {
  try { new Function(m[1]); } catch (e) { console.log('语法错误 script', i, e.message); process.exit(1); }
});
console.log('✓ 语法通过（', scripts.length, '个 script）');

// 2. 关键改动完整性
const checks = [
  ['摆头 shake', 'shake: 0.34'],
  ['手杆 type', 'type:"hand"'],
  ['带轮杆 type', 'type:"reel"'],
  ['泄力 hasDrag', 'hasDrag'],
  ['泄力音 dragBuzz', 'dragBuzz'],
  ['钓法 method', 'method: "float"'],
  ['路亚', 'S.method === "lure"'],
  ['底钓 autoHook', 'autoHook'],
  ['出星 matchScore', 'function matchScore'],
  ['出星 starChance', 'function starChance'],
  ['星鱼阈值', 'star:1.6'],
  ['上星音效', 'star() {'],
  ['上蓝音效', 'blue() {'],
  ['稀有价值 tierMul', 'tierMul'],
  ['统计 starCount', 'starCount'],
  ['星鱼光晕', 'f.tier === "star"'],
  ['蓝鱼光晕', 'f.tier === "blue"'],
  ['非线性弯曲', 'Math.pow(clamp(G.fight.tension'],
  ['钓法切换按钮', 'ui-method'],
  ['图鉴星蓝', 'book[sp.id].star'],
];
let allOk = true;
for (const [k, v] of checks) {
  const ok = html.includes(v);
  console.log((ok ? '✓' : '✗'), k);
  if (!ok) allOk = false;
}

// 3. 重复定义检查
const cnt = s => html.split(s).length - 1;
const dups = ['function matchScore', 'function starChance', 'function landFish'];
for (const d of dups) {
  const c = cnt(d);
  if (c !== 1) { console.log('✗ 重复定义', d, '×', c); allOk = false; }
}

console.log(allOk ? '\n=== 回归测试全部通过 ===' : '\n=== 存在缺失 ===');
process.exit(allOk ? 0 : 1);
