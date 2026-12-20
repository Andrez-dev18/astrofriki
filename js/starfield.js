(function () {
  "use strict";

  var canvas = document.getElementById("starfield");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var TAU = Math.PI * 2;

  var stars = [];
  var w = 0;
  var h = 0;
  var dpr = 1;
  var pointerX = 0;
  var pointerY = 0;
  var targetX = 0;
  var targetY = 0;
  var running = false;
  var rafId = 0;
  var startTime = 0;
  var exiting = false;
  var exitStart = 0;
  var exitDone = null;
  var hasDrawn = false;

  var PALETTE = [
    { c: "235, 242, 255", weight: 62 },
    { c: "160, 200, 255", weight: 20 },
    { c: "255, 214, 160", weight: 12 },
    { c: "255, 240, 220", weight: 6 }
  ];

  function pickColor() {
    var total = 0;
    var i;
    for (i = 0; i < PALETTE.length; i++) total += PALETTE[i].weight;
    var r = Math.random() * total;
    for (i = 0; i < PALETTE.length; i++) {
      r -= PALETTE[i].weight;
      if (r <= 0) return PALETTE[i].c;
    }
    return PALETTE[0].c;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function seed() {
    var count = Math.round((w * h) / 2100);
    count = Math.max(160, Math.min(820, count));
    stars = [];
    for (var i = 0; i < count; i++) {
      var depth = rand(0.25, 1);
      var big = Math.random() < 0.045;
      stars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: big ? rand(1.4, 2.2) : rand(0.45, 1.25) * (0.7 + depth * 0.5),
        depth: depth,
        color: pickColor(),
        alpha: big ? rand(0.75, 1) : rand(0.35, 0.9),
        twinkle: rand(0.4, 1.6),
        phase: rand(0, TAU),
        driftX: rand(-0.006, 0.006) * depth,
        driftY: rand(-0.004, 0.004) * depth,
        big: big
      });
    }
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cw = Math.max(1, rect.width);
    var ch = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = cw;
    h = ch;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    hasDrawn = false;
    if (reduceMotion.matches) {
      draw(performance.now(), 0, 0);
      hasDrawn = true;
    }
  }

  function draw(now, parallaxX, parallaxY) {
    ctx.clearRect(0, 0, w, h);
    var cx = w / 2;
    var cy = h / 2;

    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = s.x + parallaxX * s.depth * 34;
      var y = s.y + parallaxY * s.depth * 24;
      var alpha = s.alpha;
      var radius = s.r;
      var rx = x;
      var ry = y;

      if (exiting) {
        var p = Math.min(1, (now - exitStart) / 950);
        var ease = p * p * p;
        var factor = 1 + ease * 2.4;
        rx = cx + (x - cx) * factor;
        ry = cy + (y - cy) * factor;
        alpha *= (1 - p) * (1 - p * 0.3);
        radius *= 1 + ease * 1.3;
      } else {
        alpha *= s.alpha < 0.55 ? 1 : 0.72 + 0.28 * Math.sin(now * 0.001 * s.twinkle + s.phase);
      }

      if (alpha <= 0.01) continue;
      if (rx < -20 || rx > w + 20 || ry < -20 || ry > h + 20) continue;

      if (s.big && !exiting) {
        var glowR = radius * 5;
        var grad = ctx.createRadialGradient(rx, ry, 0, rx, ry, glowR);
        grad.addColorStop(0, "rgba(" + s.color + "," + (alpha * 0.45).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(" + s.color + ",0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(rx, ry, glowR, 0, TAU);
        ctx.fill();
      }

      ctx.fillStyle = "rgba(" + s.color + "," + alpha.toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(rx, ry, radius, 0, TAU);
      ctx.fill();
    }
  }

  function step(now) {
    if (!running) return;
    var dt = Math.min(50, now - (step.last || now));
    step.last = now;

    targetX *= 0.92;
    targetY *= 0.92;
    pointerX += (targetX - pointerX) * 0.06;
    pointerY += (targetY - pointerY) * 0.06;

    if (!exiting) {
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.x += s.driftX * dt;
        s.y += s.driftY * dt;
        if (s.x < -12) s.x += w + 24;
        else if (s.x > w + 12) s.x -= w + 24;
        if (s.y < -12) s.y += h + 24;
        else if (s.y > h + 12) s.y -= h + 24;
      }
    }

    draw(now, pointerX, pointerY);

    if (exiting && now - exitStart >= 1000) {
      running = false;
      var cb = exitDone;
      exitDone = null;
      exiting = false;
      if (cb) cb();
      return;
    }

    rafId = window.requestAnimationFrame(step);
  }

  function start() {
    if (running) return;
    resize();
    if (reduceMotion.matches) {
      draw(performance.now(), 0, 0);
      return;
    }
    running = true;
    exiting = false;
    startTime = performance.now();
    step.last = startTime;
    rafId = window.requestAnimationFrame(step);
  }

  function stop() {
    running = false;
    window.cancelAnimationFrame(rafId);
  }

  function onPointerMove(e) {
    if (reduceMotion.matches) return;
    var nx = (e.clientX / w - 0.5) * 2;
    var ny = (e.clientY / h - 0.5) * 2;
    targetX = Math.max(-1, Math.min(1, nx));
    targetY = Math.max(-1, Math.min(1, ny));
  }

  function exit(onDone) {
    exitDone = onDone || null;
    if (reduceMotion.matches) {
      if (exitDone) {
        var cb = exitDone;
        exitDone = null;
        cb();
      }
      return;
    }
    if (!running) {
      exiting = true;
      exitStart = performance.now();
      running = true;
      step.last = exitStart;
      rafId = window.requestAnimationFrame(step);
      return;
    }
    exiting = true;
    exitStart = performance.now();
  }

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      resize();
      if (reduceMotion.matches) draw(performance.now(), 0, 0);
    }, 140);
  });

  window.addEventListener("pointermove", onPointerMove, { passive: true });

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener("change", function () {
      if (reduceMotion.matches) {
        stop();
        resize();
        draw(performance.now(), 0, 0);
      }
    });
  }

  window.M30Starfield = {
    start: start,
    stop: stop,
    exit: exit
  };
})();
