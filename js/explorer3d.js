(function () {
  "use strict";

  var canvas = document.getElementById("spaceCanvas");
  var photo = document.getElementById("photoPlate");
  var stage = document.getElementById("stage");
  var explorer = document.getElementById("explorer");
  var forceFlat = false;
  try {
    forceFlat = /[?&]flat=1/.test(window.location.search || "");
  } catch (err) {
    forceFlat = false;
  }
  if (forceFlat || !canvas || !stage || !explorer || !window.M30Engine) {
    window.M30Explorer3D = { available: false };
    return;
  }

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var lowPower = coarse || window.innerWidth <= 860 || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

  var engine = null;
  try {
    engine = window.M30Engine.create(canvas, { lowPower: lowPower });
  } catch (err) {
    engine = null;
  }
  if (!engine) {
    window.M30Explorer3D = { available: false };
    return;
  }

  var data = window.M30_DATA || { hotspots: [], about: null };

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

  var PHOTO_POSE = { yaw: 0, pitch: 0, zoom: 1, tx: 0, ty: 0, tz: 0 };
  var YAW_LIMIT = 2.1;
  var PITCH_LIMIT = 0.95;
  var ENTER_DURATION = 1600;
  var HOTSPOT_Z = {
    core: 0,
    blue: 0.06,
    yellow: -0.05,
    foreground: 0.62,
    stragglers: 0.08,
    motion: -0.04,
    filters: 0.02,
    captured: -0.05
  };

  var MIN_ZOOM = 0.6;
  var cssW = window.innerWidth;
  var cssH = window.innerHeight;
  var dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);

  var mode = "intro"; // intro | enter | explore
  var started = true;
  var entering = false;

  var cam = { yaw: 0.5, pitch: 0.18, zoom: 0.56, tx: 0, ty: 0, tz: 0 };
  var shift = { x: 0, y: 0 };
  var shiftTarget = { x: 0, y: 0 };
  var yawVel = 0;
  var pitchVel = 0;
  var bank = 0;
  var tween = null;
  var enterAnim = null;
  var pointerNX = 0;
  var pointerNY = 0;
  var pointerNXT = 0;
  var pointerNYT = 0;

  var departure = 0;
  var spinPhase = 0;
  var sceneTime = 0;
  var uMorph = 1;
  var uSpin = 0;
  var uFaint = 1;
  var uPhoto = 0;

  var rafId = 0;
  var lastNow = 0;
  var hintTimer = 0;

  var pointers = new Map();
  var dragging = false;
  var lastX = 0;
  var lastY = 0;
  var lastT = 0;
  var pinch = null;

  var panelOpen = false;
  var observing = false;
  var activeBtn = null;
  var activeId = null;
  var lastFocused = null;
  var hotspotButtons = [];
  var pendingHotspot = null;
  var openedExplore = false;

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function smoothstep(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function isMobileLayout() {
    return window.innerWidth <= 860;
  }

  function clonePose(p) {
    return { yaw: p.yaw, pitch: p.pitch, zoom: p.zoom, tx: p.tx, ty: p.ty, tz: p.tz };
  }

  function lerpPose(a, b, k) {
    return {
      yaw: a.yaw + (b.yaw - a.yaw) * k,
      pitch: a.pitch + (b.pitch - a.pitch) * k,
      zoom: a.zoom + (b.zoom - a.zoom) * k,
      tx: a.tx + (b.tx - a.tx) * k,
      ty: a.ty + (b.ty - a.ty) * k,
      tz: a.tz + (b.tz - a.tz) * k
    };
  }

  function clampPose(p) {
    p.yaw = clamp(p.yaw, -YAW_LIMIT, YAW_LIMIT);
    p.pitch = clamp(p.pitch, -PITCH_LIMIT, PITCH_LIMIT);
    var zmax = engine.zoomMax || 6;
    p.zoom = clamp(p.zoom, MIN_ZOOM, zmax);
    return p;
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
    hint.textContent = "Arrastra para orbitar · Rueda o pinza para acercarte · Pulsa los puntos";
    hint.classList.remove("is-hidden");
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(function () {
      hint.classList.add("is-hidden");
    }, 10000);
  }

  /* ---------------------------------------------------------------- */
  /* Entrada y bucle                                                  */
  /* ---------------------------------------------------------------- */

  function startEnter() {
    if (mode === "intro" && !entering) {
      entering = true;
      mode = "enter";
      spinPhase = reduceMotion.matches ? 0.5 : spinPhase;
      enterAnim = {
        start: performance.now(),
        dur: reduceMotion.matches ? 480 : ENTER_DURATION,
        from: clonePose(cam),
        fromSpin: spinPhase,
        fromTime: sceneTime
      };
      tween = null;
      yawVel = 0;
      pitchVel = 0;
      pointers.clear();
      dragging = false;
      stage.classList.remove("is-dragging");
      pinch = null;
    }
  }

  function completeEnter() {
    mode = "explore";
    entering = false;
    cam = clonePose(PHOTO_POSE);
    shift.x = 0;
    shift.y = 0;
    shiftTarget.x = 0;
    shiftTarget.y = 0;
    departure = 0;
    spinPhase = 0;
    uMorph = 0;
    uSpin = 0;
    uFaint = 0;
    uPhoto = 1;
    openedExplore = true;
    if (pendingHotspot) {
      var id = pendingHotspot;
      pendingHotspot = null;
      openHotspotById(id);
    } else {
      showHint();
    }
  }

  function currentDepartureTarget() {
    var a = Math.max(Math.abs(cam.yaw) / 0.55, Math.abs(cam.pitch) / 0.5);
    var zdev = 0;
    if (cam.zoom > 1.0001) {
      var zr = Math.min(engine.zoomMax || 6, 2.2);
      zdev = (cam.zoom - 1) / Math.max(0.2, zr - 1);
    }
    return clamp(Math.max(a, zdev), 0, 1);
  }

  function update(now, dt) {
    if (mode === "intro") {
      if (!reduceMotion.matches) {
        pointerNX += (pointerNXT - pointerNX) * 0.05;
        pointerNY += (pointerNYT - pointerNY) * 0.05;
        spinPhase += dt * 0.07;
        var tt = now * 0.001;
        cam.yaw = 0.42 + Math.sin(tt * 0.07) * 0.26 + pointerNX * 0.3;
        cam.pitch = 0.16 + Math.cos(tt * 0.06) * 0.06 + pointerNY * 0.18;
        cam.zoom = 0.58 + Math.sin(tt * 0.05) * 0.05;
      } else {
        cam.yaw = 0.5;
        cam.pitch = 0.18;
        cam.zoom = 0.56;
        spinPhase = 0.5;
      }
      cam.tx = 0;
      cam.ty = 0;
      cam.tz = 0;
      shift.x = 0;
      shift.y = 0;
      shiftTarget.x = 0;
      shiftTarget.y = 0;
      uMorph = 1;
      uSpin = spinPhase;
      uFaint = 1;
      uPhoto = 0;
      return;
    }

    if (mode === "enter") {
      var p = clamp((now - enterAnim.start) / enterAnim.dur, 0, 1);
      var k = easeInOutCubic(p);
      cam = lerpPose(enterAnim.from, PHOTO_POSE, k);
      var p2 = clamp((p - 0.56) / 0.4, 0, 1);
      var k2 = easeInOutCubic(p2);
      uMorph = 1 - k2;
      uSpin = enterAnim.fromSpin * (1 - k2);
      uFaint = 1 - clamp((p - 0.5) / 0.3, 0, 1);
      uPhoto = clamp((p - 0.6) / 0.32, 0, 1);
      shift.x = 0;
      shift.y = 0;
      if (p >= 1) completeEnter();
      return;
    }

    /* --- explore --- */
    if (tween) {
      var q = clamp((now - tween.start) / Math.max(1, tween.dur), 0, 1);
      var e = easeInOutCubic(q);
      var base = lerpPose(tween.from, tween.to, e);
      cam.yaw = base.yaw;
      cam.pitch = base.pitch;
      cam.zoom = base.zoom;
      cam.tx = base.tx;
      cam.ty = base.ty;
      cam.tz = base.tz;
      clampPose(cam);
      if (q >= 1) {
        tween = null;
        yawVel = 0;
        pitchVel = 0;
      }
    } else if (!dragging && pointers.size === 0 && !pinch && (Math.abs(yawVel) > 0.002 || Math.abs(pitchVel) > 0.002)) {
      cam.yaw += yawVel * dt;
      cam.pitch += pitchVel * dt;
      var beforeYaw = cam.yaw;
      var beforePitch = cam.pitch;
      clampPose(cam);
      if (cam.yaw !== beforeYaw) yawVel = 0;
      if (cam.pitch !== beforePitch) pitchVel = 0;
      var decay = Math.pow(0.92, dt / 0.016);
      yawVel *= decay;
      pitchVel *= decay;
    }

    if (reduceMotion.matches) {
      shift.x = shiftTarget.x;
      shift.y = shiftTarget.y;
    } else {
      var ks = 1 - Math.exp(-dt * 6.5);
      shift.x += (shiftTarget.x - shift.x) * ks;
      shift.y += (shiftTarget.y - shift.y) * ks;
    }

    var td = currentDepartureTarget();
    if (reduceMotion.matches) {
      departure = td;
    } else {
      departure += (td - departure) * (1 - Math.exp(-dt * 7));
      if (Math.abs(td - departure) < 0.001) departure = td;
    }

    uMorph = smoothstep(0, 0.65, departure);
    uFaint = smoothstep(0.04, 0.42, departure);
    uPhoto = 1 - smoothstep(0.05, 0.5, departure);

    if (!reduceMotion.matches) {
      if (departure > 0.15) spinPhase += dt * 0.11;
      if (departure < 0.03) spinPhase = 0;
    } else {
      spinPhase = 0;
    }
    uSpin = spinPhase;

    var pct = Math.round(cam.zoom * 100) + "%";
    if (zoomLabel && zoomLabel.textContent !== pct) zoomLabel.textContent = pct;
  }

  function updateHotspots() {
    if (!hotspotLayer) return;
    var show = mode === "explore";
    for (var i = 0; i < hotspotButtons.length; i++) {
      var item = hotspotButtons[i];
      var btn = item.btn;
      if (!show) {
        btn.style.visibility = "hidden";
        continue;
      }
      var pr = engine.project(item.hs._wx, item.hs._wy, item.hs._wz * uMorph);
      if (!pr.visible || pr.x < -40 || pr.x > cssW + 40 || pr.y < -40 || pr.y > cssH + 40) {
        btn.style.visibility = "hidden";
        continue;
      }
      btn.style.visibility = "visible";
      btn.style.transform = "translate3d(" + pr.x.toFixed(1) + "px," + pr.y.toFixed(1) + "px,0) translate(-50%,-50%)";
    }
  }

  function frame(now) {
    rafId = window.requestAnimationFrame(frame);
    var dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
    lastNow = now;
    if (!reduceMotion.matches) {
      sceneTime += dt;
    }
    if (!dragging || reduceMotion.matches) {
      bank += (0 - bank) * Math.min(1, dt * 3.0);
    }
    update(now, dt);
    engine.render({
      yaw: cam.yaw,
      pitch: cam.pitch,
      zoom: cam.zoom,
      tx: cam.tx,
      ty: cam.ty,
      tz: cam.tz,
      shiftX: shift.x,
      shiftY: shift.y,
      morph: uMorph,
      spin: uSpin,
      time: sceneTime,
      faint: uFaint,
      photo: uPhoto,
      roll: bank,
      calm: reduceMotion.matches
    });
    if (photo) {
      photo.style.opacity = uPhoto <= 0.001 ? "0" : uPhoto >= 0.999 ? "1" : uPhoto.toFixed(3);
    }
    updateHotspots();
  }

  function startLoop() {
    if (rafId) return;
    lastNow = 0;
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function resize() {
    cssW = Math.max(1, window.innerWidth);
    cssH = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
    engine.resize(cssW, cssH, dpr);
    if (mode === "explore" || mode === "enter") {
      if (cam.zoom > engine.zoomMax) cam.zoom = engine.zoomMax;
      if (tween && tween.to.zoom > engine.zoomMax) tween.to.zoom = engine.zoomMax;
    }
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
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
    if ("inert" in panel) panel.inert = true;
    document.body.classList.remove("has-panel");
    shiftTarget.x = 0;
    shiftTarget.y = 0;

    var target = activeBtn || lastFocused;
    clearActive();

    if (restoreFocus && target && typeof target.focus === "function") {
      try {
        target.focus({ preventScroll: true });
      } catch (err) {
        /* noop */
      }
    }
  }

  function clearActive() {
    if (activeBtn) {
      activeBtn.classList.remove("is-active");
      activeBtn.setAttribute("aria-expanded", "false");
    }
    activeBtn = null;
    activeId = null;
  }

  /* ---------------------------------------------------------------- */
  /* Tweening y navegación                                            */
  /* ---------------------------------------------------------------- */

  function stopInertia() {
    yawVel = 0;
    pitchVel = 0;
  }

  function tweenTo(to, dur) {
    stopInertia();
    var target = clampPose(clonePose(to));
    var d = reduceMotion.matches ? 0 : dur;
    if (d <= 0) {
      cam.yaw = target.yaw;
      cam.pitch = target.pitch;
      cam.zoom = target.zoom;
      cam.tx = target.tx;
      cam.ty = target.ty;
      cam.tz = target.tz;
      tween = null;
      return;
    }
    tween = {
      from: clonePose(cam),
      to: target,
      start: performance.now(),
      dur: d
    };
  }

  function zoomBy(factor) {
    if (mode !== "explore") return;
    hideHint();
    var to = clonePose(cam);
    to.zoom = clamp(cam.zoom * factor, MIN_ZOOM, engine.zoomMax);
    tweenTo(to, 280);
  }

  function resetView() {
    if (mode !== "explore") return;
    hideHint();
    closePanel(false);
    shiftTarget.x = 0;
    shiftTarget.y = 0;
    tweenTo(PHOTO_POSE, 980);
  }

  function flyToHotspot(hs) {
    var mobile = isMobileLayout();
    var exR = 0;
    var exB = 0;
    if (panel) {
      if (mobile) exB = Math.min(panel.offsetHeight || 0, cssH);
      else exR = Math.min(panel.offsetWidth || 430, cssW);
    }
    var targetCx = (cssW - exR) / 2;
    var targetCy = (cssH - exB) / 2;
    shiftTarget.x = (targetCx / cssW) * 2 - 1;
    shiftTarget.y = 1 - (targetCy / cssH) * 2;

    var to = clonePose(cam);
    to.tx = hs._wx;
    to.ty = hs._wy;
    to.tz = hs._wz * 0.9;
    to.zoom = clamp(Math.max(cam.zoom, 2.15), 1, engine.zoomMax);
    tweenTo(to, 800);
  }

  /* ---------------------------------------------------------------- */
  /* Puntos calientes                                                 */
  /* ---------------------------------------------------------------- */

  function buildHotspots() {
    if (!hotspotLayer || !data.hotspots) return;
    hotspotLayer.textContent = "";
    hotspotButtons = [];
    var halfW = engine.halfW;
    data.hotspots.forEach(function (hs, i) {
      hs._wx = (hs.x / 100 - 0.5) * 2 * halfW;
      hs._wy = (0.5 - hs.y / 100) * 2;
      hs._wz = HOTSPOT_Z[hs.id] || 0;

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hotspot" + (hs.x > 72 ? " hotspot--flip" : "");
      btn.dataset.id = hs.id;
      btn.setAttribute("aria-label", hs.label + ". " + hs.title);
      btn.setAttribute("aria-haspopup", "dialog");
      btn.setAttribute("aria-expanded", "false");
      btn.style.visibility = "hidden";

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
      hotspotButtons.push({ hs: hs, btn: btn });
    });
  }

  function selectHotspot(hs, btn) {
    if (mode !== "explore") return;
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
    flyToHotspot(hs);
  }

  function openHotspotById(id) {
    if (mode !== "explore") {
      pendingHotspot = id;
      return false;
    }
    for (var i = 0; i < hotspotButtons.length; i++) {
      if (hotspotButtons[i].hs.id === id) {
        selectHotspot(hotspotButtons[i].hs, hotspotButtons[i].btn);
        return true;
      }
    }
    return false;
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
  /* Modo observación                                                 */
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
  /* Salida al selector de proyectos                                  */
  /* ---------------------------------------------------------------- */

  function leave() {
    entering = false;
    mode = "intro";
    enterAnim = null;
    tween = null;
    stopInertia();
    pointers.clear();
    dragging = false;
    stage.classList.remove("is-dragging");
    pinch = null;
    pendingHotspot = null;
    closePanel(false);
    clearActive();
    if (observing) {
      observing = false;
      document.body.classList.remove("is-observing");
      if (observeBtn) observeBtn.setAttribute("aria-pressed", "false");
    }
    hideHint();
    var calm = reduceMotion.matches;
    cam.yaw = calm ? 0.5 : 0.42;
    cam.pitch = calm ? 0.18 : 0.16;
    cam.zoom = calm ? 0.56 : 0.58;
    cam.tx = cam.ty = cam.tz = 0;
    shift.x = 0;
    shift.y = 0;
    shiftTarget.x = 0;
    shiftTarget.y = 0;
    yawVel = 0;
    pitchVel = 0;
    bank = 0;
    departure = 0;
    spinPhase = 0;
    uMorph = 1;
    uSpin = 0;
    uFaint = 1;
    uPhoto = 0;
    if (photo) photo.style.opacity = "0";
    for (var i = 0; i < hotspotButtons.length; i++) {
      hotspotButtons[i].btn.style.visibility = "hidden";
    }
  }

  /* ---------------------------------------------------------------- */
  /* Puntero: orbitar, arrastrar, pinza, rueda                        */
  /* ---------------------------------------------------------------- */

  function localTouchList() {
    var pts = [];
    pointers.forEach(function (p) {
      pts.push(p);
    });
    return pts;
  }

  function beginPinch() {
    var pts = localTouchList();
    if (pts.length < 2) return;
    var dx = pts[0].x - pts[1].x;
    var dy = pts[0].y - pts[1].y;
    var dist = Math.hypot(dx, dy);
    if (dist < 8) {
      pinch = null;
      return;
    }
    pinch = { dist0: dist, zoom0: cam.zoom };
    tween = null;
  }

  function updatePinch() {
    if (!pinch) return;
    var pts = localTouchList();
    if (pts.length < 2) return;
    var dx = pts[0].x - pts[1].x;
    var dy = pts[0].y - pts[1].y;
    var dist = Math.hypot(dx, dy);
    cam.zoom = clamp(pinch.zoom0 * (dist / pinch.dist0), MIN_ZOOM, engine.zoomMax);
  }

  function onPointerDown(e) {
    if (mode !== "explore") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    var target = e.target;
    if (target && target.closest && target.closest(".hotspot")) return;

    try {
      stage.setPointerCapture(e.pointerId);
    } catch (err) {
      /* noop */
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tween = null;
    stopInertia();
    hideHint();

    if (pointers.size === 1) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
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
    if (mode !== "explore") return;

    if (pointers.size >= 2) {
      updatePinch();
      return;
    }
    if (!dragging) return;

    var now = performance.now();
    var dx = e.clientX - lastX;
    var dy = e.clientY - lastY;
    var dt = Math.max(1, now - lastT);
    var dyaw = -dx * 0.0046;
    var dpitch = dy * 0.0038;

    cam.yaw = clamp(cam.yaw + dyaw, -YAW_LIMIT, YAW_LIMIT);
    cam.pitch = clamp(cam.pitch + dpitch, -PITCH_LIMIT, PITCH_LIMIT);
    bank = clamp(bank - dx * 0.0003, -0.06, 0.06);

    yawVel = 0.75 * (dyaw / (dt / 1000)) + 0.25 * yawVel;
    pitchVel = 0.75 * (dpitch / (dt / 1000)) + 0.25 * pitchVel;
    lastX = e.clientX;
    lastY = e.clientY;
    lastT = now;
  }

  function onPointerEnd(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 1) {
      var rest = localTouchList()[0];
      pinch = null;
      dragging = true;
      lastX = rest.x;
      lastY = rest.y;
      lastT = performance.now();
      stopInertia();
      return;
    }
    if (pointers.size === 0) {
      pinch = null;
      var wasDragging = dragging;
      dragging = false;
      stage.classList.remove("is-dragging");
      if (wasDragging && reduceMotion.matches) {
        stopInertia();
      } else if (wasDragging && e.type === "pointerup" && performance.now() - lastT < 90) {
        /* la inercia continúa en el bucle con yawVel/pitchVel */
      } else {
        stopInertia();
      }
    }
  }

  function onWheel(e) {
    if (mode !== "explore") return;
    e.preventDefault();
    tween = null;
    stopInertia();
    hideHint();
    var d = e.deltaY;
    if (e.deltaMode === 1) d *= 16;
    else if (e.deltaMode === 2) d *= cssH || 800;
    var factor = clamp(Math.exp(-d * 0.0015), 0.45, 2.3);
    cam.zoom = clamp(cam.zoom * factor, MIN_ZOOM, engine.zoomMax);
  }

  function onDoubleClick(e) {
    if (mode !== "explore") return;
    var target = e.target;
    if (target && target.closest && target.closest(".hotspot")) return;
    hideHint();
    if (departure < 0.25) {
      var to = clonePose(cam);
      to.zoom = clamp(Math.max(cam.zoom * 1.6, 2.2), 1, engine.zoomMax);
      tweenTo(to, 620);
    } else {
      resetView();
    }
  }

  /* ---------------------------------------------------------------- */
  /* Teclado                                                          */
  /* ---------------------------------------------------------------- */

  function onKeyDown(e) {
    if (mode !== "explore") return;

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
      if (window.M30Explorer3D && typeof window.M30Explorer3D.onExit === "function") {
        e.preventDefault();
        window.M30Explorer3D.onExit();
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

    var yawStep = e.shiftKey ? 0.16 : 0.07;
    var pitchStep = e.shiftKey ? 0.14 : 0.06;

    switch (e.key) {
      case "ArrowLeft":
        tween = null;
        stopInertia();
        cam.yaw = clamp(cam.yaw - yawStep, -YAW_LIMIT, YAW_LIMIT);
        break;
      case "ArrowRight":
        tween = null;
        stopInertia();
        cam.yaw = clamp(cam.yaw + yawStep, -YAW_LIMIT, YAW_LIMIT);
        break;
      case "ArrowUp":
        tween = null;
        stopInertia();
        cam.pitch = clamp(cam.pitch + pitchStep, -PITCH_LIMIT, PITCH_LIMIT);
        break;
      case "ArrowDown":
        tween = null;
        stopInertia();
        cam.pitch = clamp(cam.pitch - pitchStep, -PITCH_LIMIT, PITCH_LIMIT);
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
        resetView();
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
    hideHint();
  }

  /* ---------------------------------------------------------------- */
  /* Eventos                                                          */
  /* ---------------------------------------------------------------- */

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 90);
  });
  window.addEventListener("orientationchange", function () {
    window.setTimeout(resize, 140);
  });

  window.addEventListener(
    "pointermove",
    function (e) {
      if (mode !== "intro" || reduceMotion.matches) return;
      pointerNXT = clamp((e.clientX / cssW - 0.5) * 2, -1, 1);
      pointerNYT = clamp((e.clientY / cssH - 0.5) * 2, -1, 1);
    },
    { passive: true }
  );

  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", onPointerEnd);
  stage.addEventListener("pointercancel", onPointerEnd);
  stage.addEventListener("wheel", onWheel, { passive: false });
  stage.addEventListener("dblclick", onDoubleClick);
  stage.addEventListener("dragstart", function (e) {
    e.preventDefault();
  });

  if (zoomInBtn) zoomInBtn.addEventListener("click", function () { zoomBy(1.4); });
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", function () { zoomBy(1 / 1.4); });
  if (resetBtn) resetBtn.addEventListener("click", function () { resetView(); });
  if (observeBtn) observeBtn.addEventListener("click", function () { toggleObserve(true); });
  if (exitObserveBtn) exitObserveBtn.addEventListener("click", function () { toggleObserve(false); });
  if (infoBtn) infoBtn.addEventListener("click", openInfo);
  if (panelCloseBtn) {
    panelCloseBtn.addEventListener("click", function () {
      closePanel(true);
    });
  }

  window.addEventListener("keydown", onKeyDown);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopLoop();
    else startLoop();
  });

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener("change", function () {
      if (reduceMotion.matches) {
        stopInertia();
      }
    });
  }

  canvas.addEventListener("webglcontextlost", function (e) {
    e.preventDefault();
    engine.setLost();
    try {
      var base = window.location.href.split("?")[0].split("#")[0];
      window.location.replace(base + "?flat=1" + window.location.hash);
    } catch (err) {
      /* noop */
    }
  });

  /* ---------------------------------------------------------------- */
  /* Arranque: mover hotspots al stage y preparar la escena           */
  /* ---------------------------------------------------------------- */

  if (hotspotLayer) {
    stage.appendChild(hotspotLayer);
  }
  buildHotspots();

  if (panel && "inert" in panel) panel.inert = true;

  /* Precarga de la foto en alta resolución (la capa DOM sigue siendo la foto). */
  if (photo) {
    photo.style.opacity = "0";
    var hi = new Image();
    hi.onload = function () {
      if (photo.src !== hi.src) photo.src = hi.src;
    };
    hi.src = "assets/m30-large.jpg";
  }

  resize();
  startLoop();

  window.M30Explorer3D = {
    available: true,
    onExit: null,
    enter: function () {
      startEnter();
    },
    exit: leave,
    openHotspot: function (id) {
      if (mode === "explore") return openHotspotById(id);
      pendingHotspot = id;
      return true;
    },
    getMode: function () {
      return mode;
    },
    info: function () {
      return {
        hdr: !!engine.hdr,
        bloom: !!engine.bloom,
        stars: engine.starCount,
        maxPoint: engine.maxPoint,
        skyCount: engine.skyCount,
        cloudCount: engine.cloudCount,
        bloom2: !!engine.bloom2,
        sky: !!engine.sky,
        zoomMax: engine.zoomMax
      };
    }
  };
})();
