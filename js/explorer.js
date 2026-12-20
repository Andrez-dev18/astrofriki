(function () {
  "use strict";

  var stage = document.getElementById("stage");
  var world = document.getElementById("world");
  var explorer = document.getElementById("explorer");
  if (!stage || !world || !explorer) return;

  var IMG_W = 3887;
  var IMG_H = 3427;
  var MIN_ZOOM = 1;
  var MAX_ZOOM = 5;
  var MOBILE_BREAKPOINT = 860;

  var hotspotLayer = document.getElementById("hotspotLayer");
  var hint = document.getElementById("hint");
  var zoomLabel = document.getElementById("zoomLabel");
  var zoomInBtn = document.getElementById("zoomInBtn");
  var zoomOutBtn = document.getElementById("zoomOutBtn");
  var resetBtn = document.getElementById("resetBtn");
  var observeBtn = document.getElementById("observeBtn");
  var infoBtn = document.getElementById("infoBtn");
  var exitObserveBtn = document.getElementById("exitObserveBtn");
  var panel = document.getElementById("panel");
  var panelInner = panel ? panel.querySelector(".panel__inner") : null;
  var panelCloseBtn = document.getElementById("panelCloseBtn");
  var panelKicker = document.getElementById("panelKicker");
  var panelTitle = document.getElementById("panelTitle");
  var panelLead = document.getElementById("panelLead");
  var panelBody = document.getElementById("panelBody");
  var panelFacts = document.getElementById("panelFacts");
  var panelLinks = document.getElementById("panelLinks");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var data = window.M30_DATA || { hotspots: [], about: null };

  var started = false;
  var fit = 0;
  var vw = 0;
  var vh = 0;
  var view = { x: 0, y: 0, zoom: 1 };

  var pointers = new Map();
  var dragging = false;
  var lastX = 0;
  var lastY = 0;
  var lastT = 0;
  var velX = 0;
  var velY = 0;
  var pinch = null;
  var inertiaRaf = 0;
  var anim = null;
  var hintTimer = 0;

  var panelOpen = false;
  var relaxed = false;
  var observing = false;
  var activeBtn = null;
  var activeId = null;
  var lastFocused = null;

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function isMobileLayout() {
    return window.innerWidth <= MOBILE_BREAKPOINT;
  }

  /* ---------------------------------------------------------------- */
  /* Transform                                                        */
  /* ---------------------------------------------------------------- */

  function clampFor(v, useRelaxed) {
    var s = fit * v.zoom;
    var w = IMG_W * s;
    var h = IMG_H * s;
    var exR = 0;
    var exB = 0;
    if (useRelaxed && panelOpen && panel) {
      if (isMobileLayout()) {
        exB = Math.min(panel.offsetHeight || 0, vh);
      } else {
        exR = Math.min(panel.offsetWidth || 430, vw);
      }
    }
    var areaW = vw - exR;
    var areaH = vh - exB;
    if (w <= areaW) {
      v.x = (areaW - w) / 2;
    } else {
      v.x = clamp(v.x, areaW - w, 0);
    }
    if (h <= areaH) {
      v.y = (areaH - h) / 2;
    } else {
      v.y = clamp(v.y, areaH - h, 0);
    }
    return v;
  }

  function clampView() {
    clampFor(view, relaxed && panelOpen);
  }

  function render() {
    if (!fit) return;
    var s = fit * view.zoom;
    world.style.transform = "translate3d(" + view.x.toFixed(2) + "px," + view.y.toFixed(2) + "px,0) scale(" + s.toFixed(5) + ")";
    world.style.setProperty("--inv", (1 / s).toFixed(4));
    var pct = Math.round(view.zoom * 100) + "%";
    if (zoomLabel && zoomLabel.textContent !== pct) zoomLabel.textContent = pct;
  }

  function resize() {
    var nw = stage.clientWidth;
    var nh = stage.clientHeight;
    if (!nw || !nh) return;
    var newFit = Math.min(nw / IMG_W, nh / IMG_H);
    if (fit && (nw !== vw || nh !== vh)) {
      var s0 = fit * view.zoom;
      var wcx = (vw / 2 - view.x) / s0;
      var wcy = (vh / 2 - view.y) / s0;
      fit = newFit;
      vw = nw;
      vh = nh;
      var s1 = fit * view.zoom;
      view.x = nw / 2 - wcx * s1;
      view.y = nh / 2 - wcy * s1;
    } else {
      fit = newFit;
      vw = nw;
      vh = nh;
    }
    clampView();
    render();
  }

  function targetZoomAt(newZoom, cx, cy) {
    newZoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
    var s0 = fit * view.zoom;
    var s1 = fit * newZoom;
    var wx = (cx - view.x) / s0;
    var wy = (cy - view.y) / s0;
    return clampFor({ zoom: newZoom, x: cx - wx * s1, y: cy - wy * s1 }, relaxed && panelOpen);
  }

  function setZoomAt(newZoom, cx, cy) {
    var v = targetZoomAt(newZoom, cx, cy);
    view.zoom = v.zoom;
    view.x = v.x;
    view.y = v.y;
    render();
  }

  function focusPoint() {
    if (panelOpen && panel) {
      if (isMobileLayout()) {
        var bh = Math.min(panel.offsetHeight || 0, vh);
        return { x: vw / 2, y: Math.max(60, (vh - bh) / 2) };
      }
      var pw = Math.min(panel.offsetWidth || 430, vw);
      return { x: Math.max(vw * 0.22, (vw - pw) / 2), y: vh / 2 };
    }
    return { x: vw / 2, y: vh / 2 };
  }

  function fitView() {
    var v = { zoom: 1, x: 0, y: 0 };
    return clampFor(v, false);
  }

  /* ---------------------------------------------------------------- */
  /* Animation                                                        */
  /* ---------------------------------------------------------------- */

  function cancelAnim() {
    if (anim) {
      window.cancelAnimationFrame(anim.raf);
      anim = null;
    }
  }

  function stopInertia() {
    window.cancelAnimationFrame(inertiaRaf);
    inertiaRaf = 0;
    velX = 0;
    velY = 0;
  }

  function animateTo(target, duration) {
    cancelAnim();
    stopInertia();
    if (reduceMotion.matches || duration <= 0) {
      view.zoom = target.zoom;
      view.x = target.x;
      view.y = target.y;
      clampView();
      render();
      return;
    }
    var from = { x: view.x, y: view.y, zoom: view.zoom };
    var to = { x: target.x, y: target.y, zoom: target.zoom };
    var start = performance.now();
    var token = {};
    anim = { raf: 0, token: token };

    function step(now) {
      if (!anim || anim.token !== token) return;
      var t = Math.min(1, (now - start) / duration);
      var k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      view.x = from.x + (to.x - from.x) * k;
      view.y = from.y + (to.y - from.y) * k;
      view.zoom = from.zoom + (to.zoom - from.zoom) * k;
      clampView();
      render();
      if (t < 1) {
        anim.raf = window.requestAnimationFrame(step);
      } else {
        anim = null;
      }
    }

    anim.raf = window.requestAnimationFrame(step);
  }

  function startInertia() {
    if (reduceMotion.matches) return;
    if (Math.hypot(velX, velY) < 0.04) return;
    var last = performance.now();
    window.cancelAnimationFrame(inertiaRaf);

    function step(now) {
      var dt = Math.min(40, Math.max(1, now - last));
      last = now;
      view.x += velX * dt;
      view.y += velY * dt;
      var beforeX = view.x;
      var beforeY = view.y;
      clampView();
      if (view.x !== beforeX) velX = 0;
      if (view.y !== beforeY) velY = 0;
      render();
      var decay = Math.pow(0.9, dt / 16.67);
      velX *= decay;
      velY *= decay;
      if (Math.hypot(velX, velY) > 0.02) {
        inertiaRaf = window.requestAnimationFrame(step);
      } else {
        velX = 0;
        velY = 0;
        inertiaRaf = 0;
      }
    }

    inertiaRaf = window.requestAnimationFrame(step);
  }

  /* ---------------------------------------------------------------- */
  /* Hint                                                             */
  /* ---------------------------------------------------------------- */

  function hideHint() {
    if (!hint) return;
    hint.classList.add("is-hidden");
    window.clearTimeout(hintTimer);
  }

  function showHint() {
    if (!hint) return;
    hint.classList.remove("is-hidden");
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(function () {
      hint.classList.add("is-hidden");
    }, 10000);
  }

  /* ---------------------------------------------------------------- */
  /* Pointer: drag, pinch, wheel, double click                        */
  /* ---------------------------------------------------------------- */

  function localPoint(clientX, clientY) {
    var rect = stage.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function twoPointers() {
    var pts = [];
    pointers.forEach(function (p) {
      pts.push(p);
    });
    return pts;
  }

  function beginPinch() {
    var pts = twoPointers();
    if (pts.length < 2) return;
    var dx = pts[0].x - pts[1].x;
    var dy = pts[0].y - pts[1].y;
    var dist = Math.hypot(dx, dy);
    if (dist < 8) {
      pinch = null;
      return;
    }
    var midClientX = (pts[0].x + pts[1].x) / 2;
    var midClientY = (pts[0].y + pts[1].y) / 2;
    var m = localPoint(midClientX, midClientY);
    var s0 = fit * view.zoom;
    pinch = {
      dist: dist,
      zoom: view.zoom,
      rect: stage.getBoundingClientRect(),
      wx: (m.x - view.x) / s0,
      wy: (m.y - view.y) / s0
    };
  }

  function updatePinch() {
    if (!pinch) return;
    var pts = twoPointers();
    if (pts.length < 2) return;
    var dx = pts[0].x - pts[1].x;
    var dy = pts[0].y - pts[1].y;
    var dist = Math.hypot(dx, dy);
    var newZoom = clamp(pinch.zoom * (dist / pinch.dist), MIN_ZOOM, MAX_ZOOM);
    var mx = (pts[0].x + pts[1].x) / 2 - pinch.rect.left;
    var my = (pts[0].y + pts[1].y) / 2 - pinch.rect.top;
    var s1 = fit * newZoom;
    view.zoom = newZoom;
    view.x = mx - pinch.wx * s1;
    view.y = my - pinch.wy * s1;
    clampView();
    render();
  }

  function onPointerDown(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var target = e.target;
    if (target && target.closest && target.closest(".hotspot")) return;

    try {
      stage.setPointerCapture(e.pointerId);
    } catch (err) {
      /* noop */
    }

    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cancelAnim();
    stopInertia();
    hideHint();

    if (pointers.size === 1) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
      velX = 0;
      velY = 0;
      stage.classList.add("is-dragging");
    } else if (pointers.size === 2) {
      dragging = false;
      stage.classList.remove("is-dragging");
      beginPinch();
    }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      updatePinch();
      return;
    }
    if (!dragging) return;

    var now = performance.now();
    var dx = e.clientX - lastX;
    var dy = e.clientY - lastY;
    var dt = Math.max(1, now - lastT);
    view.x += dx;
    view.y += dy;
    clampView();
    render();

    velX = 0.75 * (dx / dt) + 0.25 * velX;
    velY = 0.75 * (dy / dt) + 0.25 * velY;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = now;
  }

  function onPointerEnd(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);

    if (pointers.size === 1) {
      var rest = twoPointers()[0];
      pinch = null;
      dragging = true;
      lastX = rest.x;
      lastY = rest.y;
      lastT = performance.now();
      velX = 0;
      velY = 0;
      return;
    }
    if (pointers.size === 0) {
      pinch = null;
      var wasDragging = dragging;
      dragging = false;
      stage.classList.remove("is-dragging");
      if (wasDragging && e.type === "pointerup" && performance.now() - lastT < 90) {
        startInertia();
      } else {
        velX = 0;
        velY = 0;
      }
    }
  }

  function onWheel(e) {
    e.preventDefault();
    cancelAnim();
    stopInertia();
    hideHint();
    var d = e.deltaY;
    if (e.deltaMode === 1) d *= 16;
    else if (e.deltaMode === 2) d *= vh || 800;
    var factor = clamp(Math.exp(-d * 0.0018), 0.4, 2.5);
    var p = localPoint(e.clientX, e.clientY);
    setZoomAt(view.zoom * factor, p.x, p.y);
  }

  function resetView(animated) {
    relaxed = false;
    var v = fitView();
    if (animated === false) {
      cancelAnim();
      stopInertia();
      view.zoom = v.zoom;
      view.x = v.x;
      view.y = v.y;
      clampView();
      render();
    } else {
      animateTo(v, 650);
    }
  }

  function onDoubleClick(e) {
    var target = e.target;
    if (target && target.closest && target.closest(".hotspot")) return;
    cancelAnim();
    stopInertia();
    hideHint();
    if (view.zoom > 1.05) {
      resetView(true);
      return;
    }
    var p = localPoint(e.clientX, e.clientY);
    animateTo(targetZoomAt(2.2, p.x, p.y), 550);
  }

  /* ---------------------------------------------------------------- */
  /* Hotspots                                                         */
  /* ---------------------------------------------------------------- */

  function buildHotspots() {
    if (!hotspotLayer || !data.hotspots) return;
    hotspotLayer.textContent = "";
    data.hotspots.forEach(function (hs, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hotspot" + (hs.x > 72 ? " hotspot--flip" : "");
      btn.dataset.id = hs.id;
      btn.style.left = hs.x + "%";
      btn.style.top = hs.y + "%";
      btn.setAttribute("aria-label", hs.label + ". " + hs.title);
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-expanded", "false");

      var pulse = document.createElement("span");
      pulse.className = "hotspot__pulse";
      pulse.setAttribute("aria-hidden", "true");

      var dot = document.createElement("span");
      dot.className = "hotspot__dot";
      dot.setAttribute("aria-hidden", "true");
      dot.textContent = String(i + 1);

      var label = document.createElement("span");
      label.className = "hotspot__label";
      label.setAttribute("aria-hidden", "true");
      label.textContent = hs.label;

      btn.appendChild(pulse);
      btn.appendChild(dot);
      btn.appendChild(label);

      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        selectHotspot(hs, btn);
      });

      hotspotLayer.appendChild(btn);
    });
  }

  function clearActive() {
    if (activeBtn) {
      activeBtn.classList.remove("is-active");
      activeBtn.setAttribute("aria-expanded", "false");
    }
    activeBtn = null;
    activeId = null;
  }

  function focusViewOn(hs) {
    relaxed = true;
    var exR = 0;
    var exB = 0;
    if (panel) {
      if (isMobileLayout()) {
        exB = Math.min(panel.offsetHeight || 0, vh);
      } else {
        exR = Math.min(panel.offsetWidth || 430, vw);
      }
    }
    var cx = (vw - exR) / 2;
    var cy = (vh - exB) / 2;
    var tz = Math.min(MAX_ZOOM, Math.max(view.zoom, 2.1));
    var s = fit * tz;
    var px = (hs.x / 100) * IMG_W;
    var py = (hs.y / 100) * IMG_H;
    var target = clampFor({ zoom: tz, x: cx - px * s, y: cy - py * s }, true);
    animateTo(target, 720);
  }

  function selectHotspot(hs, btn) {
    if (activeId === hs.id && panelOpen) {
      closePanel(true);
      return;
    }
    if (activeBtn && activeBtn !== btn) {
      activeBtn.classList.remove("is-active");
      activeBtn.setAttribute("aria-expanded", "false");
    }
    activeBtn = btn;
    activeId = hs.id;
    btn.classList.add("is-active");
    btn.setAttribute("aria-expanded", "true");
    hideHint();
    openPanel(hs, btn);
    focusViewOn(hs);
  }

  /* ---------------------------------------------------------------- */
  /* Panel                                                            */
  /* ---------------------------------------------------------------- */

  function fillPanel(d) {
    if (panelKicker) panelKicker.textContent = d.kicker || "";
    if (panelTitle) panelTitle.textContent = d.title || "";
    if (panelLead) {
      panelLead.textContent = d.lead || "";
      panelLead.hidden = !d.lead;
    }
    if (panelBody) {
      panelBody.textContent = "";
      (d.body || []).forEach(function (text) {
        var p = document.createElement("p");
        p.textContent = text;
        panelBody.appendChild(p);
      });
    }
    if (panelFacts) {
      panelFacts.textContent = "";
      var facts = d.facts || [];
      facts.forEach(function (f) {
        var wrap = document.createElement("div");
        var dt = document.createElement("dt");
        dt.textContent = f.label;
        var dd = document.createElement("dd");
        dd.textContent = f.value;
        wrap.appendChild(dt);
        wrap.appendChild(dd);
        panelFacts.appendChild(wrap);
      });
      panelFacts.hidden = facts.length === 0;
    }
    if (panelLinks) {
      panelLinks.textContent = "";
      var links = d.links || [];
      links.forEach(function (l) {
        var a = document.createElement("a");
        a.href = l.href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = l.label;
        panelLinks.appendChild(a);
      });
      panelLinks.hidden = links.length === 0;
    }
    if (panelInner) panelInner.scrollTop = 0;
  }

  function openPanel(d, trigger) {
    if (!panel || !d) return;
    fillPanel(d);
    if (!panelOpen) {
      lastFocused = trigger || document.activeElement;
    }
    panelOpen = true;
    panel.classList.add("is-open");
    panel.setAttribute("aria-hidden", "false");
    if ("inert" in panel) panel.inert = false;
    document.body.classList.add("has-panel");
    window.requestAnimationFrame(function () {
      panel.focus({ preventScroll: true });
    });
  }

  function closePanel(restoreFocus) {
    if (!panelOpen || !panel) return;
    panelOpen = false;
    relaxed = false;
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
    if ("inert" in panel) panel.inert = true;
    document.body.classList.remove("has-panel");

    var target = activeBtn || lastFocused;
    clearActive();

    if (fit) {
      var t = clampFor({ zoom: view.zoom, x: view.x, y: view.y }, false);
      if (Math.abs(t.x - view.x) > 0.5 || Math.abs(t.y - view.y) > 0.5) {
        animateTo(t, 480);
      }
    }

    if (restoreFocus && target && typeof target.focus === "function") {
      try {
        target.focus({ preventScroll: true });
      } catch (err) {
        /* noop */
      }
    }
  }

  function openInfo() {
    if (!data.about) return;
    hideHint();
    var wasOpen = panelOpen;
    clearActive();
    openPanel(data.about, infoBtn);
    if (wasOpen) lastFocused = infoBtn;
  }

  /* ---------------------------------------------------------------- */
  /* Observation mode                                                 */
  /* ---------------------------------------------------------------- */

  function toggleObserve(force) {
    var on = typeof force === "boolean" ? force : !observing;
    if (on === observing) return;
    observing = on;
    document.body.classList.toggle("is-observing", on);
    if (observeBtn) observeBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) {
      closePanel(false);
      hideHint();
      if (exitObserveBtn) exitObserveBtn.focus({ preventScroll: true });
    } else if (observeBtn) {
      observeBtn.focus({ preventScroll: true });
    }
  }

  /* ---------------------------------------------------------------- */
  /* Keyboard                                                         */
  /* ---------------------------------------------------------------- */

  function onKeyDown(e) {
    if (!started) return;

    if (e.key === "Escape") {
      if (observing) {
        toggleObserve(false);
        e.preventDefault();
        return;
      }
      if (panelOpen) {
        closePanel(true);
        e.preventDefault();
        return;
      }
      if (window.M30Explorer && typeof window.M30Explorer.onExit === "function") {
        e.preventDefault();
        window.M30Explorer.onExit();
      }
      return;
    }

    if (panelOpen && panel && panel.contains(document.activeElement)) {
      var scroll = 0;
      if (e.key === "ArrowDown") scroll = 70;
      else if (e.key === "ArrowUp") scroll = -70;
      else if (e.key === "PageDown") scroll = (panelInner ? panelInner.clientHeight : 300) * 0.8;
      else if (e.key === "PageUp") scroll = -(panelInner ? panelInner.clientHeight : 300) * 0.8;
      else if (e.key === "Home") {
        if (panelInner) panelInner.scrollTop = 0;
        e.preventDefault();
        return;
      } else if (e.key === "End") {
        if (panelInner) panelInner.scrollTop = panelInner.scrollHeight;
        e.preventDefault();
        return;
      }
      if (scroll && panelInner) {
        panelInner.scrollTop += scroll;
        e.preventDefault();
      }
      return;
    }

    var t = e.target;
    var tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var panStep = e.shiftKey ? 180 : 80;

    switch (e.key) {
      case "ArrowLeft":
        view.x += panStep;
        break;
      case "ArrowRight":
        view.x -= panStep;
        break;
      case "ArrowUp":
        view.y += panStep;
        break;
      case "ArrowDown":
        view.y -= panStep;
        break;
      case "+":
      case "=":
        zoomBy(1.35);
        return;
      case "-":
      case "_":
        zoomBy(1 / 1.35);
        return;
      case "0":
        resetView(true);
        return;
      case "h":
      case "H":
        toggleObserve();
        return;
      case "i":
      case "I":
        openInfo();
        return;
      default:
        return;
    }

    e.preventDefault();
    cancelAnim();
    stopInertia();
    clampView();
    render();
    hideHint();
  }

  function zoomBy(factor) {
    cancelAnim();
    stopInertia();
    var p = focusPoint();
    setZoomAt(view.zoom * factor, p.x, p.y);
    hideHint();
  }

  /* ---------------------------------------------------------------- */
  /* Init / public API                                                */
  /* ---------------------------------------------------------------- */

  function bindEvents() {
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove);
    stage.addEventListener("pointerup", onPointerEnd);
    stage.addEventListener("pointercancel", onPointerEnd);
    stage.addEventListener("wheel", onWheel, { passive: false });
    stage.addEventListener("dblclick", onDoubleClick);
    stage.addEventListener("dragstart", function (e) {
      e.preventDefault();
    });
    stage.addEventListener("contextmenu", function (e) {
      if (dragging) e.preventDefault();
    });

    if (zoomInBtn) zoomInBtn.addEventListener("click", function () { zoomBy(1.4); });
    if (zoomOutBtn) zoomOutBtn.addEventListener("click", function () { zoomBy(1 / 1.4); });
    if (resetBtn) resetBtn.addEventListener("click", function () {
      hideHint();
      resetView(true);
    });
    if (observeBtn) observeBtn.addEventListener("click", function () { toggleObserve(true); });
    if (exitObserveBtn) exitObserveBtn.addEventListener("click", function () { toggleObserve(false); });
    if (infoBtn) infoBtn.addEventListener("click", openInfo);
    if (panelCloseBtn) {
      panelCloseBtn.addEventListener("click", function () {
        closePanel(true);
      });
    }

    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", function () {
      window.setTimeout(resize, 120);
    });
    window.addEventListener("keydown", onKeyDown);

    if (reduceMotion.addEventListener) {
      reduceMotion.addEventListener("change", function () {
        if (reduceMotion.matches) {
          stopInertia();
          cancelAnim();
        }
      });
    }
  }

  function init() {
    buildHotspots();
    bindEvents();
    if (panel) {
      if ("inert" in panel) panel.inert = true;
    }
  }

  function open() {
    if (!started) {
      started = true;
      init();
    }
    fit = 0;
    vw = 0;
    vh = 0;
    relaxed = false;
    view = { x: 0, y: 0, zoom: 1 };
    resize();
    showHint();
  }

  function leave() {
    cancelAnim();
    stopInertia();
    pointers.clear();
    dragging = false;
    stage.classList.remove("is-dragging");
    pinch = null;
    closePanel(false);
    cancelAnim();
    stopInertia();
    if (observing) {
      observing = false;
      document.body.classList.remove("is-observing");
      if (observeBtn) observeBtn.setAttribute("aria-pressed", "false");
    }
    hideHint();
  }

  function openHotspotById(id) {
    if (!started || !data.hotspots) return false;
    for (var i = 0; i < data.hotspots.length; i++) {
      var hs = data.hotspots[i];
      if (hs.id === id) {
        var btn = hotspotLayer ? hotspotLayer.querySelector('.hotspot[data-id="' + id + '"]') : null;
        if (!btn) return false;
        selectHotspot(hs, btn);
        return true;
      }
    }
    return false;
  }

  window.M30Explorer = {
    open: open,
    leave: leave,
    onExit: null,
    openHotspot: openHotspotById,
    closePanel: function () {
      closePanel(false);
    },
    reset: function () {
      resetView(false);
    }
  };
})();
