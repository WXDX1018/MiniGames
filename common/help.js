/*
 * 小游戏合集 · 通用玩法手册
 * 用法：在游戏页面 </body> 前加一行
 *   <script src="../common/help.js" data-game="gomoku"></script>
 * 钓鱼页本身已有同样的右上角「?」手册按钮，不需要引用本文件。
 */
(function () {
  "use strict";

  var script = document.currentScript;
  var game = script && script.getAttribute("data-game");
  if (!game) {
    var m = (location.pathname || "").match(/([^/]+)\.html$/);
    game = m ? m[1] : "";
  }
  if (game === "fishing") return; // 已有自带手册

  var MANUALS = {
    gomoku: {
      title: "五子棋",
      en: "GOMOKU · 玩法手册",
      sections: [
        ["目标", "<p>15×15 棋盘，黑棋先手。横向、纵向或斜向先连成 <b>五子</b> 的一方获胜，棋盘下满则和棋。</p>"],
        ["操作", "<p>点击棋盘交叉点落子；<kbd>U</kbd> 悔棋，<kbd>R</kbd> 重开。左侧可切换「人机对战 / 双人对战」和简单、普通、困难三档 AI。</p>"],
        ["提示一手", "<p>点「提示一手」会在棋盘上用脉冲蓝圈标出推荐落点。优先级为：成五 → 堵五 → 造活四 → 拦活四 → 冲四 → 挡活三 → 全场估值最高点。</p>"],
        ["存档", "<p>战绩（胜 / 负 / 和）、音效开关、模式与难度保存在浏览器 <code>mg_gomoku_v1</code>，关闭页面不会丢失。</p>"]
      ]
    },
    plane: {
      title: "飞机大战",
      en: "PLANE · 玩法手册",
      sections: [
        ["目标", "<p>驾驶战机闯过一波波敌机，消灭每 5 波出现的 Boss，同时保住自己的生命。被击毁且生命耗尽即游戏结束。</p>"],
        ["操作", "<p>移动鼠标 / 触屏拖动战机，也可以用 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向键移动。武器<b>自动开火</b>，无需点击射击。<kbd>P</kbd> 或 <kbd>Esc</kbd> 暂停。</p>"],
        ["道具", "<p>击落敌机有机会掉落道具：<b>P</b> 升级武器（最高 4 级，满级转分数）、<b>S</b> 获得 6 秒护盾、<b>H</b> 回复 1 点生命（最多 5 点）。</p>"],
        ["存档", "<p>最高分、最高波次和游玩次数保存在 <code>mg_plane_v1</code>。</p>"]
      ]
    },
    minesweeper: {
      title: "扫雷",
      en: "MINESWEEPER · 玩法手册",
      sections: [
        ["目标", "<p>翻开所有<b>不含雷</b>的格子即可通关。数字表示周围 8 格里雷的数量，踩到雷就失败。</p>"],
        ["难度", "<p>简单 9×9 / 10 雷，中等 16×16 / 40 雷，困难 30×16 / 99 雷。切换难度会开始新的一局。</p>"],
        ["操作", "<p>左键翻开，右键或长按插旗。点已翻开的数字时，若周围旗数等于数字，会自动展开其余安全格。<kbd>R</kbd> 重开。</p>"],
        ["首点安全", "<p>第一次点击永远不会踩雷，雷区会在首点之后才生成。最佳用时与通关次数保存在 <code>mg_mine_v1</code>（旧纪录兼容 <code>ms_best_*</code>）。</p>"]
      ]
    },
    tank: {
      title: "坦克大战",
      en: "TANK BATTLE · 玩法手册",
      sections: [
        ["目标", "<p>守住底部的基地，消灭关卡内全部敌军即可过关。基地被摧毁或玩家生命耗尽则失败。地图每局随机生成。</p>"],
        ["操作", "<p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向键移动，<kbd>空格</kbd> / <kbd>J</kbd> 开炮，<kbd>P</kbd> 暂停，<kbd>R</kbd> 快速重开。</p>"],
        ["地形", "<p>砖墙可以被打穿，钢墙挡炮弹，水面不能通行，草丛能藏住坦克。</p>"],
        ["AI 难度", "<p>简单 / 普通 / 困难三档。困难 AI 会用寻路绕开障碍、预判位置并主动追击玩家。</p>"],
        ["存档", "<p>历史最高分、最远关卡和出战次数保存在 <code>mg_tank_v1</code>。</p>"]
      ]
    },
    tetris: {
      title: "俄罗斯方块",
      en: "TETRIS · 玩法手册",
      sections: [
        ["目标", "<p>把下落的方块拼成完整横行即可消行得分。堆到顶部则游戏结束。采用 7-bag 随机，每 7 个方块必出齐 7 种形状。</p>"],
        ["操作", "<p><kbd>←</kbd><kbd>→</kbd> 移动，<kbd>↓</kbd> 软降，<kbd>空格</kbd> 直落，<kbd>↑</kbd>/<kbd>X</kbd> 顺时针旋转，<kbd>Z</kbd> 逆时针旋转，<kbd>C</kbd> 暂存方块，<kbd>P</kbd> 暂停，<kbd>R</kbd> 重开。</p>"],
        ["技巧", "<p>半透明虚影显示方块落点；旋转贴墙时有墙踢修正。连消会累积连击加分，等级越高重力越快。</p>"],
        ["存档", "<p>最高分、最多消行数和游玩局数保存在 <code>mg_tetris_v1</code>。</p>"]
      ]
    },
    td: {
      title: "塔防",
      en: "TOWER DEFENSE · 玩法手册",
      sections: [
        ["目标", "<p>共 5 关。在空地建塔，守住每一波敌人，别让 20 点生命被扣光。通关后自动解锁下一关和新炮塔。</p>"],
        ["建造", "<p>先在右侧商店选塔，再点击空地建造；点已有炮塔可升级或出售。快捷键 <kbd>1</kbd>–<kbd>5</kbd> 选塔，<kbd>Esc</kbd> 取消选择。</p>"],
        ["炮塔解锁", "<p>箭塔（第 1 关）、冰塔（第 2 关，减速）、炮塔（第 3 关，溅射）、电塔（第 4 关，链式）、狙击塔（第 5 关，超远破甲）。</p>"],
        ["波次与操作", "<p>波间倒计时结束自动开战；提前开波可点「开始战斗」或按 <kbd>空格</kbd>，每提前一次奖励 10 金币。<kbd>P</kbd> 暂停，<kbd>R</kbd> 重开本关。</p>"],
        ["存档", "<p>已解锁关卡和通关次数保存在 <code>mg_td_v1</code>。</p>"]
      ]
    },
    rhythm: {
      title: "节奏光轨",
      en: "RHYTHM TRACK · 玩法手册",
      sections: [
        ["目标", "<p>四键下落式音游。音符落到判定线时按下对应键，按得越准分越高，曲目结束会给出评级与准度。</p>"],
        ["操作", "<p><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd> 对应四条轨道（也可用方向键）。<kbd>P</kbd> 暂停，<kbd>R</kbd> 重开，<kbd>A</kbd> 自动演示。</p>"],
        ["判定", "<p>PERFECT / GREAT / GOOD / MISS 四档，判定基于音频时钟，窗口分别约 48 / 90 / 135 / 185 ms。菜单里可调整延迟补偿。</p>"],
        ["存档", "<p>各难度最佳分、评级、准度和全连次数保存在 <code>mg_rhythm_v1</code>。</p>"]
      ]
    },
    tap: {
      title: "节奏光点",
      en: "TAP RHYTHM · 玩法手册",
      sections: [
        ["目标", "<p>osu! 式鼠标音游。圆圈不断缩小，当外环与圆圈重合时点击命中；长条要从头按到尾才算分。</p>"],
        ["操作", "<p>移动鼠标对准，左键点击短圈，长条按住不放直到结束。<kbd>P</kbd> 暂停，<kbd>R</kbd> 重开，<kbd>A</kbd> 自动演示。菜单里可调整延迟补偿。</p>"],
        ["判定", "<p>点击越接近重合时刻评级越高，连击越高分越多。按早或按晚都会断连，漏掉长条同样算 MISS。</p>"],
        ["存档", "<p>各难度最佳分、评级、准度和全连次数保存在 <code>mg_tap_v1</code>。</p>"]
      ]
    },
    runner: {
      title: "无尽跑酷",
      en: "ENDLESS RUNNER · 玩法手册",
      sections: [
        ["目标", "<p>一路向右狂奔，跨越坑洞、躲开尖刺、收集金币，跑得越远速度越快，直到掉坑或撞刺为止。</p>"],
        ["跳跃", "<p>点击画面或按 <kbd>空格</kbd> / <kbd>W</kbd> / <kbd>↑</kbd> 起跳；按住可以跳得更高，空中再按一次可二段跳。松手会提前结束上升，用来做小跳。</p>"],
        ["手感", "<p>支持土狼时间（刚离开平台仍可跳）和跳跃缓存（落地前提前按也会跳）。<kbd>P</kbd> 暂停，<kbd>R</kbd> 重开。</p>"],
        ["存档", "<p>最远距离、最多金币、总分和累计里程保存在 <code>mg_run_v1</code>。</p>"]
      ]
    },
    sheep: {
      title: "羊了个羊",
      en: "SHEEP STACK · 玩法手册",
      sections: [
        ["目标", "<p>多层堆叠的牌里藏着 3 张一组的相同图案。把牌点进下方七格暂存区，凑齐 <b>3 张相同图案</b> 就会自动消除；清空全部牌即过关。</p>"],
        ["遮挡", "<p>上层牌会压住下层牌，被压住（中心点被盖）的牌呈暗色且无法点击。优先清掉顶层，把下面的牌解放出来。</p>"],
        ["失败", "<p>暂存区共 7 格。如果放满 7 张还没有任何三连，本关失败，可用「移出三张」道具救场或重开。</p>"],
        ["道具", "<p>「移出三张」把暂存区最前面的 3 张牌移回场地顶层；「洗牌」重排场上剩余牌面；「撤回一步」回到上次点击之前。每关道具次数有限。</p>"],
        ["关卡与存档", "<p>共 8 关，从 18 张牌的新手村一路加到 126 张牌的羊王之位，逐关解锁；后期关卡层数更多、牌堆更密，道具也更宽裕。已解锁关卡、各关最少步数保存在浏览器 <code>mg_sheep_v1</code>。</p>"]
      ]
    }
  };

  var info = MANUALS[game];
  if (!info) return;

  var css = document.createElement("style");
  css.textContent = [
    ".mg-help-btn{position:fixed;top:12px;right:12px;z-index:999999;width:28px;height:28px;padding:0;",
    "display:grid;place-items:center;border-radius:50%;cursor:pointer;",
    "color:#dfe8d6;background:rgba(12,24,21,.72);border:1px solid rgba(201,162,39,.42);",
    "font:600 14px/1 -apple-system,BlinkMacSystemFont,'Segoe UI','Microsoft YaHei',sans-serif;",
    "backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);",
    "box-shadow:0 4px 14px rgba(0,0,0,.3);transition:background .16s,border-color .16s,transform .16s}",
    ".mg-help-btn:hover{background:rgba(26,48,41,.9);border-color:rgba(201,162,39,.8);color:#fff;transform:translateY(-1px)}",
    ".mg-help-btn:active{transform:translateY(0)}",
    ".mg-help-wrap{position:fixed;inset:0;z-index:1000000;display:none;place-items:center;padding:16px;",
    "background:rgba(4,9,14,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}",
    ".mg-help-wrap.on{display:grid;animation:mgHelpIn .2s ease both}",
    "@keyframes mgHelpIn{from{opacity:0}to{opacity:1}}",
    ".mg-help-card{width:min(620px,94vw);max-height:86vh;display:flex;flex-direction:column;overflow:hidden;",
    "border-radius:16px;color:#e9e1cf;background:linear-gradient(180deg,#18271f 0%,#111c18 100%);",
    "border:1px solid rgba(201,162,39,.34);",
    "box-shadow:0 40px 90px -20px rgba(0,0,0,.7),0 0 0 1px rgba(255,255,255,.04) inset;",
    "animation:mgHelpCard .24s cubic-bezier(.2,.9,.3,1.1) both}",
    "@keyframes mgHelpCard{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}",
    ".mg-help-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;",
    "padding:14px 18px 12px;border-bottom:1px solid rgba(255,255,255,.07);",
    "background:radial-gradient(120% 100% at 0% 0%,rgba(201,162,39,.10),transparent 60%)}",
    ".mg-help-hd small{display:block;font-size:.7em;letter-spacing:.24em;color:#8f9c86;margin-bottom:3px}",
    ".mg-help-hd h2{margin:0;font-size:clamp(16px,1.7vw,21px);font-weight:600;color:#f4ead2;letter-spacing:.06em}",
    ".mg-help-x{flex:none;width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:16px;line-height:1;",
    "background:none;border:1px solid rgba(255,255,255,.14);color:#a9b8ae;transition:.15s}",
    ".mg-help-x:hover{color:#fff;border-color:rgba(255,255,255,.4);transform:rotate(90deg)}",
    ".mg-help-body{padding:14px 18px 18px;overflow-y:auto;overscroll-behavior:contain;line-height:1.7;font-size:13px}",
    ".mg-help-body::-webkit-scrollbar{width:8px}",
    ".mg-help-body::-webkit-scrollbar-thumb{background:rgba(201,162,39,.28);border-radius:8px}",
    ".mg-help-sec{margin-bottom:15px}.mg-help-sec:last-child{margin-bottom:0}",
    ".mg-help-sec h3{margin:0 0 7px;font-size:.82em;letter-spacing:.16em;color:#d8bc6e;font-weight:600;",
    "display:flex;align-items:center;gap:8px}",
    ".mg-help-sec h3::after{content:'';flex:1;height:1px;background:linear-gradient(90deg,rgba(201,162,39,.28),transparent)}",
    ".mg-help-sec p{margin:0;color:#a9b9ad}",
    ".mg-help-sec b{color:#f2e6c8;font-weight:600}",
    ".mg-help-sec code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.92em;color:#e2c46a;",
    "background:rgba(201,162,39,.1);padding:1px 5px;border-radius:4px}",
    ".mg-help-sec kbd{display:inline-block;padding:1px 6px;border-radius:5px;font:inherit;font-size:.9em;",
    "background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#f0e7d1}",
    ".mg-help-ft{padding:10px 18px;border-top:1px solid rgba(255,255,255,.07);",
    "font-size:11px;letter-spacing:.08em;color:#849587;background:rgba(0,0,0,.12)}"
  ].join("");
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "mg-help-btn";
  btn.textContent = "?";
  btn.title = "玩法手册";
  btn.setAttribute("aria-label", "玩法手册");
  document.body.appendChild(btn);

  var sections = info.sections.map(function (s) {
    return '<div class="mg-help-sec"><h3>' + s[0] + "</h3>" + s[1] + "</div>";
  }).join("");
  var wrap = document.createElement("div");
  wrap.className = "mg-help-wrap";
  wrap.innerHTML = '<div class="mg-help-card" role="dialog" aria-modal="true" aria-label="玩法手册">' +
    '<div class="mg-help-hd"><div><small>' + info.en + "</small><h2>" + info.title + " · 玩法手册</h2></div>" +
    '<button class="mg-help-x" type="button" aria-label="关闭">×</button></div>' +
    '<div class="mg-help-body">' + sections + "</div>" +
    '<div class="mg-help-ft">按 Esc 或点击空白处关闭 · 进度自动保存在本机浏览器</div></div>';
  document.body.appendChild(wrap);

  var closeBtn = wrap.querySelector(".mg-help-x");
  var lastFocus = null;

  function open() {
    lastFocus = document.activeElement;
    wrap.classList.add("on");
    closeBtn.focus();
  }
  function close() {
    wrap.classList.remove("on");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  btn.addEventListener("click", function (e) {
    e.stopPropagation();
    open();
  });
  closeBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    close();
  });
  wrap.addEventListener("click", function (e) {
    if (e.target === wrap) close();
  });

  // 支持用 #help 直接打开手册，方便分享链接与自动化测试
  if (location.hash === "#help") open();
  window.addEventListener("hashchange", function () {
    if (location.hash === "#help") open();
  });

  // 手册打开时，键盘事件不再传给游戏，避免误操作
  document.addEventListener("keydown", function (e) {
    if (!wrap.classList.contains("on")) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "Tab") e.preventDefault();
    e.stopPropagation();
  }, true);
})();
