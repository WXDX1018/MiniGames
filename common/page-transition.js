/*
 * 小游戏合集 · 通用页面转场
 * 用法：在 <head> 里、<title> 之后加一行
 *   <script src="../common/page-transition.js"></script>
 * 首页用 <script src="common/page-transition.js"></script>
 *
 * 负责：整页跳转的淡入淡出、透明度动画、WebAudio 合成音效、静音开关、返回合集入口。
 * 不依赖任何外部素材；音效偏好保存在 localStorage。
 */
(function () {
  "use strict";

  if (window.__MG_PAGE_TRANSITION__) return;
  window.__MG_PAGE_TRANSITION__ = true;

  var STORAGE_KEY = "mg_page_transition_v1";
  var reduced = !!(window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  var COVER_MS = reduced ? 80 : 340;
  var REVEAL_MS = reduced ? 140 : 460;
  var path = (location.pathname || "").replace(/\\/g, "/");
  var isHome = /(^|\/)index\.html$/i.test(path) || /\/$/.test(path);

  var prefs = {};
  try {
    prefs = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
  } catch (e) {
    prefs = {};
  }
  var soundOn = prefs.sound !== false;
  var pendingReveal = false;

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sound: soundOn }));
    } catch (e) { /* file:// 或隐私模式下忽略 */ }
  }

  /* ---------- 样式 ---------- */
  var css = [
    ".mg-veil{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;",
    "background:radial-gradient(680px 420px at 50% 44%,rgba(74,112,166,.24),rgba(7,9,13,0) 72%),#07090d;",
    "opacity:1;transition:opacity " + REVEAL_MS + "ms cubic-bezier(.22,.61,.36,1);}",
    ".mg-veil.is-covering{transition:opacity " + COVER_MS + "ms cubic-bezier(.4,0,.7,.3);}",
    ".mg-veil.is-revealing,.mg-veil.is-hidden{opacity:0;pointer-events:none;}",
    ".mg-veil.is-hidden{transition:none;}",
    ".mg-veil-core{text-align:center;opacity:0;transform:translateY(12px);",
    "transition:opacity 240ms ease,transform 360ms cubic-bezier(.2,.7,.3,1);}",
    ".mg-veil.is-covering .mg-veil-core{opacity:1;transform:translateY(0);}",
    ".mg-veil.is-revealing .mg-veil-core{opacity:0;transform:translateY(-10px);",
    "transition:opacity 180ms ease,transform 260ms ease;}",
    ".mg-veil-mark{width:44px;height:44px;margin:0 auto 18px;display:grid;place-items:center;",
    "border:1px solid rgba(138,182,255,.34);border-radius:14px;background:rgba(20,28,40,.7);",
    "box-shadow:0 0 36px -12px #5b8fd6;animation:mg-breathe 1.6s ease-in-out infinite;}",
    ".mg-veil-mark b{width:8px;height:8px;border-radius:50%;background:#a9c9ff;",
    "box-shadow:0 0 12px #7fb0ff;animation:mg-pulse 1.2s ease-in-out infinite;}",
    ".mg-veil-title{font-size:11px;letter-spacing:6px;color:#dce8ff;font-weight:700;}",
    ".mg-veil-sub{margin-top:8px;font-size:12px;letter-spacing:3px;color:#77839a;}",
    ".mg-veil-bar{width:108px;height:2px;margin:18px auto 0;border-radius:2px;",
    "background:rgba(255,255,255,.09);overflow:hidden;}",
    ".mg-veil-bar i{display:block;width:38%;height:100%;",
    "background:linear-gradient(90deg,transparent,#8ab6ff,transparent);",
    "animation:mg-slide 1.1s ease-in-out infinite;}",
    "@keyframes mg-breathe{0%,100%{transform:scale(1);opacity:.72}50%{transform:scale(1.08);opacity:1}}",
    "@keyframes mg-pulse{0%,100%{transform:scale(.85);opacity:.6}50%{transform:scale(1.15);opacity:1}}",
    "@keyframes mg-slide{from{transform:translateX(-110%)}to{transform:translateX(320%)}}",
    ".mg-ctrl{position:fixed;bottom:14px;z-index:999999;padding:5px 10px;border-radius:999px;",
    "font-family:inherit;font-size:10px;font-weight:600;line-height:1.4;",
    "letter-spacing:1px;text-decoration:none;cursor:pointer;",
    "color:#8fa4c2;background:rgba(12,16,23,.68);border:1px solid rgba(138,182,255,.18);",
    "-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);",
    "transition:color .2s,border-color .2s,background .2s,opacity .2s;opacity:.62;}",
    ".mg-ctrl:hover,.mg-ctrl:focus-visible{opacity:1;color:#dce8ff;border-color:rgba(138,182,255,.5);",
    "background:rgba(20,28,40,.9);outline:none;}",
    ".mg-home{left:14px;}",
    ".mg-sound{right:14px;}",
    ".mg-sound.is-muted{color:#6f7d93;border-color:rgba(255,255,255,.12);}",
    "@media (max-width:660px){.mg-ctrl{bottom:10px;padding:5px 9px;font-size:9px;}",
    ".mg-home{left:10px}.mg-sound{right:10px}}",
    "@media (prefers-reduced-motion:reduce){.mg-veil-mark,.mg-veil-mark b,.mg-veil-bar i{animation:none;}}"
  ].join("");
  var style = document.createElement("style");
  style.setAttribute("data-mg-transition", "");
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);

  /* ---------- 遮罩 ---------- */
  var label = document.title ? document.title.split("·")[0].trim() : "小游戏合集";
  var veil = document.createElement("div");
  veil.className = "mg-veil";
  veil.setAttribute("aria-hidden", "true");
  veil.innerHTML = '<div class="mg-veil-core">' +
    '<div class="mg-veil-mark"><b></b></div>' +
    '<div class="mg-veil-title">MINI GAMES</div>' +
    '<div class="mg-veil-sub"></div>' +
    '<div class="mg-veil-bar"><i></i></div>' +
    "</div>";
  veil.querySelector(".mg-veil-sub").textContent = label;
  document.documentElement.appendChild(veil);

  /* ---------- 音效（WebAudio 现场合成） ---------- */
  var audioCtx = null;
  function getCtx() {
    if (!soundOn) return null;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function tone(ctx, from, to, delay, duration, type, volume) {
    var t = ctx.currentTime + delay;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + duration);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.03, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  function schedule(ctx, kind) {
    if (kind === "cover") {
      tone(ctx, 540, 190, 0, 0.26, "sine", 0.045);
      tone(ctx, 270, 120, 0.03, 0.2, "triangle", 0.02);
    } else if (kind === "reveal") {
      tone(ctx, 320, 610, 0, 0.2, "sine", 0.03);
      tone(ctx, 640, 940, 0.07, 0.22, "sine", 0.016);
    } else if (kind === "hover") {
      // 悬停反馈：短、轻、偏亮，不抢转场音
      tone(ctx, 720, 960, 0, 0.06, "sine", 0.014);
    } else {
      tone(ctx, 880, 660, 0, 0.08, "triangle", 0.022);
    }
  }

  function play(kind) {
    var ctx = getCtx();
    if (!ctx) return;
    if (ctx.state !== "running") {
      if (kind === "reveal") pendingReveal = true;
      var p = ctx.resume && ctx.resume();
      // 悬停是瞬时反馈：音频未解锁时只尝试解锁，不排队补播，
      // 否则会在用户下一次点击时突然冒出一声。
      if (kind === "hover") return;
      function afterResume() {
        if (kind === "reveal") {
          if (pendingReveal) {
            pendingReveal = false;
            schedule(ctx, "reveal");
          }
        } else {
          schedule(ctx, kind);
        }
      }
      if (p && typeof p.then === "function") {
        p.then(afterResume).catch(function () { /* 浏览器要求先有用户操作，等下次点击再播 */ });
      } else if (ctx.state === "running") {
        afterResume();
      }
      return;
    }
    schedule(ctx, kind);
  }

  /* 供页面内元素复用同一套音效与静音偏好 */
  window.MGSound = { play: play };

  /* ---------- 全局悬停音 ---------- */
  var HOVER_SELECTOR = "a[href], button, [role='button'], input[type='button'], input[type='submit']";
  var lastHoverAt = 0;

  function hoverTarget(el) {
    if (!el || el.nodeType !== 1) return null;
    function usable(node) {
      if (!node || node.disabled || node.getAttribute("aria-disabled") === "true") return false;
      if (node.classList) {
        var cls = node.classList;
        if (cls.contains("locked") || cls.contains("in-slot") || cls.contains("disabled")) return false;
      }
      return true;
    }
    var hit = el.closest ? el.closest(HOVER_SELECTOR) : null;
    if (hit && usable(hit)) return hit;
    // 游戏里的自定义控件很多靠 cursor:pointer 标记，没有统一标签
    for (var node = el; node && node !== document.documentElement; node = node.parentElement) {
      var style = window.getComputedStyle(node);
      if (style.cursor === "pointer" && usable(node)) return node;
    }
    return null;
  }

  document.addEventListener("mouseover", function (event) {
    var el = hoverTarget(event.target);
    // 在同一个控件内部移动不重复响
    if (!el || (event.relatedTarget && el.contains(event.relatedTarget))) return;
    var now = Date.now();
    if (now - lastHoverAt < 80) return; // 快速划过时节流
    lastHoverAt = now;
    play("hover");
  });

  function onFirstGesture() {
    var ctx = getCtx();
    if (!ctx || !pendingReveal) return;
    function go() {
      if (ctx.state === "running" && pendingReveal) {
        pendingReveal = false;
        schedule(ctx, "reveal");
      }
    }
    if (ctx.state === "suspended" && ctx.resume) {
      var p = ctx.resume();
      if (p && typeof p.then === "function") p.then(go).catch(function () {});
    } else {
      go();
    }
  }
  document.addEventListener("pointerdown", onFirstGesture, { once: true });
  document.addEventListener("keydown", onFirstGesture, { once: true });

  /* ---------- 进场动画 ---------- */
  function reveal(quick) {
    if (veil.classList.contains("is-hidden")) return;
    veil.classList.remove("is-revealing");
    veil.classList.add("is-covering");
    var wait = quick ? 40 : 150;
    window.setTimeout(function () {
      veil.classList.remove("is-covering");
      veil.classList.add("is-revealing");
      play("reveal");
      window.setTimeout(function () {
        veil.classList.add("is-hidden");
      }, REVEAL_MS + 30);
    }, wait);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { reveal(false); }, { once: true });
  } else {
    reveal(false);
  }
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) reveal(true);
  });

  /* ---------- 悬浮控件 ---------- */
  var soundBtn = document.createElement("button");
  soundBtn.type = "button";
  soundBtn.className = "mg-ctrl mg-sound";
  function renderSound() {
    soundBtn.textContent = soundOn ? "♪ 转场音开" : "♪ 转场音关";
    soundBtn.classList.toggle("is-muted", !soundOn);
    soundBtn.title = soundOn ? "转场音效：开（点击关闭）" : "转场音效：关（点击开启）";
    soundBtn.setAttribute("aria-label", soundBtn.title);
  }
  renderSound();
  soundBtn.addEventListener("click", function () {
    soundOn = !soundOn;
    savePrefs();
    renderSound();
    if (soundOn) play("tap");
    this.blur();
  });
  document.documentElement.appendChild(soundBtn);

  if (!isHome) {
    var homeBtn = document.createElement("a");
    homeBtn.className = "mg-ctrl mg-home";
    homeBtn.href = "../index.html";
    homeBtn.textContent = "← 合集";
    homeBtn.title = "返回游戏合集";
    homeBtn.setAttribute("aria-label", "返回游戏合集");
    document.documentElement.appendChild(homeBtn);
  }

  /* ---------- 离场动画 + 跳转 ---------- */
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest("a[href]") : null;
    if (!link || link.hasAttribute("download")) return;
    if (link.target && link.target !== "_self") return;

    var url;
    try {
      url = new URL(link.getAttribute("href"), location.href);
    } catch (e) {
      return;
    }
    if (url.protocol !== location.protocol || url.host !== location.host) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    if (!/\.html?$/i.test(url.pathname) && url.pathname !== "/") return;

    event.preventDefault();
    if (veil.classList.contains("is-hidden") || veil.classList.contains("is-revealing")) {
      veil.classList.remove("is-hidden", "is-revealing");
      void veil.offsetWidth; // 强制重排，确保从透明开始淡入
    }
    veil.classList.add("is-covering");
    play("cover");

    var target = url.href;
    window.setTimeout(function () {
      location.href = target;
    }, COVER_MS + 20);
  });
})();
