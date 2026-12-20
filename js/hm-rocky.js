(function () {
  "use strict";

  /* Rocky: pequeño compañero SVG que recorre el borde visible de la ficha. */

  var SPEED = 40;
  var TURN_PAUSE = 0.65;

  var root = null;
  var panel = null;
  var el = null;
  var sprite = null;
  var bobEl = null;
  var limbs = [];
  var initialized = false;

  var active = false;
  var raf = 0;
  var lastTs = 0;
  var phase = 0;
  var gait = 0;
  var facing = 1;
  var targetFacing = 1;
  var dir = 1;
  var pos = 0;
  var minPos = 0;
  var maxPos = 0;
  var sideMode = true;
  var pauseT = 0.45;
  var hideTimer = 0;
  var resizeTimer = 0;

  var SVG = [
    '<svg viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">',
    '<defs>',
    '<linearGradient id="rkShell" x1="0.2" y1="0" x2="0.75" y2="1">',
    '<stop offset="0" stop-color="#dfb47d"/><stop offset="0.5" stop-color="#aa7241"/><stop offset="1" stop-color="#704727"/>',
    '</linearGradient>',
    '<linearGradient id="rkArm" x1="0.2" y1="0" x2="0.8" y2="1">',
    '<stop offset="0" stop-color="#d2a06a"/><stop offset="0.55" stop-color="#a46d3d"/><stop offset="1" stop-color="#744b2b"/>',
    '</linearGradient>',
    '<linearGradient id="rkLegDark" x1="0.2" y1="0" x2="0.8" y2="1">',
    '<stop offset="0" stop-color="#9d6d42"/><stop offset="0.55" stop-color="#70492a"/><stop offset="1" stop-color="#4c311d"/>',
    '</linearGradient>',
    '<linearGradient id="rkLegLight" x1="0.2" y1="0" x2="0.8" y2="1">',
    '<stop offset="0" stop-color="#d0a06b"/><stop offset="0.6" stop-color="#99673c"/><stop offset="1" stop-color="#6a4528"/>',
    '</linearGradient>',
    '<radialGradient id="rkBelly" cx="0.5" cy="0.3" r="0.85">',
    '<stop offset="0" stop-color="#6f4d33"/><stop offset="1" stop-color="#2b1a10"/>',
    '</radialGradient>',
    '</defs>',
    '<g data-bob>',
    /* Patas traseras */
    '<g class="rk-limb" data-limb="legL" data-px="46" data-py="54">',
    '<path d="M47 51 L54 56 L43 70 L37 90 L27 90 L34 69 L40 56 Z" fill="url(#rkLegDark)" stroke="#3a2415" stroke-width="2.2" stroke-linejoin="round"/>',
    '<path d="M30 86 L34 82 M36 87 L39 82" stroke="#3a2415" stroke-width="1.2" stroke-linecap="round" fill="none"/>',
    '<path d="M39 57 Q44 54 47 58 L45 63 Q41 61 38 62 Z" fill="#5a9f88" opacity="0.82"/>',
    '<path d="M39 65 L43 68 L41 74" stroke="#4b2e1a" stroke-width="1.1" stroke-linecap="round" fill="none"/>',
    '</g>',
    '<g class="rk-limb" data-limb="legR" data-px="74" data-py="54">',
    '<g transform="translate(120 0) scale(-1 1)">',
    '<path d="M47 51 L54 56 L43 70 L37 90 L27 90 L34 69 L40 56 Z" fill="url(#rkLegDark)" stroke="#3a2415" stroke-width="2.2" stroke-linejoin="round"/>',
    '<path d="M30 86 L34 82 M36 87 L39 82" stroke="#3a2415" stroke-width="1.2" stroke-linecap="round" fill="none"/>',
    '<path d="M39 57 Q44 54 47 58 L45 63 Q41 61 38 62 Z" fill="#4f9480" opacity="0.7"/>',
    '<path d="M39 65 L43 68 L41 74" stroke="#4b2e1a" stroke-width="1.1" stroke-linecap="round" fill="none"/>',
    '</g>',
    '</g>',
    /* Zona ventral estriada */
    '<path d="M45 54 Q60 49 75 54 L72 69 Q60 74 48 69 Z" fill="url(#rkBelly)" stroke="#2e1c10" stroke-width="2"/>',
    '<g stroke="#1e1109" stroke-width="1.3" opacity="0.6" fill="none" stroke-linecap="round">',
    '<path d="M52 56 L52 67"/><path d="M56 55 L56 69"/><path d="M60 54 L60 70"/><path d="M64 55 L64 69"/><path d="M68 56 L68 67"/>',
    '</g>',
    /* Caparazón */
    '<path d="M30 46 Q32 32 44 26 Q54 18 68 20 Q84 21 91 33 Q95 43 90 52 Q82 60 68 62 Q52 62 40 57 Q32 53 30 46 Z" fill="url(#rkShell)" stroke="#3a2415" stroke-width="2.6" stroke-linejoin="round"/>',
    '<path d="M42 32 Q54 22 70 23 Q80 24 86 32 Q76 29 64 29 Q52 30 42 32 Z" fill="#f0cb96" opacity="0.5"/>',
    '<path d="M32 45 L43 39 L48 55 L40 54 Z" fill="#8c5a33" opacity="0.5"/>',
    '<path d="M88 45 L77 39 L72 55 L80 54 Z" fill="#845331" opacity="0.48"/>',
    '<path d="M45 27 Q56 20 68 21" stroke="#f5d7a7" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.45"/>',
    /* Grietas */
    '<g stroke="#4c2e19" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.82">',
    '<path d="M50 26 L54 34 L49 41"/><path d="M54 34 L59 37"/>',
    '<path d="M68 22 L66 32 L71 38"/><path d="M66 32 L62 35"/>',
    '<path d="M39 42 L46 46 L43 53"/><path d="M46 46 L50 45"/>',
    '<path d="M81 40 L75 46 L79 52"/><path d="M76 34 L80 38"/>',
    '<path d="M58 47 L61 52 L57 56 L60 60"/>',
    '</g>',
    /* Manchas verde azulado */
    '<path d="M34 43 Q36 35 45 32 L50 36 Q45 39 44 45 Q38 46 34 43 Z" fill="#5a9f88" opacity="0.86"/>',
    '<path d="M38 38 Q42 35 46 36 L44 39 Q40 39 38 41 Z" fill="#8bc7b3" opacity="0.6"/>',
    '<path d="M73 27 Q82 28 87 36 Q81 38 76 35 Q73 32 73 27 Z" fill="#4f9380" opacity="0.8"/>',
    '<path d="M64 24 Q68 23 71 25 L69 28 Q66 27 64 27 Z" fill="#68a992" opacity="0.65"/>',
    /* Pata central delantera */
    '<g class="rk-limb" data-limb="legM" data-px="60" data-py="64">',
    '<path d="M56 60 L65 60 L63 74 L63 91 L54 91 L55 74 Z" fill="url(#rkLegLight)" stroke="#3a2415" stroke-width="2.2" stroke-linejoin="round"/>',
    '<path d="M57 66 Q60 63 63 66 L62 71 Q59 69 56 70 Z" fill="#63a891" opacity="0.82"/>',
    '<path d="M59 80 L60 91 M56 88 L57 91 M62 88 L61 91" stroke="#3a2415" stroke-width="1.2" stroke-linecap="round" fill="none"/>',
    '</g>',
    /* Brazo izquierdo */
    '<g class="rk-limb" data-limb="armL" data-px="42" data-py="43">',
    '<path d="M44 37 C33 34 21 38 14 46 C9 52 8 60 9 68 L10 82 L5 88 L11 92 L22 90 L24 84 L20 74 L21 62 C22 56 28 54 36 53 L47 51 Z" fill="url(#rkArm)" stroke="#3a2415" stroke-width="2.4" stroke-linejoin="round"/>',
    '<path d="M39 39 C30 38 22 41 16 47" stroke="#f0cb96" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.42"/>',
    '<path d="M18 42 Q24 38 30 41 L28 47 Q23 44 18 48 Z" fill="#59a089" opacity="0.86"/>',
    '<path d="M12 89 L16 86 L18 89" stroke="#3a2415" stroke-width="1.2" stroke-linecap="round" fill="none"/>',
    '<path d="M21 56 L17 66 L20 74 M11 71 L15 78" stroke="#4a2d1a" stroke-width="1.15" stroke-linecap="round" fill="none" opacity="0.85"/>',
    '</g>',
    /* Brazo derecho (espejo) */
    '<g class="rk-limb" data-limb="armR" data-px="78" data-py="43">',
    '<g transform="translate(120 0) scale(-1 1)">',
    '<path d="M44 37 C33 34 21 38 14 46 C9 52 8 60 9 68 L10 82 L5 88 L11 92 L22 90 L24 84 L20 74 L21 62 C22 56 28 54 36 53 L47 51 Z" fill="url(#rkArm)" stroke="#3a2415" stroke-width="2.4" stroke-linejoin="round"/>',
    '<path d="M39 39 C30 38 22 41 16 47" stroke="#f0cb96" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.42"/>',
    '<path d="M18 42 Q24 38 30 41 L28 47 Q23 44 18 48 Z" fill="#4f9480" opacity="0.78"/>',
    '<path d="M12 89 L16 86 L18 89" stroke="#3a2415" stroke-width="1.2" stroke-linecap="round" fill="none"/>',
    '<path d="M21 56 L17 66 L20 74 M11 71 L15 78" stroke="#4a2d1a" stroke-width="1.15" stroke-linecap="round" fill="none" opacity="0.85"/>',
    '</g>',
    '</g>',
    '</g>',
    '</svg>'
  ].join("");

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function init() {
    if (initialized) return true;
    root = document.getElementById("hmExplorer");
    panel = document.getElementById("hmPanel");
    if (!root || !panel) return false;

    el = document.createElement("div");
    el.className = "hm-rocky";
    el.setAttribute("aria-hidden", "true");
    el.hidden = true;
    el.innerHTML = '<div class="hm-rocky__sprite">' + SVG + "</div>";
    root.appendChild(el);

    sprite = el.querySelector(".hm-rocky__sprite");
    bobEl = el.querySelector("[data-bob]");
    var nodes = el.querySelectorAll("[data-limb]");
    for (var i = 0; i < nodes.length; i++) {
      limbs.push({
        id: nodes[i].getAttribute("data-limb"),
        px: parseFloat(nodes[i].getAttribute("data-px")),
        py: parseFloat(nodes[i].getAttribute("data-py")),
        el: nodes[i]
      });
    }

    window.addEventListener("resize", onResize);
    initialized = true;
    return true;
  }

  function getBounds(r) {
    var isSide = r.height > window.innerHeight * 0.8 && r.width < window.innerWidth * 0.8;
    if (isSide) {
      var top = Math.max(r.top + 82, 82);
      var bottom = Math.min(r.bottom - 82, window.innerHeight - 82);
      if (bottom - top < 40) {
        top = r.top + 30;
        bottom = r.bottom - 30;
      }
      return { side: true, min: top, max: bottom };
    }
    var left = r.left + 52;
    var right = r.right - 52;
    if (right - left < 30) {
      left = r.left + 10;
      right = r.right - 10;
    }
    return { side: false, min: left, max: right };
  }

  function resetPath(r) {
    var b = getBounds(r);
    sideMode = b.side;
    minPos = b.min;
    maxPos = b.max;
    dir = 1;
    pos = minPos + (maxPos - minPos) * 0.3;
    targetFacing = sideMode ? -1 : 1;
    facing = targetFacing;
    phase = 0;
    gait = 0;
    pauseT = 0.15;
  }

  function setLimbAngles(amp) {
    for (var i = 0; i < limbs.length; i++) {
      var limb = limbs[i];
      var a = 0;
      if (!amp) {
        a = 0;
      } else if (limb.id === "armL") {
        a = (13 * Math.sin(phase) + 2.5) * amp;
      } else if (limb.id === "armR") {
        a = (12.5 * Math.sin(phase + Math.PI) - 2.5) * amp;
      } else if (limb.id === "legL") {
        a = 15 * Math.sin(phase + Math.PI * 0.6) * amp;
      } else if (limb.id === "legR") {
        a = 15 * Math.sin(phase + Math.PI * 1.6) * amp;
      } else if (limb.id === "legM") {
        a = 13 * Math.sin(phase + 0.25) * amp;
      }
      limb.el.setAttribute("transform", "rotate(" + a.toFixed(2) + " " + limb.px + " " + limb.py + ")");
    }
  }

  function applyPose(r) {
    if (!el || !r) return;
    var ax, ay;
    if (sideMode) {
      ax = r.left;
      ay = pos;
      el.style.transform = "translate3d(" + ax.toFixed(1) + "px," + ay.toFixed(1) + "px,0) rotate(-90deg)";
    } else {
      ax = pos;
      ay = r.top;
      el.style.transform = "translate3d(" + ax.toFixed(1) + "px," + ay.toFixed(1) + "px,0)";
    }
    if (sprite) sprite.style.transform = "scaleX(" + facing.toFixed(3) + ")";
    var amp = clamp(gait, 0, 1);
    if (bobEl) {
      bobEl.setAttribute("transform", "translate(0 " + (-Math.abs(Math.sin(phase)) * 3 * amp).toFixed(2) + ")");
    }
    setLimbAngles(amp);
  }

  function frame(now) {
    if (!active || !panel) return;
    raf = window.requestAnimationFrame(frame);
    var r = panel.getBoundingClientRect();
    if (!r.width || !r.height) return;

    var b = getBounds(r);
    if (b.side !== sideMode) {
      resetPath(r);
      b = getBounds(r);
    }
    minPos = b.min;
    maxPos = b.max;
    pos = clamp(pos, minPos, maxPos);

    var dt = (now - lastTs) / 1000;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    lastTs = now;

    if (pauseT > 0) {
      pauseT -= dt;
      gait += (0 - gait) * (1 - Math.exp(-9 * dt));
    } else {
      pos += dir * SPEED * dt;
      if (pos >= maxPos) {
        pos = maxPos;
        dir = -1;
        pauseT = TURN_PAUSE;
      } else if (pos <= minPos) {
        pos = minPos;
        dir = 1;
        pauseT = TURN_PAUSE;
      }
      gait += (1 - gait) * (1 - Math.exp(-9 * dt));
      phase += dt * 6.8 * gait;
    }

    targetFacing = sideMode ? (dir > 0 ? -1 : 1) : (dir > 0 ? 1 : -1);
    facing += (targetFacing - facing) * Math.min(1, dt * 10);
    applyPose(r);
  }

  function startLoop() {
    if (raf) return;
    lastTs = window.performance && window.performance.now ? window.performance.now() : Date.now();
    raf = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (raf) window.cancelAnimationFrame(raf);
    raf = 0;
  }

  function setActive(open) {
    if (!init()) return;
    window.clearTimeout(hideTimer);
    if (open) {
      active = true;
      el.hidden = false;
      el.classList.remove("is-leaving");
      var r = panel.getBoundingClientRect();
      resetPath(r);
      applyPose(r);
      void el.offsetWidth;
      el.classList.add("is-visible");
      startLoop();
    } else {
      active = false;
      stopLoop();
      el.classList.remove("is-visible");
      el.classList.add("is-leaving");
      hideTimer = window.setTimeout(function () {
        if (!active && el) {
          el.hidden = true;
          el.classList.remove("is-leaving");
        }
      }, 260);
    }
  }

  function onResize() {
    if (!active) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      if (!active || !panel) return;
      var r = panel.getBoundingClientRect();
      resetPath(r);
      applyPose(r);
    }, 130);
  }

  window.HMRocky = {
    setActive: setActive,
    refresh: function () {
      if (active && panel) applyPose(panel.getBoundingClientRect());
    }
  };
})();
