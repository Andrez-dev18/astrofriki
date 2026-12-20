(function () {
  "use strict";

  var body = document.body;
  var intro = document.getElementById("intro");
  var enterBtn = document.getElementById("enterBtn");
  var explorer = document.getElementById("explorer");
  if (!intro || !enterBtn || !explorer) return;

  var projects = window.PROJECTS || null;
  var projectList = projects && projects.list ? projects.list : [];
  var tabsWrap = document.getElementById("projectTabs");
  var introPanel = document.getElementById("introPanel");
  var introKicker = document.getElementById("introKicker");
  var introTitle = document.getElementById("introTitle");
  var introSubtitle = document.getElementById("introSubtitle");
  var introLead = document.getElementById("introLead");
  var introMeta = document.getElementById("introMeta");
  var introNote = document.getElementById("introNote");
  var introCredit = document.getElementById("introCredit");
  var enterBtnLabel = document.getElementById("enterBtnLabel");
  var m30BackBtn = document.getElementById("m30BackTop");
  var metaDescription = document.getElementById("metaDescription");
  var themeColor = document.getElementById("themeColor");
  var hmExplorer = document.getElementById("hmExplorer");
  var hmModule = window.HMExplorer || null;

  var entered = false;
  var activeId = "m30";
  var routeEnter = null;
  var STORAGE_KEY = "m30.projects.active";

  var search = "";
  try {
    search = window.location.search || "";
  } catch (err) {
    search = "";
  }
  var hash = "";
  try {
    hash = (window.location.hash || "").replace(/^#/, "");
  } catch (errHash) {
    hash = "";
  }
  var forceFlat = /[?&]flat=1/.test(search);

  function decodeParam(value) {
    try {
      return decodeURIComponent(value.replace(/\+/g, " "));
    } catch (errDecode) {
      return value;
    }
  }

  function getProject(id) {
    for (var i = 0; i < projectList.length; i++) {
      if (projectList[i].id === id) return projectList[i];
    }
    return null;
  }

  function hasProject(id) {
    return !!getProject(id);
  }

  var urlProject = null;
  var matchProject = search.match(/[?&]proyecto=([^&#]+)/);
  if (matchProject) {
    var decoded = decodeParam(matchProject[1]);
    if (hasProject(decoded)) urlProject = decoded;
  }

  var storedProject = null;
  try {
    storedProject = window.localStorage.getItem(STORAGE_KEY);
  } catch (errStore) {
    storedProject = null;
  }

  var pendingHotspot = null;
  if (hash && hash !== "explorar" && window.M30_DATA && window.M30_DATA.hotspots) {
    for (var h = 0; h < window.M30_DATA.hotspots.length; h++) {
      if (window.M30_DATA.hotspots[h].id === hash) {
        pendingHotspot = hash;
        break;
      }
    }
  }
  var autoEnter = /[?&]explorar/.test(search) || hash === "explorar" || !!pendingHotspot;

  if (urlProject) {
    activeId = urlProject;
  } else if (autoEnter) {
    activeId = "m30";
  } else if (hasProject(storedProject)) {
    activeId = storedProject;
  } else if (projects && hasProject(projects.defaultId)) {
    activeId = projects.defaultId;
  }

  if (activeId !== "m30") {
    pendingHotspot = null;
  }
  if (activeId !== "m30" && activeId !== "hailmary") {
    autoEnter = false;
  }

  /* ------------------------------------------------------------------ */
  /* Portada multiproyecto                                               */
  /* ------------------------------------------------------------------ */

  function syncUrl(id) {
    try {
      if (!window.history || !window.history.replaceState) return;
      var clean = search.replace(/^\?/, "").split("&").filter(function (part) {
        if (!part) return false;
        var key = part.split("=")[0];
        return key !== "proyecto" && key !== "explorar";
      });
      if (id !== "m30") clean.push("proyecto=" + encodeURIComponent(id));
      if (entered) clean.push("explorar=1");
      var q = clean.length ? "?" + clean.join("&") : "";
      var currentHash = window.location.hash || "";
      var keepHash = id === "m30" && currentHash !== "#explorar" ? currentHash : "";
      window.history.replaceState(null, "", window.location.pathname + q + keepHash);
    } catch (errUrl) {
      /* file:// o navegadores restrictivos: seguimos sin tocar la URL */
    }
  }

  function updateTabs() {
    if (!tabsWrap) return;
    var tabs = tabsWrap.querySelectorAll(".project-tab");
    for (var i = 0; i < tabs.length; i++) {
      var tab = tabs[i];
      var selected = tab.getAttribute("data-project") === activeId;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.setAttribute("tabindex", selected ? "0" : "-1");
      tab.classList.toggle("is-active", selected);
    }
    if (introPanel) introPanel.setAttribute("aria-labelledby", "project-tab-" + activeId);
  }

  function renderTabs() {
    if (!tabsWrap || !projectList.length) return;
    tabsWrap.innerHTML = "";
    projectList.forEach(function (project) {
      var tab = document.createElement("button");
      tab.type = "button";
      tab.className = "project-tab";
      tab.id = "project-tab-" + project.id;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", "introPanel");
      tab.setAttribute("aria-selected", "false");
      tab.setAttribute("tabindex", "-1");
      tab.setAttribute("data-project", project.id);
      tab.setAttribute("aria-label", project.tabAria || project.tabName);

      var art = document.createElement("span");
      art.className = "project-tab__art project-tab__art--" + project.id;
      art.setAttribute("aria-hidden", "true");

      var text = document.createElement("span");
      text.className = "project-tab__text";

      var name = document.createElement("span");
      name.className = "project-tab__name";
      name.textContent = project.tabName;

      var tag = document.createElement("span");
      tag.className = "project-tab__tag";
      tag.textContent = project.tabTag;

      text.appendChild(name);
      text.appendChild(tag);
      tab.appendChild(art);
      tab.appendChild(text);

      tab.addEventListener("click", function () {
        if (activeId !== project.id) selectProject(project.id, true);
      });
      tab.addEventListener("keydown", onTabKeydown);
      tabsWrap.appendChild(tab);
    });
  }

  function selectProject(id, userAction) {
    if (!hasProject(id)) return;
    activeId = id;
    applyProject(id, userAction);
  }

  function onTabKeydown(event) {
    var key = event.key;
    if (key !== "ArrowRight" && key !== "ArrowDown" && key !== "ArrowLeft" && key !== "ArrowUp" && key !== "Home" && key !== "End") return;
    var tabs = Array.prototype.slice.call(tabsWrap.querySelectorAll(".project-tab"));
    var current = tabs.indexOf(event.currentTarget);
    if (current < 0) return;
    var next = current;
    if (key === "ArrowRight" || key === "ArrowDown") next = (current + 1) % tabs.length;
    if (key === "ArrowLeft" || key === "ArrowUp") next = (current - 1 + tabs.length) % tabs.length;
    if (key === "Home") next = 0;
    if (key === "End") next = tabs.length - 1;
    event.preventDefault();
    var target = tabs[next];
    var nextId = target.getAttribute("data-project");
    if (nextId !== activeId) selectProject(nextId, true);
    try {
      target.focus({ preventScroll: true });
    } catch (errFocus) {
      target.focus();
    }
  }

  function applyProject(id, userAction) {
    var project = getProject(id);
    if (!project) return;

    body.setAttribute("data-project", id);
    intro.setAttribute("data-project", id);
    document.title = project.documentTitle || document.title;
    if (metaDescription) metaDescription.setAttribute("content", project.metaDescription || "");
    if (themeColor) themeColor.setAttribute("content", project.themeColor || "#04050c");

    if (introKicker) introKicker.textContent = project.kicker || "";
    if (introTitle) introTitle.textContent = project.title || "";
    if (introSubtitle) introSubtitle.textContent = project.subtitle || "";
    if (introLead) introLead.textContent = project.lead || "";
    if (enterBtnLabel) enterBtnLabel.textContent = project.cta || "Entrar";
    if (introCredit) introCredit.textContent = project.credit || "";
    if (introNote) {
      introNote.textContent = project.note || "";
      introNote.hidden = !project.note;
    }

    if (introMeta) {
      introMeta.innerHTML = "";
      (project.meta || []).forEach(function (item) {
        var wrap = document.createElement("div");
        var dt = document.createElement("dt");
        var dd = document.createElement("dd");
        dt.textContent = item.label;
        dd.textContent = item.value;
        wrap.appendChild(dt);
        wrap.appendChild(dd);
        introMeta.appendChild(wrap);
      });
    }

    enterBtn.disabled = false;
    updateTabs();

    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch (errPersist) {
      /* almacenamiento no disponible */
    }

    if (userAction) {
      syncUrl(id);
      if (introPanel && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
        introPanel.classList.remove("is-swapping");
        void introPanel.offsetWidth;
        introPanel.classList.add("is-swapping");
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Explorador 3D de Project Hail Mary                                  */
  /* ------------------------------------------------------------------ */

  var EXIT_SWAP_MS = 1250;

  function enterHailmary() {
    if (entered || activeId !== "hailmary" || !hmExplorer || !hmModule) return;
    entered = true;
    enterBtn.disabled = true;
    body.classList.add("is-exploring");
    hmExplorer.hidden = false;
    hmModule.enter();
    syncUrl(activeId);
    window.clearTimeout(introTimer);
    introTimer = window.setTimeout(finishIntro, EXIT_SWAP_MS);
  }

  function exitHailmary() {
    if (!entered || activeId !== "hailmary") return;
    entered = false;
    window.clearTimeout(introTimer);
    if (hmModule) hmModule.exit();
    body.classList.remove("is-exploring");
    intro.hidden = false;
    void intro.offsetWidth;
    enterBtn.disabled = false;
    syncUrl(activeId);
    var target = document.getElementById("project-tab-" + activeId) || enterBtn;
    try {
      target.focus({ preventScroll: true });
    } catch (errExitFocus) {
      target.focus();
    }
  }

  if (hmModule) hmModule.onExit = exitHailmary;

  function onEnterClick() {
    if (activeId === "hailmary") {
      enterHailmary();
      return;
    }
    if (routeEnter) routeEnter();
  }

  enterBtn.addEventListener("click", onEnterClick);

  renderTabs();
  applyProject(activeId, false);
  if (activeId !== "m30" || urlProject) syncUrl(activeId);
  updateTabs();

  /* ------------------------------------------------------------------ */
  /* Arranque del proyecto activo                                        */
  /* ------------------------------------------------------------------ */

  function focusStage() {
    var stage = document.getElementById("stage");
    if (!stage) return;
    try {
      stage.focus({ preventScroll: true });
    } catch (err) {
      /* noop */
    }
  }

  var introTimer = 0;
  function finishIntro() {
    intro.hidden = true;
    body.classList.add("is-in");
    if (activeId === "hailmary" && hmModule && hmModule.focusStage) hmModule.focusStage();
    else focusStage();
  }

  var explorer3d = !forceFlat && window.M30Explorer3D && window.M30Explorer3D.available ? window.M30Explorer3D : null;

  /* ------------------------------------------------------------------ */
  /* Ruta 3D (WebGL puro)                                                */
  /* ------------------------------------------------------------------ */

  if (explorer3d) {
    body.classList.add("mode-3d");

    var enter3d = function () {
      if (entered || activeId !== "m30") return;
      entered = true;
      enterBtn.disabled = true;
      body.classList.add("is-exploring");
      explorer.hidden = false;
      explorer3d.enter();
      if (pendingHotspot) {
        explorer3d.openHotspot(pendingHotspot);
        pendingHotspot = null;
      }
      window.clearTimeout(introTimer);
      introTimer = window.setTimeout(finishIntro, 1700);
    };

    var exit3d = function () {
      if (!entered || activeId !== "m30") return;
      entered = false;
      window.clearTimeout(introTimer);
      if (explorer3d && explorer3d.exit) explorer3d.exit();
      intro.hidden = false;
      void intro.offsetWidth;
      body.classList.remove("is-exploring", "is-observing", "has-panel");
      enterBtn.disabled = false;
      syncUrl(activeId);
      var target = document.getElementById("project-tab-" + activeId) || enterBtn;
      try {
        target.focus({ preventScroll: true });
      } catch (errExitFocus) {
        target.focus();
      }
    };

    if (m30BackBtn) m30BackBtn.addEventListener("click", exit3d);
    explorer3d.onExit = exit3d;
    routeEnter = enter3d;
    if (autoEnter && activeId === "m30") enter3d();
    if (autoEnter && activeId === "hailmary") enterHailmary();
    return;
  }

  /* ------------------------------------------------------------------ */
  /* Ruta de respaldo sin WebGL (explorador plano + intro Canvas 2D)     */
  /* ------------------------------------------------------------------ */

  body.classList.add("mode-flat");
  if (autoEnter && activeId === "hailmary") enterHailmary();

  function loadScript(src, cb) {
    var s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onload = function () {
      if (cb) cb();
    };
    s.onerror = function () {
      if (cb) cb();
    };
    document.body.appendChild(s);
  }

  loadScript("js/starfield.js", function () {
    if (window.M30Starfield) window.M30Starfield.start();

    loadScript("js/explorer.js", function () {
      var image = document.getElementById("hubbleImage");
      var highResSrc = "assets/m30-large.jpg";

      if (image) {
        var hi = new Image();
        hi.onload = function () {
          if (image.src !== hi.src) image.src = highResSrc;
        };
        hi.src = highResSrc;
        if (hi.complete && hi.naturalWidth > 0) image.src = highResSrc;
      }

      var fallbackEnter = function () {
        if (entered) return;
        entered = true;
        enterBtn.disabled = true;
        body.classList.add("is-exploring");
        explorer.hidden = false;
        if (window.M30Explorer) window.M30Explorer.open();
        if (window.M30Starfield) window.M30Starfield.exit();

        if (pendingHotspot) {
          var id = pendingHotspot;
          pendingHotspot = null;
          window.setTimeout(function () {
            if (window.M30Explorer) window.M30Explorer.openHotspot(id);
          }, 80);
        }

        window.clearTimeout(introTimer);
        introTimer = window.setTimeout(finishIntro, 1550);
      };

      var exitFlat = function () {
        if (!entered || activeId !== "m30") return;
        entered = false;
        window.clearTimeout(introTimer);
        if (window.M30Explorer && window.M30Explorer.leave) window.M30Explorer.leave();
        intro.hidden = false;
        void intro.offsetWidth;
        body.classList.remove("is-exploring", "is-observing", "has-panel");
        enterBtn.disabled = false;
        if (window.M30Starfield) window.M30Starfield.start();
        syncUrl(activeId);
        var target = document.getElementById("project-tab-" + activeId) || enterBtn;
        try {
          target.focus({ preventScroll: true });
        } catch (errExitFocus) {
          target.focus();
        }
      };

      if (m30BackBtn) m30BackBtn.addEventListener("click", exitFlat);
      if (window.M30Explorer) window.M30Explorer.onExit = exitFlat;
      routeEnter = fallbackEnter;
      if (autoEnter && activeId === "m30") fallbackEnter();

      window.addEventListener("pagehide", function () {
        if (window.M30Starfield) window.M30Starfield.stop();
      });
      window.addEventListener("pageshow", function (e) {
        if (e.persisted && window.M30Starfield) window.M30Starfield.start();
      });
    });
  });
})();
