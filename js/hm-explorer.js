(function () {
  "use strict";

  var data = window.HM_DATA || null;
  var root = document.getElementById("hmExplorer");
  var stage = document.getElementById("hmStage");
  var canvas = document.getElementById("hmCanvas");
  var labelsLayer = document.getElementById("hmLabels");
  var hint = document.getElementById("hmHint");
  var fallback = document.getElementById("hmFallback");

  if (!root || !stage || !canvas || !data) {
    window.HMExplorer = {
      available: false,
      enter: function () {},
      exit: function () {},
      focusStage: function () {}
    };
    return;
  }

  var body = document.body;

  var zoomInBtn = document.getElementById("hmZoomIn");
  var zoomOutBtn = document.getElementById("hmZoomOut");
  var zoomLabel = document.getElementById("hmZoomLabel");
  var resetBtn = document.getElementById("hmReset");
  var pauseBtn = document.getElementById("hmPause");
  var pauseIcon = document.getElementById("hmPauseIcon");
  var playIcon = document.getElementById("hmPlayIcon");
  var infoBtn = document.getElementById("hmInfo");
  var petrovaBtn = document.getElementById("hmPetrova");
  var audioBtn = document.getElementById("hmAudio");
  var audioOnIcon = document.getElementById("hmAudioOnIcon");
  var audioOffIcon = document.getElementById("hmAudioOffIcon");
  var hmAudio = window.HMAudio || null;
  var giftBtn = document.getElementById("hmGift");
  var giftModal = document.getElementById("hmGiftModal");
  var giftBackdrop = document.getElementById("hmGiftBackdrop");
  var giftDialog = document.getElementById("hmGiftDialog");
  var giftCloseBtn = document.getElementById("hmGiftClose");
  var giftBody = document.getElementById("hmGiftBody");
  var backBtn = document.getElementById("hmBackTop");
  var bodyList = document.getElementById("hmBodyList");
  var systemTabsEl = document.getElementById("hmSystemTabs");
  var brandMarkEl = document.getElementById("hmBrandMark");
  var brandTextEl = document.getElementById("hmBrandText");
  var footerCreditEl = document.getElementById("hmFooterCredit");
  var fadeEl = document.getElementById("hmFade");
  var showCardBtn = document.getElementById("hmShowCard");
  var showCardLabel = document.getElementById("hmShowCardLabel");

  var panel = document.getElementById("hmPanel");
  var panelInner = panel ? panel.querySelector(".panel__inner") : null;
  var panelCloseBtn = document.getElementById("hmPanelClose");
  var panelKicker = document.getElementById("hmPanelKicker");
  var panelTitle = document.getElementById("hmPanelTitle");
  var panelLead = document.getElementById("hmPanelLead");
  var panelBody = document.getElementById("hmPanelBody");
  var panelFacts = document.getElementById("hmPanelFacts");
  var panelLinks = document.getElementById("hmPanelLinks");
  var spoilerWrap = document.getElementById("hmPanelSpoiler");
  var spoilerBtn = document.getElementById("hmSpoilerBtn");
  var spoilerBtnLabel = document.getElementById("hmSpoilerBtnLabel");
  var spoilerBody = document.getElementById("hmSpoilerBody");
  var spoilerTitle = document.getElementById("hmSpoilerTitle");
  var spoilerText = document.getElementById("hmSpoilerText");
  var spoilerExtraTitle = document.getElementById("hmSpoilerExtraTitle");
  var spoilerExtra = document.getElementById("hmSpoilerExtra");

  var systems = data.systems || [];
  var activeSystem = null;
  var star = null;
  var bodies = [];
  var items = [];
  var itemLookup = {};
  var labelEls = {};
  var chipEls = {};

  function findSystem(id) {
    for (var i = 0; i < systems.length; i++) {
      if (systems[i].id === id) return systems[i];
    }
    return null;
  }

  function setSystemData(id) {
    var sys = findSystem(id) || systems[0] || null;
    activeSystem = sys;
    star = sys && sys.star ? sys.star : null;
    bodies = sys && sys.bodies ? sys.bodies : [];
    items = [];
    itemLookup = {};
    labelEls = {};
    chipEls = {};
    if (star) items.push(star);
    for (var i = 0; i < bodies.length; i++) items.push(bodies[i]);
    if (sys && sys.ship) items.push(sys.ship);
    for (var j = 0; j < items.length; j++) itemLookup[items[j].id] = items[j];
  }

  setSystemData(systems.length ? systems[0].id : null);

  var engine = null;
  try {
    engine = window.HMEngine ? window.HMEngine.create(canvas) : null;
  } catch (err) {
    engine = null;
  }

  var HOME_YAW = 0.68;
  var HOME_PITCH = 0.38;
  var systemDist = 16;

  var active = false;
  var running = false;
  var rafId = 0;
  var lastNow = 0;
  var simTime = 20;
  var motionTime = 12;
  var paused = false;
  var petrovaOn = false;
  var petrovaMix = 0;
  var selectedId = null;
  var focusId = null;
  var panelMode = null;
  var panelOpen = false;
  var exitTimer = 0;
  var hintTimer = 0;
  var resizeTimer = 0;
  var currentPanelObj = null;
  var switching = false;
  var switchTimer = 0;
  var switchDoneTimer = 0;
  var giftOpen = false;
  var giftPreviousFocus = null;
  var giftHideTimer = 0;
  var giftCarousel = null;
  var giftViewport = null;
  var giftCounter = null;
  var giftSlides = [];
  var giftDots = [];
  var giftIndex = 0;
  var giftDrag = null;
  var giftScrollTimer = 0;
  var giftResizeTimer = 0;
  var giftWheelLock = 0;
  var giftWheelAccum = 0;
  var giftWheelReset = 0;
  var giftSnapTimer = 0;

  var cam = { yaw: HOME_YAW, pitch: HOME_PITCH, dist: 16, tx: 0, ty: 0, tz: 0, sx: 0, sy: 0 };
  var goal = { yaw: HOME_YAW, pitch: HOME_PITCH, dist: 16, tx: 0, ty: 0, tz: 0, sx: 0, sy: 0 };

  var pointers = {};
  var pointerCount = 0;
  var drag = null;
  var prevPinch = 0;
  var lastZoomText = "";

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function getDpr() {
    var cap = window.innerWidth <= 860 ? 1.6 : 2;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  function focusStage() {
    try {
      stage.focus({ preventScroll: true });
    } catch (err) {
      stage.focus();
    }
  }

  function focusPanelClose() {
    if (!panelCloseBtn) return;
    try {
      panelCloseBtn.focus({ preventScroll: true });
    } catch (err) {
      panelCloseBtn.focus();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Sistemas, pestañas y textos dinámicos                               */
  /* ------------------------------------------------------------------ */

  function isStarId(id) {
    var item = itemLookup[id];
    return !!(item && item.isStar);
  }

  function isShipId(id) {
    return !!(activeSystem && activeSystem.ship && activeSystem.ship.id === id);
  }

  function buildSystemTabs() {
    if (!systemTabsEl) return;
    systemTabsEl.innerHTML = "";
    for (var i = 0; i < systems.length; i++) {
      (function (sys, index) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hm-system-tab";
        btn.id = "hm-system-tab-" + sys.id;
        btn.setAttribute("role", "tab");
        btn.setAttribute("data-system", sys.id);
        btn.setAttribute("aria-selected", "false");
        btn.setAttribute("aria-controls", "hmBodyList");
        btn.setAttribute("tabindex", "-1");
        btn.textContent = sys.tabLabel || sys.name;
        btn.addEventListener("click", function () {
          if (switching || !activeSystem || activeSystem.id === sys.id) return;
          switchSystem(sys.id);
        });
        btn.addEventListener("keydown", function (e) {
          var key = e.key;
          if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "ArrowUp" && key !== "ArrowDown" && key !== "Home" && key !== "End") return;
          var tabs = Array.prototype.slice.call(systemTabsEl.querySelectorAll(".hm-system-tab"));
          var current = tabs.indexOf(e.currentTarget);
          if (current < 0) return;
          var next = current;
          if (key === "ArrowLeft" || key === "ArrowUp") next = (current - 1 + tabs.length) % tabs.length;
          if (key === "ArrowRight" || key === "ArrowDown") next = (current + 1) % tabs.length;
          if (key === "Home") next = 0;
          if (key === "End") next = tabs.length - 1;
          e.preventDefault();
          if (next !== current && systems[next]) {
            switchSystem(systems[next].id);
          }
          try {
            tabs[next].focus({ preventScroll: true });
          } catch (err) {
            tabs[next].focus();
          }
        });
        systemTabsEl.appendChild(btn);
      })(systems[i], i);
    }
    syncSystemTabs();
  }

  function syncSystemTabs() {
    if (!systemTabsEl) return;
    var tabs = systemTabsEl.querySelectorAll(".hm-system-tab");
    for (var i = 0; i < tabs.length; i++) {
      var selected = !!activeSystem && tabs[i].getAttribute("data-system") === activeSystem.id;
      tabs[i].setAttribute("aria-selected", selected ? "true" : "false");
      tabs[i].setAttribute("tabindex", selected ? "0" : "-1");
      tabs[i].classList.toggle("is-active", selected);
    }
  }

  function setHintParts(parts, autoHideMs) {
    if (!hint) return;
    hint.innerHTML = "";
    for (var i = 0; i < parts.length; i++) {
      if (i) {
        var sep = document.createElement("span");
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = "·";
        hint.appendChild(sep);
      }
      hint.appendChild(document.createTextNode(parts[i]));
    }
    if (autoHideMs !== 0) {
      hint.classList.remove("is-hidden");
      window.clearTimeout(hintTimer);
      if (autoHideMs > 0) {
        hintTimer = window.setTimeout(function () {
          hint.classList.add("is-hidden");
        }, autoHideMs);
      }
    }
  }

  function supportsPetrova() {
    return !!(activeSystem && activeSystem.id === "tauceti");
  }

  function updatePetrovaButton() {
    if (!petrovaBtn) return;
    petrovaBtn.hidden = !supportsPetrova();
    petrovaBtn.setAttribute("aria-pressed", petrovaOn ? "true" : "false");
    petrovaBtn.setAttribute("aria-label", petrovaOn ? "Desactivar línea Petrova" : "Activar línea Petrova");
    petrovaBtn.title = (petrovaOn ? "Desactivar" : "Activar") + " línea Petrova (L)";
  }

  function supportsGift() {
    return !!(activeSystem && activeSystem.id === "eridani" && activeSystem.gift && activeSystem.gift.src);
  }

  function updateGiftButton() {
    if (!giftBtn) return;
    giftBtn.hidden = !supportsGift();
  }

  var GIFT_PREV_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  var GIFT_NEXT_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';

  function updateGiftCarouselUI() {
    if (!giftSlides.length) return;
    if (giftCounter) giftCounter.textContent = (giftIndex + 1) + " / " + giftSlides.length;
    for (var i = 0; i < giftSlides.length; i++) {
      if (i === giftIndex) giftSlides[i].removeAttribute("aria-hidden");
      else giftSlides[i].setAttribute("aria-hidden", "true");
      if (giftDots[i]) {
        var active = i === giftIndex;
        giftDots[i].classList.toggle("is-active", active);
        if (active) giftDots[i].setAttribute("aria-current", "true");
        else giftDots[i].removeAttribute("aria-current");
      }
    }
  }

  function goToGiftSlide(index, instant) {
    var total = giftSlides.length;
    if (!total) return;
    index = ((index % total) + total) % total;
    giftIndex = index;
    updateGiftCarouselUI();
    if (!giftViewport) return;
    var width = giftViewport.clientWidth;
    if (!width) return;
    try {
      giftViewport.scrollTo({ left: index * width, behavior: instant ? "auto" : "smooth" });
    } catch (err) {
      giftViewport.scrollLeft = index * width;
    }
  }

  function stepGiftSlide(delta) {
    if (!giftSlides.length) return;
    goToGiftSlide(giftIndex + delta);
  }

  function syncGiftFromScroll() {
    if (!giftViewport || !giftSlides.length || giftDrag) return;
    var width = giftViewport.clientWidth;
    if (!width) return;
    var idx = clamp(Math.round(giftViewport.scrollLeft / width), 0, giftSlides.length - 1);
    if (idx !== giftIndex) {
      giftIndex = idx;
      updateGiftCarouselUI();
    }
  }

  function onGiftScroll() {
    if (giftDrag) return;
    window.clearTimeout(giftScrollTimer);
    giftScrollTimer = window.setTimeout(syncGiftFromScroll, 90);
  }

  function onGiftPointerDown(e) {
    if (e.pointerType === "touch" || e.button !== 0 || !giftViewport) return;
    window.clearTimeout(giftSnapTimer);
    giftViewport.classList.remove("is-snapping");
    giftDrag = { id: e.pointerId, x: e.clientX, left: giftViewport.scrollLeft, index: giftIndex };
    giftViewport.classList.add("is-dragging");
    try {
      giftViewport.setPointerCapture(e.pointerId);
    } catch (err) {
      /* noop */
    }
    try {
      giftViewport.focus({ preventScroll: true });
    } catch (err2) {
      /* noop */
    }
    e.preventDefault();
  }

  function onGiftPointerMove(e) {
    if (!giftDrag || !giftViewport || giftDrag.id !== e.pointerId) return;
    giftViewport.scrollLeft = giftDrag.left - (e.clientX - giftDrag.x);
    if (e.cancelable) e.preventDefault();
  }

  function onGiftPointerEnd(e) {
    if (!giftDrag || !giftViewport || giftDrag.id !== e.pointerId) return;
    var startIndex = giftDrag.index;
    var viewportEl = giftViewport;
    giftDrag = null;
    try {
      viewportEl.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* noop */
    }
    var width = viewportEl.clientWidth || 1;
    var raw = viewportEl.scrollLeft / width;
    var pages = raw - startIndex;
    var target = startIndex;
    if (Math.abs(pages) >= 0.2) {
      target = Math.round(raw);
      if (target === startIndex) target = startIndex + (pages > 0 ? 1 : -1);
    }
    viewportEl.classList.add("is-snapping");
    viewportEl.classList.remove("is-dragging");
    window.clearTimeout(giftSnapTimer);
    giftSnapTimer = window.setTimeout(function () {
      if (!giftDrag && viewportEl) viewportEl.classList.remove("is-snapping");
    }, 600);
    goToGiftSlide(target);
  }

  function onGiftWheel(e) {
    if (!giftSlides.length) return;
    var dx = e.deltaX;
    var dy = e.deltaY;
    var delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    if (e.deltaMode === 1) delta *= 16;
    else if (e.deltaMode === 2) delta *= 100;
    if (!delta) return;
    e.preventDefault();
    giftWheelAccum += delta;
    window.clearTimeout(giftWheelReset);
    giftWheelReset = window.setTimeout(function () { giftWheelAccum = 0; }, 140);
    var now = Date.now();
    if (Math.abs(giftWheelAccum) >= 40 && now >= giftWheelLock) {
      var direction = giftWheelAccum > 0 ? 1 : -1;
      giftWheelAccum = 0;
      giftWheelLock = now + 380;
      stepGiftSlide(direction);
    }
  }

  function alignGiftViewport() {
    if (!giftOpen || !giftViewport || !giftSlides.length) return;
    var width = giftViewport.clientWidth;
    if (!width) return;
    try {
      giftViewport.scrollTo({ left: giftIndex * width, behavior: "auto" });
    } catch (err) {
      giftViewport.scrollLeft = giftIndex * width;
    }
  }

  function onGiftResize() {
    if (!giftOpen) return;
    window.clearTimeout(giftResizeTimer);
    giftResizeTimer = window.setTimeout(alignGiftViewport, 130);
  }

  function resetGiftCarousel() {
    giftIndex = 0;
    giftDrag = null;
    giftWheelAccum = 0;
    if (giftViewport) {
      window.clearTimeout(giftSnapTimer);
      giftViewport.classList.remove("is-dragging", "is-snapping");
      giftViewport.scrollLeft = 0;
    }
    updateGiftCarouselUI();
  }

  function buildGiftGallery() {
    if (giftViewport || !giftBody) return;
    var sys = activeSystem;
    var list = sys && sys.gift && sys.gift.gallery ? sys.gift.gallery : null;
    if (!list || !list.length) return;

    giftSlides = [];
    giftDots = [];
    giftIndex = 0;

    var carousel = document.createElement("div");
    carousel.className = "hm-gift-carousel";
    carousel.setAttribute("role", "region");
    carousel.setAttribute("aria-roledescription", "carrusel");
    carousel.setAttribute("aria-label", "Galería de regalo");

    var viewport = document.createElement("div");
    viewport.className = "hm-gift-carousel__viewport";
    viewport.id = "hmGiftViewport";
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "group");
    viewport.setAttribute("aria-label", "Imágenes del regalo. Desliza, usa la rueda o las flechas para cambiar de imagen.");

    list.forEach(function (item, i) {
      var fig = document.createElement("figure");
      fig.className = "hm-gift-slide";
      fig.setAttribute("role", "group");
      fig.setAttribute("aria-roledescription", "diapositiva");
      fig.setAttribute("aria-label", "Imagen " + (i + 1) + " de " + list.length);
      var img = document.createElement("img");
      img.src = item.src;
      img.alt = item.alt || ("Ilustración del regalo " + (i + 1));
      img.loading = "eager";
      img.decoding = "async";
      img.draggable = false;
      fig.appendChild(img);
      viewport.appendChild(fig);
      giftSlides.push(fig);
    });

    var bar = document.createElement("div");
    bar.className = "hm-gift-carousel__bar";

    var prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "hm-gift-carousel__nav hm-gift-carousel__nav--prev";
    prevBtn.setAttribute("aria-label", "Imagen anterior");
    prevBtn.title = "Imagen anterior (←)";
    prevBtn.innerHTML = GIFT_PREV_ICON;
    prevBtn.addEventListener("click", function () { stepGiftSlide(-1); });

    var meta = document.createElement("div");
    meta.className = "hm-gift-carousel__meta";

    var counter = document.createElement("span");
    counter.className = "hm-gift-carousel__counter";
    counter.id = "hmGiftCounter";
    counter.setAttribute("aria-live", "polite");
    counter.setAttribute("aria-atomic", "true");
    meta.appendChild(counter);

    var dots = document.createElement("div");
    dots.className = "hm-gift-carousel__dots";
    dots.setAttribute("role", "group");
    dots.setAttribute("aria-label", "Elegir imagen");
    list.forEach(function (_, i) {
      var dot = document.createElement("button");
      dot.type = "button";
      dot.className = "hm-gift-carousel__dot";
      dot.setAttribute("aria-label", "Ver imagen " + (i + 1) + " de " + list.length);
      dot.addEventListener("click", function () { goToGiftSlide(i); });
      dots.appendChild(dot);
      giftDots.push(dot);
    });
    meta.appendChild(dots);

    var nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "hm-gift-carousel__nav hm-gift-carousel__nav--next";
    nextBtn.setAttribute("aria-label", "Imagen siguiente");
    nextBtn.title = "Imagen siguiente (→)";
    nextBtn.innerHTML = GIFT_NEXT_ICON;
    nextBtn.addEventListener("click", function () { stepGiftSlide(1); });

    bar.appendChild(prevBtn);
    bar.appendChild(meta);
    bar.appendChild(nextBtn);

    carousel.appendChild(viewport);
    carousel.appendChild(bar);
    giftBody.innerHTML = "";
    giftBody.appendChild(carousel);

    giftCarousel = carousel;
    giftViewport = viewport;
    giftCounter = counter;

    viewport.addEventListener("scroll", onGiftScroll, { passive: true });
    viewport.addEventListener("pointerdown", onGiftPointerDown);
    viewport.addEventListener("pointermove", onGiftPointerMove);
    viewport.addEventListener("pointerup", onGiftPointerEnd);
    viewport.addEventListener("pointercancel", onGiftPointerEnd);
    viewport.addEventListener("dragstart", function (e) { e.preventDefault(); });
    carousel.addEventListener("wheel", onGiftWheel, { passive: false });
    window.addEventListener("resize", onGiftResize);
    window.addEventListener("orientationchange", onGiftResize);

    updateGiftCarouselUI();
  }

  function getGiftFocusable() {
    if (!giftDialog) return [];
    var nodes = giftDialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].getClientRects().length) out.push(nodes[i]);
    }
    return out;
  }

  function openGiftModal() {
    if (!active || !supportsGift() || !giftModal || giftOpen) return;
    giftOpen = true;
    window.clearTimeout(giftHideTimer);
    giftPreviousFocus = document.activeElement;
    buildGiftGallery();
    giftModal.hidden = false;
    giftModal.setAttribute("aria-hidden", "false");
    void giftModal.offsetWidth;
    resetGiftCarousel();
    giftModal.classList.add("is-open");
    root.classList.add("is-gift-open");
    if (hmAudio && hmAudio.openGift) hmAudio.openGift(activeSystem.id);
    syncAudioUI();
    if (giftCloseBtn) {
      try {
        giftCloseBtn.focus({ preventScroll: true });
      } catch (err) {
        giftCloseBtn.focus();
      }
    }
  }

  function closeGiftModal(restoreFocus, skipAudio) {
    if (!giftOpen) return;
    giftOpen = false;
    window.clearTimeout(giftHideTimer);
    window.clearTimeout(giftScrollTimer);
    window.clearTimeout(giftResizeTimer);
    window.clearTimeout(giftSnapTimer);
    giftDrag = null;
    giftWheelAccum = 0;
    if (giftViewport) giftViewport.classList.remove("is-dragging", "is-snapping");
    if (giftModal) {
      giftModal.classList.remove("is-open");
      giftModal.setAttribute("aria-hidden", "true");
    }
    root.classList.remove("is-gift-open");
    if (!skipAudio && hmAudio && hmAudio.closeGift) hmAudio.closeGift();
    syncAudioUI();
    giftHideTimer = window.setTimeout(function () {
      if (!giftOpen && giftModal) giftModal.hidden = true;
    }, 300);
    if (restoreFocus) {
      var target = giftPreviousFocus;
      var visible = target && document.contains(target) && !target.hidden && target.offsetParent !== null;
      if (!visible) target = giftBtn;
      if (target && !target.hidden && typeof target.focus === "function") {
        try {
          target.focus({ preventScroll: true });
        } catch (err) {
          try {
            target.focus();
          } catch (err2) {
            /* noop */
          }
        }
      }
    }
    giftPreviousFocus = null;
  }

  function syncAudioUI() {
    if (!audioBtn) return;
    if (!hmAudio || typeof hmAudio.getState !== "function") {
      audioBtn.hidden = true;
      return;
    }
    var st = hmAudio.getState();
    var sysId = (st && st.activeSystem) || (activeSystem && activeSystem.id);
    var title = typeof hmAudio.getTrackTitle === "function" ? hmAudio.getTrackTitle(sysId) : "";
    var pending = !!(st && st.blocked);
    var on = !!(st && st.soundOn && !pending);
    var label = on ? "Silenciar música" : "Activar música";
    audioBtn.hidden = false;
    audioBtn.disabled = false;
    audioBtn.setAttribute("aria-pressed", on ? "true" : "false");
    audioBtn.setAttribute("aria-label", label + (title ? " · " + title : ""));
    audioBtn.title = label + " (M)" + (title ? " · " + title : "") + (pending ? " · toca para activar" : "");
    if (audioOnIcon) audioOnIcon.hidden = !on;
    if (audioOffIcon) audioOffIcon.hidden = on;
  }

  function setPetrova(on, silent) {
    var want = !!on;
    if (want && !supportsPetrova()) want = false;
    if (petrovaOn === want) {
      updatePetrovaButton();
      return;
    }
    petrovaOn = want;
    root.classList.toggle("is-petrova", petrovaOn);
    updatePetrovaButton();
    if (!silent && !panelOpen) {
      if (petrovaOn) {
        var p = data.petrova && data.petrova.hint ? data.petrova.hint : ["Línea Petrova activada", "Vista infrarroja de Astrophage", "Pulsa Petrova o L para salir"];
        setHintParts(p, 8000);
      } else if (activeSystem && activeSystem.hint) {
        setHintParts(activeSystem.hint, 4500);
      }
    }
  }

  function togglePetrova() {
    if (!active || !engine || switching || !supportsPetrova()) return;
    setPetrova(!petrovaOn);
  }

  function applySystemChrome() {
    if (!activeSystem) return;
    root.setAttribute("data-system", activeSystem.id);
    if (!supportsPetrova() && petrovaOn) setPetrova(false, true);
    if (brandMarkEl) brandMarkEl.textContent = activeSystem.brandMark || "TC";
    if (brandTextEl) {
      brandTextEl.innerHTML = "";
      brandTextEl.appendChild(document.createTextNode(activeSystem.brandLine1 || activeSystem.name || ""));
      brandTextEl.appendChild(document.createElement("br"));
      var sub = document.createElement("span");
      sub.textContent = activeSystem.brandLine2 || "";
      brandTextEl.appendChild(sub);
    }
    if (footerCreditEl) footerCreditEl.textContent = activeSystem.footer || "";
    if (stage && activeSystem.stageLabel) stage.setAttribute("aria-label", activeSystem.stageLabel);
    setHintParts(activeSystem.hint || [], 0);
    updatePetrovaButton();
    updateGiftButton();
    syncAudioUI();
    syncSystemTabs();
  }

  /* ------------------------------------------------------------------ */
  /* Construcción de etiquetas y selector                                */
  /* ------------------------------------------------------------------ */

  function buildLabels() {
    if (!labelsLayer) return;
    labelsLayer.innerHTML = "";
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var el = document.createElement("div");
      el.className = "hm-label";
      el.setAttribute("data-body", item.id);
      var dot = document.createElement("span");
      dot.className = "hm-label__dot";
      dot.style.background = item.dot || "#ffd58f";
      dot.style.boxShadow = "0 0 10px " + (item.dot || "#ffd58f");
      var text = document.createElement("span");
      text.className = "hm-label__text";
      text.textContent = item.name;
      el.appendChild(dot);
      el.appendChild(text);
      labelsLayer.appendChild(el);
      labelEls[item.id] = el;
    }
  }

  function buildChips() {
    if (!bodyList) return;
    bodyList.innerHTML = "";
    for (var i = 0; i < items.length; i++) {
      (function (item) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "hm-chip";
        btn.setAttribute("data-body", item.id);
        btn.setAttribute("aria-pressed", "false");
        btn.setAttribute("aria-label", item.name + ", " + (item.tag || "cuerpo") + ". Enfocar y abrir ficha");
        btn.style.setProperty("--dot", item.dot || "#ffd58f");
        var dot = document.createElement("span");
        dot.className = "hm-chip__dot";
        dot.setAttribute("aria-hidden", "true");
        var name = document.createElement("span");
        name.className = "hm-chip__name";
        name.textContent = item.name;
        var tag = document.createElement("span");
        tag.className = "hm-chip__tag";
        tag.textContent = item.tag || "";
        btn.appendChild(dot);
        btn.appendChild(name);
        btn.appendChild(tag);
        btn.addEventListener("click", function () {
          if (!active || !engine) return;
          if (selectedId === item.id) closePanel(true);
          else selectBody(item.id);
        });
        bodyList.appendChild(btn);
        chipEls[item.id] = btn;
      })(items[i]);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Ficha                                                               */
  /* ------------------------------------------------------------------ */

  function setSpoilerOpen(open) {
    if (!spoilerBtn || !spoilerBody) return;
    var sp = currentPanelObj && currentPanelObj.spoiler ? currentPanelObj.spoiler : null;
    spoilerBody.hidden = !open;
    spoilerBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (spoilerBtnLabel && sp) {
      spoilerBtnLabel.textContent = open ? (sp.hideLabel || "Ocultar spoilers") : (sp.button || "Mostrar spoilers");
    }
  }

  function setPanelVisible(open) {
    panelOpen = !!open;
    if (panel) {
      if (panelOpen) {
        if ("inert" in panel) panel.inert = false;
        panel.setAttribute("aria-hidden", "false");
        panel.classList.add("is-open");
      } else {
        panel.classList.remove("is-open");
        panel.setAttribute("aria-hidden", "true");
        if ("inert" in panel) panel.inert = true;
      }
    }
    if (window.HMRocky && window.HMRocky.setActive) {
      window.HMRocky.setActive(panelOpen && active);
    }
  }

  function setPanelData(obj, mode) {
    panelMode = mode;
    currentPanelObj = obj;
    if (panelKicker) panelKicker.textContent = obj.kicker || "";
    if (panelTitle) panelTitle.textContent = obj.title || obj.name || "";
    if (panelLead) panelLead.textContent = obj.lead || "";
    if (panelBody) {
      panelBody.innerHTML = "";
      (obj.body || []).forEach(function (paragraph) {
        var p = document.createElement("p");
        p.textContent = paragraph;
        panelBody.appendChild(p);
      });
    }
    if (panelFacts) {
      panelFacts.innerHTML = "";
      (obj.facts || []).forEach(function (fact) {
        var wrap = document.createElement("div");
        var dt = document.createElement("dt");
        var dd = document.createElement("dd");
        dt.textContent = fact.label;
        dd.textContent = fact.value;
        wrap.appendChild(dt);
        wrap.appendChild(dd);
        panelFacts.appendChild(wrap);
      });
    }
    if (spoilerWrap) {
      var sp = obj.spoiler || null;
      spoilerWrap.hidden = !sp;
      if (sp) {
        if (spoilerTitle) spoilerTitle.textContent = sp.title || "";
        if (spoilerText) {
          spoilerText.innerHTML = "";
          (sp.paragraphs || []).forEach(function (paragraph) {
            var p = document.createElement("p");
            p.textContent = paragraph;
            spoilerText.appendChild(p);
          });
        }
        var extras = sp.extra || [];
        if (spoilerExtraTitle) {
          spoilerExtraTitle.textContent = sp.extraTitle || "";
          spoilerExtraTitle.hidden = !extras.length;
        }
        if (spoilerExtra) {
          spoilerExtra.innerHTML = "";
          spoilerExtra.hidden = !extras.length;
          extras.forEach(function (entry) {
            var li = document.createElement("li");
            li.textContent = entry;
            spoilerExtra.appendChild(li);
          });
        }
      }
      setSpoilerOpen(false);
    }
    if (panelLinks) {
      panelLinks.innerHTML = "";
      var links = obj.links || [];
      panelLinks.hidden = !links.length;
      links.forEach(function (link) {
        var a = document.createElement("a");
        a.href = link.href;
        a.textContent = link.label;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        panelLinks.appendChild(a);
      });
    }
    if (panelInner) panelInner.scrollTop = 0;
    setPanelVisible(true);
  }

  function hidePanelDom() {
    panelMode = null;
    currentPanelObj = null;
    setPanelVisible(false);
  }

  function syncChrome() {
    var cardHidden = panelMode === "body" && !!focusId && !panelOpen;
    root.classList.toggle("is-focused", !!focusId);
    root.classList.toggle("has-panel", panelOpen);
    root.classList.toggle("is-card-hidden", cardHidden);
    body.classList.toggle("has-hm-panel", panelOpen && active);
    if (showCardBtn) {
      showCardBtn.hidden = !cardHidden;
      if (showCardLabel && cardHidden) {
        var focusedItem = itemLookup[focusId];
        showCardLabel.textContent = "Mostrar ficha de " + (focusedItem ? focusedItem.name : "el cuerpo");
      }
    }
    for (var i = 0; i < items.length; i++) {
      var id = items[i].id;
      var on = selectedId === id;
      if (chipEls[id]) chipEls[id].setAttribute("aria-pressed", on ? "true" : "false");
      if (labelEls[id]) labelEls[id].classList.toggle("is-active", on);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Cámara y selección                                                  */
  /* ------------------------------------------------------------------ */

  function focusDistance(id) {
    var r = engine.getRadius(id);
    var asp = window.innerWidth / Math.max(1, window.innerHeight);
    var compact = window.innerWidth <= 860 || asp < 0.9;
    var item = itemLookup[id];
    var look = item && item.look ? item.look : {};
    var zoom = look.focusZoom != null ? look.focusZoom : 1;
    if (isShipId(id)) {
      var shipDist = compact ? (look.focusDistMobile || 1.15) : (look.focusDistDesktop || 0.92);
      return shipDist * zoom;
    }
    if (isStarId(id)) return r * (compact ? 9.5 : 6.4) * zoom;
    if (id === "adrian") return r * (compact ? 11.8 : 6.1);
    var base = compact ? 13.0 : 7.6;
    var b = engine.getBody(id);
    if (b && b.ring) base *= 1.32;
    return r * base * zoom;
  }

  function minDist() {
    if (focusId) return engine.getRadius(focusId) * 3.0;
    return systemDist * 0.35;
  }

  function maxDist() {
    if (focusId) return engine.getRadius(focusId) * 24;
    return systemDist * 1.5;
  }

  function zoomBy(factor) {
    if (!engine || switching) return;
    goal.dist = clamp(goal.dist * factor, minDist(), maxDist());
    if (hint) hint.classList.add("is-hidden");
  }

  function isSidePanel() {
    return window.innerWidth > 860 || (window.innerHeight <= 520 && window.innerWidth > window.innerHeight);
  }

  function updateShiftGoal() {
    if (!panelOpen || panelMode === null) {
      goal.sx = 0;
      goal.sy = 0;
      return;
    }
    if (isSidePanel()) {
      goal.sx = -Math.min(215, Math.round(window.innerWidth * 0.28));
      goal.sy = 0;
    } else {
      goal.sx = 0;
      goal.sy = -Math.round(window.innerHeight * 0.3);
    }
  }

  function freePanel() {
    hidePanelDom();
    selectedId = null;
    focusId = null;
    goal.yaw = HOME_YAW;
    goal.pitch = HOME_PITCH;
    goal.dist = systemDist;
    goal.tx = 0;
    goal.ty = 0;
    goal.tz = 0;
    updateShiftGoal();
  }

  function closePanel(restoreFocus) {
    if (panelMode === null) return;
    freePanel();
    syncChrome();
    if (restoreFocus && active) focusStage();
  }

  function hideCard(restoreFocus) {
    if (panelMode !== "body" || !panelOpen) return false;
    setPanelVisible(false);
    updateShiftGoal();
    syncChrome();
    if (restoreFocus && active) focusStage();
    return true;
  }

  function showCard(restoreFocus) {
    if (panelMode !== "body" || panelOpen || !currentPanelObj) return false;
    setPanelVisible(true);
    updateShiftGoal();
    syncChrome();
    if (restoreFocus !== false) focusPanelClose();
    return true;
  }

  function handlePanelClose(restoreFocus) {
    if (panelMode === "body" && panelOpen) {
      hideCard(restoreFocus);
      return;
    }
    closePanel(restoreFocus);
  }

  function resetView() {
    if (!engine || switching) return;
    freePanel();
    syncChrome();
    if (active) focusStage();
  }

  function switchSystem(id) {
    if (!engine || switching) return;
    var nextSys = findSystem(id);
    if (!nextSys || (activeSystem && activeSystem.id === nextSys.id)) return;
    if (giftOpen) closeGiftModal(false, true);
    if (hmAudio && hmAudio.switchSystem) hmAudio.switchSystem(nextSys.id);
    if (petrovaOn) setPetrova(false, true);
    switching = true;
    root.classList.add("is-switching");
    window.clearTimeout(switchTimer);
    window.clearTimeout(switchDoneTimer);
    hidePanelDom();
    selectedId = null;
    focusId = null;
    syncChrome();

    var doSwap = function () {
      setSystemData(nextSys.id);
      engine.setSystem(activeSystem);
      buildLabels();
      buildChips();
      applySystemChrome();
      petrovaMix = 0;
      resizeForEnter();
      simTime = 20;
      motionTime = 12;
      cam.yaw = HOME_YAW - 0.42;
      cam.pitch = HOME_PITCH + 0.15;
      cam.dist = systemDist * 1.42;
      cam.tx = cam.ty = cam.tz = 0;
      cam.sx = cam.sy = 0;
      goal.yaw = HOME_YAW;
      goal.pitch = HOME_PITCH;
      goal.dist = systemDist;
      goal.tx = goal.ty = goal.tz = 0;
      goal.sx = goal.sy = 0;
      lastZoomText = "";
      if (zoomLabel) zoomLabel.textContent = "100%";
      updateShiftGoal();
      syncChrome();
      showHint();
      switchDoneTimer = window.setTimeout(function () {
        switching = false;
        root.classList.remove("is-switching");
        if (fadeEl) fadeEl.classList.remove("is-on");
        if (active) focusStage();
      }, 280);
    };

    if (fadeEl) {
      fadeEl.classList.add("is-on");
      switchTimer = window.setTimeout(doSwap, 230);
    } else {
      doSwap();
    }
  }

  function selectBody(id) {
    var item = itemLookup[id];
    if (!active || !engine || !item || switching) return;
    selectedId = id;
    focusId = id;
    var look = item.look || {};
    if (typeof look.focusYaw === "number") goal.yaw = look.focusYaw;
    if (typeof look.focusPitch === "number") goal.pitch = look.focusPitch;
    goal.dist = clamp(focusDistance(id), minDist(), maxDist());
    setPanelData(item, "body");
    updateShiftGoal();
    syncChrome();
    if (hint) hint.classList.add("is-hidden");
    focusPanelClose();
  }

  function openInfo() {
    if (!active || !engine || !data.about || switching) return;
    if (panelMode === "about") {
      closePanel(true);
      return;
    }
    selectedId = null;
    focusId = null;
    goal.yaw = HOME_YAW;
    goal.pitch = HOME_PITCH;
    goal.dist = systemDist;
    goal.tx = 0;
    goal.ty = 0;
    goal.tz = 0;
    setPanelData(data.about, "about");
    updateShiftGoal();
    syncChrome();
    if (hint) hint.classList.add("is-hidden");
    focusPanelClose();
  }

  function setPaused(value) {
    paused = !!value;
    root.classList.toggle("is-paused", paused);
    if (pauseBtn) {
      pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
      pauseBtn.setAttribute("aria-label", paused ? "Reanudar órbitas" : "Pausar órbitas");
      pauseBtn.title = paused ? "Reanudar órbitas (Espacio)" : "Pausar órbitas (Espacio)";
    }
    if (pauseIcon) pauseIcon.hidden = paused;
    if (playIcon) playIcon.hidden = !paused;
  }

  function togglePause() {
    if (!active || !engine || switching) return;
    setPaused(!paused);
  }

  function requestExit() {
    if (window.HMExplorer && typeof window.HMExplorer.onExit === "function") window.HMExplorer.onExit();
  }

  /* ------------------------------------------------------------------ */
  /* Bucle de render                                                     */
  /* ------------------------------------------------------------------ */

  function showHint() {
    if (!hint) return;
    hint.classList.remove("is-hidden");
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(function () {
      hint.classList.add("is-hidden");
    }, 9000);
  }

  function updateZoomLabel() {
    if (!zoomLabel) return;
    if (Math.abs(cam.dist - goal.dist) > Math.max(0.001, goal.dist * 0.03)) return;
    var base = focusId && engine ? focusDistance(focusId) : systemDist;
    var pct = Math.round((base / Math.max(0.001, cam.dist)) * 100);
    var text = clamp(pct, 10, 999) + "%";
    if (text !== lastZoomText) {
      lastZoomText = text;
      zoomLabel.textContent = text;
    }
  }

  function updateLabels() {
    if (!engine || !labelsLayer) return;
    var w = window.innerWidth;
    var h = window.innerHeight;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var el = labelEls[item.id];
      if (!el) continue;
      var p = engine.project(item.id);
      if (!p.visible || p.x < -60 || p.x > w + 60 || p.y < -30 || p.y > h + 30) {
        el.style.opacity = "0";
        continue;
      }
      if (isShipId(item.id) && p.radius < 10 && focusId !== item.id) {
        el.style.opacity = "0";
        continue;
      }
      var off = Math.min(34, Math.max(10, p.radius * 0.72)) + 11;
      var flip = p.x + off + 132 > w;
      var lx = p.x + (flip ? -off : off);
      var ly = p.y - Math.min(12, p.radius * 0.22);
      el.style.opacity = "1";
      el.style.transform = "translate3d(" + lx.toFixed(1) + "px," + ly.toFixed(1) + "px,0)" + (flip ? " translate(-100%,-50%)" : " translate(0,-50%)");
    }
  }

  function updateCamera(dt) {
    if (focusId) {
      var p = engine.getWorldPosition(focusId, simTime, motionTime);
      goal.tx = p[0];
      goal.ty = p[1];
      goal.tz = p[2];
    } else {
      goal.tx = 0;
      goal.ty = 0;
      goal.tz = 0;
    }
    var kRot = 1 - Math.exp(-10 * dt);
    var kZoom = 1 - Math.exp(-5 * dt);
    var kTarget = 1 - Math.exp(-6 * dt);
    cam.yaw += (goal.yaw - cam.yaw) * kRot;
    cam.pitch += (goal.pitch - cam.pitch) * kRot;
    cam.dist += (goal.dist - cam.dist) * kZoom;
    cam.tx += (goal.tx - cam.tx) * kTarget;
    cam.ty += (goal.ty - cam.ty) * kTarget;
    cam.tz += (goal.tz - cam.tz) * kTarget;
    cam.sx += (goal.sx - cam.sx) * kTarget;
    cam.sy += (goal.sy - cam.sy) * kTarget;
  }

  function frame(now) {
    if (!running) return;
    rafId = window.requestAnimationFrame(frame);
    var dt = (now - lastNow) / 1000;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.1) dt = 0.1;
    lastNow = now;
    if (!paused) {
      var orbitRate = focusId && !isStarId(focusId) ? 0.08 : 1;
      simTime += dt * orbitRate;
      motionTime += dt;
    }
    var petTarget = petrovaOn ? 1 : 0;
    petrovaMix += (petTarget - petrovaMix) * (1 - Math.exp(-3.4 * dt));
    if (Math.abs(petTarget - petrovaMix) < 0.002) petrovaMix = petTarget;
    updateCamera(dt);
    engine.render({
      time: motionTime,
      simTime: simTime,
      yaw: cam.yaw,
      pitch: cam.pitch,
      dist: cam.dist,
      tx: cam.tx,
      ty: cam.ty,
      tz: cam.tz,
      shiftX: cam.sx,
      shiftY: cam.sy,
      selectedId: selectedId,
      petrova: petrovaMix
    });
    updateLabels();
    updateZoomLabel();
  }

  function startLoop() {
    if (running || !engine) return;
    running = true;
    lastNow = window.performance && performance.now ? performance.now() : Date.now();
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  /* ------------------------------------------------------------------ */
  /* Entrada, salida y tamaño                                            */
  /* ------------------------------------------------------------------ */

  function showUnsupported(message) {
    root.classList.add("is-unsupported");
    if (fallback) {
      var msg = fallback.querySelector("[data-fallback-msg]");
      if (msg && message) msg.textContent = message;
      fallback.hidden = false;
    }
  }

  function resizeForEnter() {
    engine.resize(window.innerWidth, window.innerHeight, getDpr());
    systemDist = engine.systemDistance();
  }

  function handleResize() {
    if (!engine) return;
    engine.resize(window.innerWidth, window.innerHeight, getDpr());
    systemDist = engine.systemDistance();
    updateShiftGoal();
    if (!active) {
      cam.dist = systemDist;
      goal.dist = systemDist;
      return;
    }
    if (!focusId) {
      goal.dist = systemDist;
      cam.dist = systemDist;
    } else {
      var r = engine.getRadius(focusId);
      goal.dist = clamp(goal.dist, r * 3.0, r * 24);
      cam.dist = clamp(cam.dist, r * 3.0, r * 24);
    }
  }

  function enter() {
    if (active) return;
    active = true;
    if (giftOpen) closeGiftModal(false, true);
    if (petrovaOn) setPetrova(false, true);
    petrovaMix = 0;
    window.clearTimeout(exitTimer);
    window.clearTimeout(switchTimer);
    window.clearTimeout(switchDoneTimer);
    switching = false;
    root.classList.remove("is-switching");
    if (fadeEl) fadeEl.classList.remove("is-on");
    root.hidden = false;
    body.classList.add("is-hm-exploring");
    if (hmAudio && hmAudio.enter) hmAudio.enter(activeSystem ? activeSystem.id : "tauceti");
    hidePanelDom();
    selectedId = null;
    focusId = null;
    syncChrome();
    setPaused(false);
    if (!engine) {
      showUnsupported("Este explorador necesita WebGL para mostrar la escena 3D. Activa la aceleración gráfica o prueba otro navegador.");
      if (hint) hint.classList.add("is-hidden");
      return;
    }
    root.classList.remove("is-unsupported");
    if (fallback) fallback.hidden = true;
    simTime = 20;
    motionTime = 12;
    resizeForEnter();
    cam.yaw = HOME_YAW - 0.42;
    cam.pitch = HOME_PITCH + 0.15;
    cam.dist = systemDist * 1.42;
    cam.tx = cam.ty = cam.tz = 0;
    cam.sx = cam.sy = 0;
    goal.yaw = HOME_YAW;
    goal.pitch = HOME_PITCH;
    goal.dist = systemDist;
    goal.tx = goal.ty = goal.tz = 0;
    goal.sx = goal.sy = 0;
    lastZoomText = "";
    if (zoomLabel) zoomLabel.textContent = "100%";
    showHint();
    startLoop();
    window.setTimeout(function () {
      if (active) focusStage();
    }, 420);
  }

  function exit() {
    if (!active) return;
    if (giftOpen) closeGiftModal(false, true);
    if (hmAudio && hmAudio.exit) hmAudio.exit();
    if (petrovaOn) setPetrova(false, true);
    petrovaMix = 0;
    active = false;
    window.clearTimeout(switchTimer);
    window.clearTimeout(switchDoneTimer);
    switching = false;
    root.classList.remove("is-switching");
    if (fadeEl) fadeEl.classList.remove("is-on");
    stopLoop();
    pointers = {};
    pointerCount = 0;
    drag = null;
    prevPinch = 0;
    stage.classList.remove("is-dragging", "is-hover");
    if (hint) hint.classList.add("is-hidden");
    window.clearTimeout(hintTimer);
    hidePanelDom();
    selectedId = null;
    focusId = null;
    syncChrome();
    body.classList.remove("is-hm-exploring");
    body.classList.remove("has-hm-panel");
    window.clearTimeout(exitTimer);
    exitTimer = window.setTimeout(function () {
      if (!active) root.hidden = true;
    }, 900);
  }

  /* ------------------------------------------------------------------ */
  /* Puntero, rueda, teclado                                             */
  /* ------------------------------------------------------------------ */

  function pointerKeys() {
    var ids = [];
    for (var k in pointers) {
      if (Object.prototype.hasOwnProperty.call(pointers, k)) ids.push(k);
    }
    return ids;
  }

  function currentPinch() {
    var ids = pointerKeys();
    if (ids.length < 2) return 0;
    var a = pointers[ids[0]];
    var b = pointers[ids[1]];
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function pickBody(x, y) {
    if (!engine) return null;
    var best = null;
    var bestScore = 1e9;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var p = engine.project(item.id);
      if (!p.visible) continue;
      var dx = x - p.x;
      var dy = y - p.y;
      var itemIsStar = !!item.isStar;
      var hitR = Math.max(p.radius + 12, itemIsStar ? 22 : 28);
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d <= hitR) {
        var score = d / hitR + (itemIsStar ? 0.3 : 0);
        if (score < bestScore) {
          bestScore = score;
          best = item.id;
        }
      }
    }
    return best;
  }

  function handleClick(x, y) {
    if (switching) return;
    var id = pickBody(x, y);
    if (id) {
      selectBody(id);
    } else if (panelMode !== null || focusId) {
      resetView();
    }
  }

  function onPointerDown(e) {
    if (!active || !engine || switching) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try {
      stage.setPointerCapture(e.pointerId);
    } catch (err) {
      /* algunos navegadores no permiten capturar: seguimos sin captura */
    }
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    pointerCount = pointerKeys().length;
    if (pointerCount === 1) {
      drag = {
        id: e.pointerId,
        moved: 0,
        start: window.performance && performance.now ? performance.now() : Date.now()
      };
      stage.classList.remove("is-hover");
      stage.classList.add("is-dragging");
      if (hint) hint.classList.add("is-hidden");
    } else {
      drag = null;
      prevPinch = currentPinch();
    }
  }

  function onPointerMove(e) {
    if (!active || !engine) return;
    var p = pointers[e.pointerId];
    if (!p) return;
    var dx = e.clientX - p.x;
    var dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointerCount >= 2) {
      var d = currentPinch();
      if (prevPinch > 0 && d > 0) {
        goal.dist = clamp(goal.dist * (prevPinch / d), minDist(), maxDist());
      }
      prevPinch = d;
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (dx || dy) {
      goal.yaw -= dx * 0.006;
      goal.pitch = clamp(goal.pitch + dy * 0.0045, -0.12, 1.25);
    }
  }

  function onPointerEnd(e, allowClick) {
    if (!pointers[e.pointerId]) return;
    var wasDrag = drag && drag.id === e.pointerId;
    var info = drag;
    delete pointers[e.pointerId];
    pointerCount = pointerKeys().length;
    stage.classList.remove("is-dragging");
    if (pointerCount === 0) {
      drag = null;
      prevPinch = 0;
      if (allowClick && wasDrag && info && active && engine) {
        var now = window.performance && performance.now ? performance.now() : Date.now();
        if (info.moved < 7 && now - info.start < 650) {
          handleClick(e.clientX, e.clientY);
        }
      }
    } else {
      drag = null;
      prevPinch = pointerCount === 2 ? currentPinch() : 0;
    }
  }

  function onHoverMove(e) {
    if (!active || !engine || switching || e.pointerType !== "mouse" || pointers[e.pointerId]) return;
    stage.classList.toggle("is-hover", !!pickBody(e.clientX, e.clientY));
  }

  function onWheel(e) {
    if (!active || !engine || switching) return;
    e.preventDefault();
    var dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    goal.dist = clamp(goal.dist * Math.exp(dy * 0.0011), minDist(), maxDist());
    if (hint) hint.classList.add("is-hidden");
  }

  function onKeyDown(e) {
    var key = e.key;
    if (giftOpen) {
      if (key === "Escape" || key === "Esc") {
        e.preventDefault();
        closeGiftModal(true);
        return;
      }
      if (key === "ArrowLeft" || key === "ArrowRight") {
        e.preventDefault();
        if (giftSlides.length) stepGiftSlide(key === "ArrowRight" ? 1 : -1);
        return;
      }
      if (key === "Home" || key === "End") {
        e.preventDefault();
        if (giftSlides.length) goToGiftSlide(key === "End" ? giftSlides.length - 1 : 0);
        return;
      }
      if (key === "Tab") {
        var focusables = getGiftFocusable();
        if (!focusables.length) {
          e.preventDefault();
          return;
        }
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        var current = document.activeElement;
        var inside = !!(giftDialog && current && giftDialog.contains(current));
        if (e.shiftKey) {
          if (!inside || current === first) {
            e.preventDefault();
            last.focus();
          }
        } else if (!inside || current === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (key === "m" || key === "M") {
        e.preventDefault();
        if (hmAudio) hmAudio.toggleMute();
        return;
      }
      return;
    }
    if (!active || switching) return;
    if (key === "Escape" || key === "Esc") {
      e.preventDefault();
      if (panelOpen) {
        if (panelMode === "body") hideCard(true);
        else closePanel(true);
      } else if (panelMode === "body" && focusId) {
        resetView();
      } else if (petrovaOn) {
        setPetrova(false);
      } else {
        requestExit();
      }
      return;
    }
    if (e.defaultPrevented) return;
    var target = e.target;
    var inPanel = panel && target && panel.contains(target);
    var onButton = target && target.closest && target.closest("button");
    if (key === " " || e.code === "Space") {
      if (!onButton && !inPanel) {
        e.preventDefault();
        togglePause();
      }
      return;
    }
    if (inPanel || !engine) return;
    if (key === "ArrowLeft") {
      goal.yaw += 0.12;
      e.preventDefault();
    } else if (key === "ArrowRight") {
      goal.yaw -= 0.12;
      e.preventDefault();
    } else if (key === "ArrowUp") {
      goal.pitch = clamp(goal.pitch + 0.07, -0.12, 1.25);
      e.preventDefault();
    } else if (key === "ArrowDown") {
      goal.pitch = clamp(goal.pitch - 0.07, -0.12, 1.25);
      e.preventDefault();
    } else if (key === "+" || key === "=") {
      zoomBy(0.82);
      e.preventDefault();
    } else if (key === "-" || key === "_") {
      zoomBy(1.22);
      e.preventDefault();
    } else if (key === "0" || key === "r" || key === "R") {
      resetView();
      e.preventDefault();
    } else if (key === "i" || key === "I") {
      openInfo();
      e.preventDefault();
    } else if (key === "l" || key === "L") {
      togglePetrova();
      e.preventDefault();
    } else if (key === "m" || key === "M") {
      if (hmAudio) hmAudio.toggleMute();
      e.preventDefault();
    } else if (key === "p" || key === "P") {
      togglePause();
      e.preventDefault();
    }
  }

  function onContextLost(e) {
    e.preventDefault();
    if (engine) engine.setLost(true);
    stopLoop();
    showUnsupported("Se perdió el contexto WebGL. Vuelve a entrar o recarga la página para reconstruir la escena 3D.");
  }

  /* ------------------------------------------------------------------ */
  /* Arranque                                                            */
  /* ------------------------------------------------------------------ */

  if (hmAudio) hmAudio.onStateChange = syncAudioUI;
  buildSystemTabs();
  applySystemChrome();
  syncAudioUI();
  buildLabels();
  buildChips();
  if (panel && "inert" in panel) panel.inert = true;
  if (hint) hint.classList.add("is-hidden");

  if (engine) {
    engine.setSystem(activeSystem);
    handleResize();
    cam.dist = goal.dist = systemDist;
  } else {
    var controls = [zoomInBtn, zoomOutBtn, resetBtn, pauseBtn, infoBtn];
    for (var ci = 0; ci < controls.length; ci++) {
      if (controls[ci]) controls[ci].disabled = true;
    }
    root.classList.add("is-unsupported");
  }

  stage.addEventListener("pointerdown", onPointerDown);
  stage.addEventListener("pointermove", onPointerMove);
  stage.addEventListener("pointerup", function (e) { onPointerEnd(e, true); });
  stage.addEventListener("pointercancel", function (e) { onPointerEnd(e, false); });
  stage.addEventListener("pointermove", onHoverMove, { passive: true });
  stage.addEventListener("wheel", onWheel, { passive: false });
  stage.addEventListener("dragstart", function (e) { e.preventDefault(); });
  stage.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  if (zoomInBtn) zoomInBtn.addEventListener("click", function () { zoomBy(0.78); });
  if (zoomOutBtn) zoomOutBtn.addEventListener("click", function () { zoomBy(1.28); });
  if (resetBtn) resetBtn.addEventListener("click", function () { resetView(); });
  if (pauseBtn) pauseBtn.addEventListener("click", function () { togglePause(); });
  if (infoBtn) infoBtn.addEventListener("click", function () { openInfo(); });
  if (petrovaBtn) petrovaBtn.addEventListener("click", function () { togglePetrova(); });
  if (audioBtn) {
    audioBtn.addEventListener("click", function () {
      if (hmAudio) hmAudio.toggleMute();
    });
  }
  if (giftBtn) giftBtn.addEventListener("click", function () { openGiftModal(); });
  if (giftCloseBtn) giftCloseBtn.addEventListener("click", function () { closeGiftModal(true); });
  if (giftModal) {
    giftModal.addEventListener("click", function (e) {
      if (e.target === giftModal || e.target === giftBackdrop) closeGiftModal(true);
    });
  }
  if (backBtn) backBtn.addEventListener("click", function () { requestExit(); });
  if (panelCloseBtn) panelCloseBtn.addEventListener("click", function () { handlePanelClose(true); });
  if (showCardBtn) showCardBtn.addEventListener("click", function () { showCard(true); });
  if (spoilerBtn) {
    spoilerBtn.addEventListener("click", function () {
      if (!currentPanelObj || !currentPanelObj.spoiler) return;
      setSpoilerOpen(spoilerBtn.getAttribute("aria-expanded") !== "true");
    });
  }

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(handleResize, 90);
  });
  window.addEventListener("orientationchange", function () {
    window.setTimeout(handleResize, 180);
  });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stopLoop();
    else if (active) startLoop();
  });
  canvas.addEventListener("webglcontextlost", onContextLost);

  window.HMExplorer = {
    available: true,
    supported: !!engine,
    onExit: null,
    enter: enter,
    exit: exit,
    focusStage: focusStage,
    select: function (id) {
      if (active && engine && !switching) selectBody(id);
    },
    switchSystem: function (id) {
      switchSystem(id);
    },
    hideCard: function () {
      if (active) return hideCard(true);
      return false;
    },
    showCard: function () {
      if (active) return showCard(true);
      return false;
    },
    info: openInfo,
    petrova: function (on) {
      if (!active || !engine) return petrovaOn;
      if (typeof on === "boolean") setPetrova(on, true);
      else togglePetrova();
      return petrovaOn;
    },
    reset: resetView,
    project: function (id) {
      return engine ? engine.project(id) : null;
    },
    getState: function () {
      var base = focusId && engine ? focusDistance(focusId) : systemDist;
      return {
        active: active,
        running: running,
        paused: paused,
        panelMode: panelMode,
        panelOpen: panelOpen,
        selectedId: selectedId,
        focusId: focusId,
        systemId: activeSystem ? activeSystem.id : null,
        switching: switching,
        petrovaOn: petrovaOn,
        petrovaMix: petrovaMix,
        giftOpen: giftOpen,
        audio: hmAudio && hmAudio.getState ? hmAudio.getState() : null,
        zoom: Math.round((base / Math.max(0.001, cam.dist)) * 100),
        yaw: cam.yaw,
        pitch: cam.pitch,
        dist: cam.dist,
        systemDist: systemDist
      };
    }
  };
})();
