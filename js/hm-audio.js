(function () {
  "use strict";

  var data = window.HM_DATA || {};
  var systems = data.systems || [];
  var STORAGE_KEY = "nebulosa.hm.audio.muted";
  var ENTER_FADE = 1200;
  var SWITCH_FADE = 1100;
  var EXIT_FADE = 600;
  var MUTE_FADE = 280;
  var UNMUTE_FADE = 520;
  var GIFT_KEY = "__gift";
  var GIFT_FADE = 650;
  var GIFT_CLOSE_FADE = 560;

  var channels = {};
  var active = false;
  var activeSystemId = null;
  var soundOn = true;
  var blocked = false;
  var hiddenPaused = false;
  var giftActive = false;
  var giftHostId = null;
  var ticker = 0;

  var api = {
    onStateChange: null,
    enter: enter,
    exit: exit,
    switchSystem: switchSystem,
    toggleMute: toggleMute,
    setMuted: setMuted,
    openGift: openGift,
    closeGift: closeGift,
    getState: getState,
    getTrackTitle: getTrackTitle
  };

  function nowMs() {
    return window.performance && window.performance.now ? window.performance.now() : Date.now();
  }

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function emit() {
    if (typeof api.onStateChange === "function") {
      try {
        api.onStateChange();
      } catch (err) {
        /* noop */
      }
    }
  }

  function readMuted() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function writeMuted(muted) {
    try {
      window.localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch (err) {
      /* noop */
    }
  }

  function findSystem(id) {
    for (var i = 0; i < systems.length; i++) {
      if (systems[i].id === id) return systems[i];
    }
    return null;
  }

  function getTrackTitle(id) {
    var target = id || activeSystemId;
    if (giftActive && target === activeSystemId && channels[GIFT_KEY]) {
      return channels[GIFT_KEY].title || "";
    }
    var sys = findSystem(target);
    return sys && sys.music ? sys.music.title || "" : "";
  }

  function isWanted(ch) {
    if (!ch || !active || !soundOn) return false;
    if (ch.isGift) {
      return !!giftActive && ch.systemId === activeSystemId;
    }
    if (giftActive && ch.systemId === activeSystemId) return false;
    return ch.systemId === activeSystemId;
  }

  function activeChannel() {
    if (giftActive) {
      var g = channels[GIFT_KEY];
      if (g && g.systemId === activeSystemId) return g;
    }
    return channels[activeSystemId] || null;
  }

  function makeChannel(sys) {
    var m = sys.music;
    if (!m || !m.src || typeof Audio === "undefined") return null;
    var audio = new Audio();
    audio.preload = "auto";
    audio.loop = true;
    audio.volume = 0;
    audio.src = encodeURI(m.src);
    var ch = {
      systemId: sys.id,
      title: m.title || sys.name || "",
      src: m.src,
      audio: audio,
      baseVol: m.volume != null ? m.volume : 0.55,
      vol: 0,
      targetVol: 0,
      fadeActive: false,
      fadeFrom: 0,
      fadeTo: 0,
      fadeStart: 0,
      fadeDur: 1,
      fadeCb: null,
      failed: false,
      isGift: false,
      pendingPlay: false,
      pausedByVisibility: false
    };
    audio.addEventListener("error", function () {
      ch.failed = true;
      ch.vol = 0;
      ch.targetVol = 0;
      ch.fadeActive = false;
      ch.fadeCb = null;
      if (activeSystemId === ch.systemId && blocked) blocked = false;
      emit();
    });
    return ch;
  }

  function tick() {
    var now = nowMs();
    var busy = false;
    for (var k in channels) {
      if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
      var ch = channels[k];
      if (ch.fadeActive) {
        busy = true;
        var t = clamp((now - ch.fadeStart) / ch.fadeDur, 0, 1);
        var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        var v = ch.fadeFrom + (ch.fadeTo - ch.fadeFrom) * e;
        ch.vol = v;
        try {
          ch.audio.volume = clamp(v, 0, 1);
        } catch (err) {
          /* noop */
        }
        if (t >= 1) {
          ch.fadeActive = false;
          ch.vol = ch.fadeTo;
          var cb = ch.fadeCb;
          ch.fadeCb = null;
          if (cb) cb();
        }
      } else if (Math.abs(ch.vol - ch.targetVol) > 0.001) {
        busy = true;
      }
    }
    if (!busy) {
      window.clearInterval(ticker);
      ticker = 0;
    }
  }

  function ensureTicker() {
    if (!ticker) ticker = window.setInterval(tick, 40);
  }

  function fadeTo(ch, target, dur, cb) {
    if (!ch) return;
    target = clamp(target, 0, 1);
    ch.targetVol = target;
    ch.fadeFrom = ch.vol;
    ch.fadeTo = target;
    ch.fadeDur = Math.max(16, dur);
    ch.fadeStart = nowMs();
    ch.fadeCb = cb || null;
    if (Math.abs(ch.vol - target) < 0.001 && !cb) {
      ch.fadeActive = false;
      ch.vol = target;
      try {
        ch.audio.volume = target;
      } catch (err) {
        /* noop */
      }
      return;
    }
    ch.fadeActive = true;
    ensureTicker();
  }

  function stopChannel(ch, resetTime) {
    if (!ch) return;
    ch.fadeActive = false;
    ch.fadeCb = null;
    ch.fadeFrom = 0;
    ch.fadeTo = 0;
    ch.vol = 0;
    ch.targetVol = 0;
    try {
      ch.audio.volume = 0;
    } catch (err) {
      /* noop */
    }
    try {
      ch.audio.pause();
    } catch (err) {
      /* noop */
    }
    if (resetTime) {
      try {
        ch.audio.currentTime = 0;
      } catch (err) {
        /* noop */
      }
    }
  }

  function fadeOutChannel(ch, dur, resetTime) {
    if (!ch) return;
    fadeTo(ch, 0, dur, function () {
      if (ch.targetVol > 0.001) return;
      try {
        ch.audio.pause();
      } catch (err) {
        /* noop */
      }
      if (resetTime) {
        try {
          ch.audio.currentTime = 0;
        } catch (err) {
          /* noop */
        }
      }
    });
  }

  function startChannel(ch, fadeMs, restart) {
    if (!ch || ch.failed) return;
    if (!isWanted(ch)) return;
    if (restart) {
      try {
        ch.audio.currentTime = 0;
      } catch (err) {
        /* noop */
      }
    }
    if (!soundOn) return;
    try {
      ch.audio.volume = clamp(ch.vol, 0, 1);
    } catch (err) {
      /* noop */
    }
    var p;
    try {
      p = ch.audio.play();
    } catch (err) {
      blocked = true;
      emit();
      return;
    }
    if (p && typeof p.then === "function") {
      ch.pendingPlay = true;
      p.then(function () {
        ch.pendingPlay = false;
        if (!isWanted(ch)) {
          fadeOutChannel(ch, 260, false);
          return;
        }
        blocked = false;
        fadeTo(ch, ch.baseVol, fadeMs);
        emit();
      }).catch(function () {
        ch.pendingPlay = false;
        if (isWanted(ch)) {
          blocked = true;
          emit();
        }
      });
    } else {
      blocked = false;
      fadeTo(ch, ch.baseVol, fadeMs);
      emit();
    }
  }

  function enter(systemId) {
    active = true;
    hiddenPaused = false;
    blocked = false;
    giftActive = false;
    giftHostId = null;
    activeSystemId = systemId || (systems[0] && systems[0].id);
    for (var k in channels) {
      if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
      stopChannel(channels[k], true);
    }
    var ch = channels[activeSystemId];
    if (ch && soundOn) startChannel(ch, ENTER_FADE, false);
    else emit();
  }

  function exit() {
    if (!active) return;
    active = false;
    blocked = false;
    hiddenPaused = false;
    giftActive = false;
    giftHostId = null;
    for (var k in channels) {
      if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
      fadeOutChannel(channels[k], EXIT_FADE, true);
    }
    emit();
  }

  function switchSystem(systemId) {
    if (!active) {
      activeSystemId = systemId;
      return;
    }
    if (activeSystemId === systemId) return;
    giftActive = false;
    giftHostId = null;
    activeSystemId = systemId;
    blocked = false;
    for (var k in channels) {
      if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
      if (k !== systemId) fadeOutChannel(channels[k], SWITCH_FADE, false);
    }
    var ch = channels[systemId];
    if (ch && soundOn) startChannel(ch, SWITCH_FADE, false);
    else emit();
  }

  function openGift(systemId) {
    var sys = findSystem(systemId);
    var g = channels[GIFT_KEY];
    if (!active || !sys || !sys.gift || !g || g.failed || activeSystemId !== systemId) return false;
    if (giftActive && giftHostId === systemId) return true;
    giftActive = true;
    giftHostId = systemId;
    blocked = false;
    var hostCh = channels[systemId];
    if (hostCh) fadeOutChannel(hostCh, GIFT_FADE, false);
    try {
      g.audio.pause();
      g.audio.currentTime = 0;
      g.audio.volume = 0;
    } catch (err) {
      /* noop */
    }
    g.fadeActive = false;
    g.fadeCb = null;
    g.fadeFrom = 0;
    g.fadeTo = 0;
    g.vol = 0;
    g.targetVol = 0;
    if (soundOn) startChannel(g, GIFT_FADE, true);
    else emit();
    return true;
  }

  function closeGift() {
    var g = channels[GIFT_KEY];
    var hostId = giftHostId;
    var wasGift = giftActive;
    giftActive = false;
    giftHostId = null;
    if (!wasGift) {
      if (g) stopChannel(g, true);
      return;
    }
    if (g) fadeOutChannel(g, 360, true);
    if (active && soundOn && hostId && activeSystemId === hostId) {
      var hostCh = channels[hostId];
      if (hostCh) startChannel(hostCh, GIFT_CLOSE_FADE, false);
      else emit();
    } else {
      emit();
    }
  }

  function setMuted(muted) {
    var nextMuted = !!muted;
    if (!nextMuted === soundOn && !blocked) {
      emit();
      return;
    }
    soundOn = !nextMuted;
    writeMuted(nextMuted);
    blocked = false;
    if (!soundOn) {
      for (var k in channels) {
        if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
        fadeOutChannel(channels[k], MUTE_FADE, false);
      }
      emit();
      return;
    }
    if (active) {
      var ch = activeChannel();
      if (ch) startChannel(ch, UNMUTE_FADE, false);
    }
    emit();
  }

  function toggleMute() {
    if (blocked) {
      soundOn = true;
      writeMuted(false);
      blocked = false;
      if (active) {
        var ch = activeChannel();
        if (ch) startChannel(ch, UNMUTE_FADE, false);
      }
      emit();
      return true;
    }
    if (soundOn) {
      setMuted(true);
      return false;
    }
    setMuted(false);
    return true;
  }

  function onFirstGesture(e) {
    if (!active || !soundOn || !blocked) return;
    var t = e.target;
    if (t && t.closest && t.closest("#hmAudio")) return;
    if (e.type === "keydown" && (e.key === "m" || e.key === "M")) return;
    blocked = false;
    var ch = activeChannel();
    if (ch) startChannel(ch, UNMUTE_FADE, false);
    else emit();
  }

  function onVisibility() {
    if (document.hidden) {
      if (!active) return;
      hiddenPaused = true;
      for (var k in channels) {
        if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
        var ch = channels[k];
        if (!ch.audio.paused) {
          ch.pausedByVisibility = true;
          try {
            ch.audio.pause();
          } catch (err) {
            /* noop */
          }
        }
      }
      return;
    }
    if (!hiddenPaused) return;
    hiddenPaused = false;
    if (active && soundOn) {
      var a = activeChannel();
      if (a && !a.failed) startChannel(a, 300, false);
    }
  }

  function getState() {
    var tracks = {};
    for (var k in channels) {
      if (!Object.prototype.hasOwnProperty.call(channels, k)) continue;
      var ch = channels[k];
      tracks[k] = {
        title: ch.title,
        src: ch.src,
        paused: !!ch.audio.paused,
        currentTime: Math.round(ch.audio.currentTime * 100) / 100,
        volume: Math.round(ch.vol * 100) / 100,
        targetVolume: Math.round(ch.fadeTo * 100) / 100,
        failed: ch.failed
      };
    }
    return {
      active: active,
      activeSystem: activeSystemId,
      soundOn: soundOn,
      muted: !soundOn,
      blocked: blocked,
      giftActive: giftActive,
      tracks: tracks
    };
  }

  function isEmpty(obj) {
    for (var k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) return false;
    }
    return true;
  }

  if (typeof Audio !== "undefined") {
    soundOn = !readMuted();
    for (var i = 0; i < systems.length; i++) {
      var ch = makeChannel(systems[i]);
      if (ch) channels[ch.systemId] = ch;
    }
    if (!channels[GIFT_KEY]) {
      for (var gi = 0; gi < systems.length; gi++) {
        if (!systems[gi].gift || !systems[gi].gift.src) continue;
        var giftCh = makeChannel({
          id: systems[gi].id,
          name: systems[gi].name,
          music: systems[gi].gift
        });
        if (giftCh) {
          giftCh.isGift = true;
          channels[GIFT_KEY] = giftCh;
        }
        break;
      }
    }
    if (!isEmpty(channels)) {
      document.addEventListener("visibilitychange", onVisibility);
      document.addEventListener("pointerdown", onFirstGesture, true);
      document.addEventListener("keydown", onFirstGesture, true);
    }
  }

  window.HMAudio = api;
})();
