(function () {
  "use strict";

  /* Motor 3D del sistema Tau Ceti (prototipo).
     WebGL puro, sin dependencias ni texturas externas: estrella, planetas,
     anillos, órbitas, campo estelar y cámara en perspectiva. */

  var DEG = Math.PI / 180;
  var FOV = 40 * DEG;
  var TAN_HALF = Math.tan(FOV / 2);
  var NEAR = 0.1;
  var FAR = 220;
  var ORBIT_SEGMENTS = 180;
  var RING_INNER = 0.62;
  var ERID_RING_IN = 0.4;
  var ERID_RING_SCALE = 3.15;
  var ERID_GLOW_IN = 0.24;
  var ERID_GLOW_SCALE = 5.2;
  var SKY_GAL_NORMAL = [0.6089, -0.7868, 0.101];
  var SKY_GAL_CORE = [-0.2556, -0.3152, -0.9140];

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hexToRgb(hex, fallback) {
    if (typeof hex !== "string") return fallback.slice();
    var h = hex.replace("#", "").trim();
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return fallback.slice();
    var n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function perspective(out, fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2);
    var nf = 1 / (near - far);
    out[0] = f / aspect; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = f; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = (far + near) * nf; out[11] = -1;
    out[12] = 0; out[13] = 0; out[14] = 2 * far * near * nf; out[15] = 0;
    return out;
  }

  function lookAt(out, ex, ey, ez, tx, ty, tz) {
    var fx = tx - ex, fy = ty - ey, fz = tz - ez;
    var fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    var sx = -fz, sy = 0, sz = fx;
    var sl = Math.sqrt(sx * sx + sz * sz) || 1;
    sx /= sl; sz /= sl;
    var ux = -sz * fy;
    var uy = sz * fx - sx * fz;
    var uz = sx * fy;
    out[0] = sx; out[1] = ux; out[2] = -fx; out[3] = 0;
    out[4] = sy; out[5] = uy; out[6] = -fy; out[7] = 0;
    out[8] = sz; out[9] = uz; out[10] = -fz; out[11] = 0;
    out[12] = -(sx * ex + sy * ey + sz * ez);
    out[13] = -(ux * ex + uy * ey + uz * ez);
    out[14] = fx * ex + fy * ey + fz * ez;
    out[15] = 1;
    return out;
  }

  function mat4Multiply(out, a, b) {
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        out[c * 4 + r] =
          a[0 * 4 + r] * b[c * 4 + 0] +
          a[1 * 4 + r] * b[c * 4 + 1] +
          a[2 * 4 + r] * b[c * 4 + 2] +
          a[3 * 4 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function modelSphere(out, px, py, pz, tilt, spin, scale) {
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    var cs = Math.cos(spin), ss = Math.sin(spin);
    out[0] = ct * cs * scale; out[1] = st * cs * scale; out[2] = -ss * scale; out[3] = 0;
    out[4] = -st * scale; out[5] = ct * scale; out[6] = 0; out[7] = 0;
    out[8] = ct * ss * scale; out[9] = st * ss * scale; out[10] = cs * scale; out[11] = 0;
    out[12] = px; out[13] = py; out[14] = pz; out[15] = 1;
    return out;
  }

  function modelStar(out, scale) {
    out[0] = scale; out[1] = 0; out[2] = 0; out[3] = 0;
    out[4] = 0; out[5] = scale; out[6] = 0; out[7] = 0;
    out[8] = 0; out[9] = 0; out[10] = scale; out[11] = 0;
    out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
    return out;
  }

  function createSphere(gl, latSeg, lonSeg) {
    var positions = [];
    var normals = [];
    var indices = [];
    for (var y = 0; y <= latSeg; y++) {
      var theta = (y / latSeg) * Math.PI;
      var sinT = Math.sin(theta), cosT = Math.cos(theta);
      for (var x = 0; x <= lonSeg; x++) {
        var phi = (x / lonSeg) * Math.PI * 2;
        var px = sinT * Math.cos(phi);
        var py = cosT;
        var pz = sinT * Math.sin(phi);
        positions.push(px, py, pz);
        normals.push(px, py, pz);
      }
    }
    var row = lonSeg + 1;
    for (var j = 0; j < latSeg; j++) {
      for (var i = 0; i < lonSeg; i++) {
        var a = j * row + i;
        var b = a + 1;
        var c = a + row;
        var d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    var posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    var nrmBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nrmBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);
    var idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return { pos: posBuf, nrm: nrmBuf, idx: idxBuf, count: indices.length };
  }

  function createRing(gl, segments, inner, outer) {
    var positions = [];
    var indices = [];
    for (var i = 0; i <= segments; i++) {
      var a = (i / segments) * Math.PI * 2;
      var cx = Math.cos(a), cz = Math.sin(a);
      positions.push(cx * inner, 0, cz * inner);
      positions.push(cx * outer, 0, cz * outer);
    }
    for (var j = 0; j < segments; j++) {
      var k = j * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    var posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    var idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return { pos: posBuf, idx: idxBuf, count: indices.length };
  }

  function buildStars(count, seed) {
    var rnd = mulberry32(seed);
    var data = new Float32Array(count * 8);
    var gn = SKY_GAL_NORMAL;
    var gc = SKY_GAL_CORE;
    var gv = [
      gn[1] * gc[2] - gn[2] * gc[1],
      gn[2] * gc[0] - gn[0] * gc[2],
      gn[0] * gc[1] - gn[1] * gc[0]
    ];
    var gl = Math.sqrt(gv[0] * gv[0] + gv[1] * gv[1] + gv[2] * gv[2]) || 1;
    gv[0] /= gl; gv[1] /= gl; gv[2] /= gl;

    for (var i = 0; i < count; i++) {
      var x, y, zz, inBand = rnd() < 0.48;
      if (inBand) {
        var along = rnd() * Math.PI * 2;
        var latG = (rnd() + rnd() + rnd() - 1.5) * 0.27;
        var ca = Math.cos(along), sa = Math.sin(along);
        x = gc[0] * ca + gv[0] * sa + gn[0] * latG;
        y = gc[1] * ca + gv[1] * sa + gn[1] * latG;
        zz = gc[2] * ca + gv[2] * sa + gn[2] * latG;
        var ll = Math.sqrt(x * x + y * y + zz * zz) || 1;
        x /= ll; y /= ll; zz /= ll;
      } else {
        var z = rnd() * 2 - 1;
        var phi = rnd() * Math.PI * 2;
        var r = Math.sqrt(Math.max(0, 1 - z * z));
        x = r * Math.cos(phi);
        y = z;
        zz = r * Math.sin(phi);
      }
      var temp = rnd();
      var cr, cg, cb;
      if (temp < 0.55) {
        cr = 0.82; cg = 0.89; cb = 1.0;
      } else if (temp < 0.82) {
        cr = 1.0; cg = 0.94; cb = 0.84;
      } else if (temp < 0.95) {
        cr = 1.0; cg = 0.8; cb = 0.62;
      } else {
        cr = 1.7; cg = 1.38; cb = 1.0;
      }
      var bright, size;
      if (inBand) {
        bright = 0.32 + Math.pow(rnd(), 2.0) * 0.86;
        size = 0.82 + Math.pow(rnd(), 2.5) * 2.15;
      } else {
        bright = 0.38 + Math.pow(rnd(), 1.8) * 1.02;
        size = 0.88 + Math.pow(rnd(), 2.5) * 2.75;
      }
      size *= 1.16;
      bright *= 1.16;
      if (rnd() < 0.03) {
        size += 1.1 + rnd() * 1.25;
        bright *= 1.15;
      }
      var o = i * 8;
      data[o] = x; data[o + 1] = y; data[o + 2] = zz;
      data[o + 3] = cr * bright; data[o + 4] = cg * bright; data[o + 5] = cb * bright;
      data[o + 6] = size;
      data[o + 7] = rnd();
    }
    return data;
  }

  function create(canvas) {
    if (!canvas || !window.HMShaders) return null;
    var SH = window.HMShaders;
    var gl = null;
    var opts = {
      alpha: false,
      antialias: true,
      depth: true,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance"
    };
    try {
      gl = canvas.getContext("webgl", opts) || canvas.getContext("experimental-webgl", opts);
    } catch (err) {
      gl = null;
    }
    if (!gl) return null;

    var isLowPower = window.innerWidth <= 860 || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        var log = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error("Shader: " + log);
      }
      return sh;
    }

    function makeProgram(vsSrc, fsSrc) {
      var vs = compile(gl.VERTEX_SHADER, vsSrc);
      var fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      var p = gl.createProgram();
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        var log = gl.getProgramInfoLog(p);
        gl.deleteProgram(p);
        throw new Error("Program: " + log);
      }
      return { p: p, u: {}, a: {} };
    }

    function U(pr, name) {
      if (!(name in pr.u)) pr.u[name] = gl.getUniformLocation(pr.p, name);
      return pr.u[name];
    }

    function A(pr, name) {
      if (!(name in pr.a)) pr.a[name] = gl.getAttribLocation(pr.p, name);
      return pr.a[name];
    }

    var progSky, progOrbit, progHalo, progSun, progPlanet, progAdrian, progErid, progRing, progEring, progEglow, progShip, progBlip, progGalaxy, progBg, progPRib, progPParts;
    try {
      progSky = makeProgram(SH.skyVS, SH.skyFS);
      progOrbit = makeProgram(SH.orbitVS, SH.orbitFS);
      progHalo = makeProgram(SH.haloVS, SH.haloFS);
      progSun = makeProgram(SH.sphereVS, SH.sunFS);
      progPlanet = makeProgram(SH.sphereVS, SH.planetFS);
      progAdrian = makeProgram(SH.sphereVS, SH.adrianFS);
      progErid = makeProgram(SH.sphereVS, SH.eridFS);
      progRing = makeProgram(SH.ringVS, SH.ringFS);
      progEring = makeProgram(SH.ringVS, SH.eringFS);
      progEglow = makeProgram(SH.ringVS, SH.eglowFS);
      progShip = makeProgram(SH.shipVS, SH.shipFS);
      progBlip = makeProgram(SH.blipVS, SH.blipFS);
      progGalaxy = makeProgram(SH.galaxyVS, SH.galaxyFS);
      progBg = makeProgram(SH.bgVS, SH.bgFS);
      progPRib = makeProgram(SH.petrovaRibbonVS, SH.petrovaRibbonFS);
      progPParts = makeProgram(SH.petrovaPartsVS, SH.petrovaPartsFS);
    } catch (err) {
      if (window.console && console.warn) console.warn("HMEngine:", err.message || err);
      return null;
    }

    var STAR_RADIUS = 1.0;
    var starId = "tauceti";
    var starDeep = [0.95, 0.34, 0.06];
    var starMid = [1.0, 0.72, 0.3];
    var starHot = [1.0, 0.96, 0.82];
    var haloA = [1.0, 0.42, 0.1];
    var haloB = [1.0, 0.86, 0.62];
    var sphere = createSphere(gl, isLowPower ? 26 : 36, isLowPower ? 40 : 56);
    var ringMesh = createRing(gl, isLowPower ? 72 : 112, RING_INNER, 1.0);
    var eridRingMesh = createRing(gl, isLowPower ? 112 : 180, ERID_RING_IN, 1.0);
    var eridGlowMesh = createRing(gl, isLowPower ? 72 : 112, ERID_GLOW_IN, 1.0);

    var quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    var starCount = isLowPower ? 3600 : 7600;
    var starData = buildStars(starCount, 20260320);
    var starBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
    gl.bufferData(gl.ARRAY_BUFFER, starData, gl.STATIC_DRAW);

    var orbitBuf = gl.createBuffer();
    var bodies = [];
    var lastProj = {};
    var maxOrbit = 5.4;
    var orbitColors = [1.0, 0.72, 0.42];
    var selectedColor = [1.0, 0.86, 0.62];

    var shipGeo = window.HMShip ? window.HMShip.buildGeometry(isLowPower) : null;
    var shipVBO = null;
    var shipIBO = null;
    var shipCount = 0;
    if (shipGeo) {
      shipVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, shipVBO);
      gl.bufferData(gl.ARRAY_BUFFER, shipGeo.data, gl.STATIC_DRAW);
      shipIBO = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shipIBO);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shipGeo.indices, gl.STATIC_DRAW);
      shipCount = shipGeo.count;
    }

    var blipGeo = window.HMShip && window.HMShip.buildBlipGeometry ? window.HMShip.buildBlipGeometry(isLowPower) : null;
    var blipVBO = null;
    var blipIBO = null;
    var blipCount = 0;
    if (blipGeo) {
      blipVBO = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, blipVBO);
      gl.bufferData(gl.ARRAY_BUFFER, blipGeo.data, gl.STATIC_DRAW);
      blipIBO = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, blipIBO);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, blipGeo.indices, gl.STATIC_DRAW);
      blipCount = blipGeo.count;
    }
    var shipCfg = null;

    /* Línea Petrova: cinta + enjambre de partículas -------------------- */
    var petrovaSeg = isLowPower ? 90 : 148;
    var ribbonBuf = gl.createBuffer();
    var ribbonData = new Float32Array((petrovaSeg + 1) * 4);
    for (var ri = 0; ri <= petrovaSeg; ri++) {
      var ru = ri / petrovaSeg;
      ribbonData[ri * 4] = ru; ribbonData[ri * 4 + 1] = -1;
      ribbonData[ri * 4 + 2] = ru; ribbonData[ri * 4 + 3] = 1;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuf);
    gl.bufferData(gl.ARRAY_BUFFER, ribbonData, gl.STATIC_DRAW);

    function buildPetrovaParticles(streamCount, ambientCount, seed) {
      var rnd = mulberry32(seed);
      var total = streamCount + ambientCount;
      var data = new Float32Array(total * 8);
      for (var i = 0; i < total; i++) {
        var o = i * 8;
        var ambient = i >= streamCount;
        data[o] = rnd();
        if (ambient) {
          var zz = rnd() * 2 - 1;
          var phi = rnd() * Math.PI * 2;
          var rr = Math.sqrt(Math.max(0, 1 - zz * zz));
          data[o + 1] = rr * Math.cos(phi);
          data[o + 2] = zz;
          data[o + 3] = rr * Math.sin(phi);
        } else {
          data[o + 1] = rnd() * 2 - 1;
          data[o + 2] = rnd() * 2 - 1;
          data[o + 3] = rnd() * 2 - 1;
        }
        var cls = rnd();
        var size = cls < 0.50 ? 0.0035 + rnd() * 0.010 : (cls < 0.84 ? 0.012 + rnd() * 0.028 : 0.040 + rnd() * 0.070);
        var bright = cls < 0.50 ? 0.65 + rnd() * 0.35 : (cls < 0.84 ? 0.45 + rnd() * 0.45 : 0.42 + rnd() * 0.38);
        var pseed = rnd();
        if (!ambient && rnd() < 0.10) pseed = -pseed - 0.001;
        data[o + 4] = size;
        data[o + 5] = bright;
        data[o + 6] = pseed;
        data[o + 7] = ambient ? 1 : 0;
      }
      return data;
    }

    var petrovaStream = isLowPower ? 1600 : 3200;
    var petrovaAmbient = isLowPower ? 1100 : 2200;
    var petrovaCount = petrovaStream + petrovaAmbient;
    var petrovaData = buildPetrovaParticles(petrovaStream, petrovaAmbient, 20260320);
    var petrovaBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, petrovaBuf);
    gl.bufferData(gl.ARRAY_BUFFER, petrovaData, gl.STATIC_DRAW);
    var pointSizeRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    var pointSizeMax = pointSizeRange && pointSizeRange.length > 1 ? pointSizeRange[1] : 64;
    var petrovaUniLayers = [2.35, 1.55, 0.86];
    var petrovaLayerOx = [0.0, 0.0, 0.0];

    function buildGalaxyTexture() {
      var tw = isLowPower ? 512 : 1024;
      var th = tw / 2;
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        return null;
      }
      gl.viewport(0, 0, tw, th);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.depthMask(false);
      gl.useProgram(progGalaxy.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      var aPos = A(progGalaxy, "aPos");
      if (aPos >= 0) {
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      }
      gl.uniform3f(U(progGalaxy, "uGalNormal"), SKY_GAL_NORMAL[0], SKY_GAL_NORMAL[1], SKY_GAL_NORMAL[2]);
      gl.uniform3f(U(progGalaxy, "uGalCore"), SKY_GAL_CORE[0], SKY_GAL_CORE[1], SKY_GAL_CORE[2]);
      gl.uniform1f(U(progGalaxy, "uSeed"), 2.7);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (aPos >= 0) gl.disableVertexAttribArray(aPos);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.depthMask(true);
      gl.deleteFramebuffer(fbo);
      return tex;
    }

    var skyTex = buildGalaxyTexture();

    var projMat = new Float32Array(16);
    var viewMat = new Float32Array(16);
    var viewProj = new Float32Array(16);
    var skyVP = new Float32Array(16);
    var viewRot = new Float32Array(16);
    var modelMat = new Float32Array(16);
    var eye = [0, 0, 0];

    var cssW = 1, cssH = 1, aspect = 1, dpr = 1;
    var fbW = 1, fbH = 1;
    var lost = false;

    function orbitPoint(b, angle, arr, offset) {
      var r = b.orbit;
      var x = Math.cos(angle) * r;
      var z = Math.sin(angle) * r;
      arr[offset] = x;
      arr[offset + 1] = -z * b.sinIncl;
      arr[offset + 2] = z * b.cosIncl;
    }

    function worldPosition(b, simTime) {
      var a = b.phase + simTime * b.speed;
      var x = Math.cos(a) * b.orbit;
      var z = Math.sin(a) * b.orbit;
      return [x, -z * b.sinIncl, z * b.cosIncl];
    }

    function bindSphere(pr) {
      var ap = A(pr, "aPos");
      var an = A(pr, "aNormal");
      gl.bindBuffer(gl.ARRAY_BUFFER, sphere.pos);
      if (ap >= 0) {
        gl.enableVertexAttribArray(ap);
        gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 0, 0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, sphere.nrm);
      if (an >= 0) {
        gl.enableVertexAttribArray(an);
        gl.vertexAttribPointer(an, 3, gl.FLOAT, false, 0, 0);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphere.idx);
    }

    function disableAttribs(pr, names) {
      for (var i = 0; i < names.length; i++) {
        var loc = A(pr, names[i]);
        if (loc >= 0) gl.disableVertexAttribArray(loc);
      }
    }

    function applyStarLook(look) {
      look = look || {};
      STAR_RADIUS = look.radius != null ? look.radius : 1.0;
      starDeep = hexToRgb(look.colors && look.colors[0], [0.95, 0.34, 0.06]);
      starMid = hexToRgb(look.colors && look.colors[1], [1.0, 0.72, 0.3]);
      starHot = hexToRgb(look.colors && look.colors[2], [1.0, 0.96, 0.82]);
      haloA = hexToRgb(look.halo && look.halo[0], [1.0, 0.42, 0.1]);
      haloB = hexToRgb(look.halo && look.halo[1], [1.0, 0.86, 0.62]);
      engine.starRadius = STAR_RADIUS;
    }

    function makeShipCfg(item, bodyList) {
      if (!item) return null;
      var look = item.look || {};
      var pid = look.planetId || null;
      if (!pid && bodyList && bodyList.length) {
        for (var i = 0; i < bodyList.length; i++) {
          if (bodyList[i].id === "adrian") { pid = "adrian"; break; }
        }
        if (!pid) pid = bodyList[0].id;
      }
      var length = look.length || 0.26;
      return {
        id: item.id || "hailmary",
        model: look.model || (item.id === "blip-a" ? "blip" : "hailmary"),
        planetId: pid,
        orbit: look.orbit || 1.15,
        speed: look.speed || 0.11,
        phase: look.phase || 0,
        inclination: (look.inclination || 0) * DEG,
        length: length,
        radius: length * 0.42,
        roll: (look.roll || 0) * DEG
      };
    }

    function shipData(simTime, shipTime) {
      if (!shipCfg) return null;
      var planet = engine.getBody(shipCfg.planetId);
      var ppos = planet ? worldPosition(planet, simTime) : [0, 0, 0];
      var a = shipCfg.phase + shipTime * shipCfg.speed;
      var ca = Math.cos(a), sa = Math.sin(a);
      var R = shipCfg.orbit;
      var si = Math.sin(shipCfg.inclination), ci = Math.cos(shipCfg.inclination);
      var pos = [ppos[0] + ca * R, ppos[1] + sa * R * si, ppos[2] + sa * R * ci];

      // Tangente de la órbita: eje X local (morro de la nave).
      var xt = -sa * R, yt = ca * R * si, zt = ca * R * ci;
      var xl = Math.sqrt(xt * xt + yt * yt + zt * zt) || 1;
      var X = [xt / xl, yt / xl, zt / xl];

      // Base ortonormal con Y hacia arriba; Z = X × (0,1,0).
      var zx = -X[2], zz = X[0];
      var zl = Math.sqrt(zx * zx + zz * zz) || 1;
      zx /= zl; zz /= zl;
      var Z = [zx, 0, zz];
      var Y = [
        Z[1] * X[2] - Z[2] * X[1],
        Z[2] * X[0] - Z[0] * X[2],
        Z[0] * X[1] - Z[1] * X[0]
      ];

      if (shipCfg.roll) {
        var cr = Math.cos(shipCfg.roll), sr = Math.sin(shipCfg.roll);
        var y2 = [Y[0] * cr + Z[0] * sr, Y[1] * cr + Z[1] * sr, Y[2] * cr + Z[2] * sr];
        var z2 = [Z[0] * cr - Y[0] * sr, Z[1] * cr - Y[1] * sr, Z[2] * cr - Y[2] * sr];
        Y = y2;
        Z = z2;
      }

      return { pos: pos, X: X, Y: Y, Z: Z };
    }

    function shipPosition(simTime, shipTime) {
      var d = shipData(simTime, shipTime);
      return d ? d.pos : [0, 0, 0];
    }

    function makeShipMatrix(out, d, L) {
      out[0] = d.X[0] * L; out[1] = d.X[1] * L; out[2] = d.X[2] * L; out[3] = 0;
      out[4] = d.Y[0] * L; out[5] = d.Y[1] * L; out[6] = d.Y[2] * L; out[7] = 0;
      out[8] = d.Z[0] * L; out[9] = d.Z[1] * L; out[10] = d.Z[2] * L; out[11] = 0;
      out[12] = d.pos[0]; out[13] = d.pos[1]; out[14] = d.pos[2]; out[15] = 1;
      return out;
    }

    function projectPoint(x, y, z, radiusWorld, out) {
      var cx = viewProj[0] * x + viewProj[4] * y + viewProj[8] * z + viewProj[12];
      var cy = viewProj[1] * x + viewProj[5] * y + viewProj[9] * z + viewProj[13];
      var cw = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
      if (cw <= 0.05) {
        out.visible = false;
        return out;
      }
      var nx = cx / cw;
      var ny = cy / cw;
      out.x = (nx * 0.5 + 0.5) * cssW;
      out.y = (0.5 - ny * 0.5) * cssH;
      out.depth = cw;
      out.radius = radiusWorld * (projMat[5] * 0.5 * cssH) / cw;
      out.visible = out.x > -out.radius * 2 && out.x < cssW + out.radius * 2 && out.y > -out.radius * 2 && out.y < cssH + out.radius * 2;
      return out;
    }

    var engine = {
      gl: gl,
      starRadius: STAR_RADIUS,

      setSystem: function (sys) {
        var st = sys && sys.star ? sys.star : null;
        if (st) {
          starId = st.id || "star";
          applyStarLook(st.look || {});
        }
        engine.setBodies((sys && sys.bodies) || []);
        shipCfg = makeShipCfg(sys && sys.ship ? sys.ship : null, bodies);
      },

      setBodies: function (list) {
        bodies = [];
        lastProj = {};
        maxOrbit = 5.4;
        var safeList = list || [];
        var arr = new Float32Array(safeList.length * ORBIT_SEGMENTS * 3);
        for (var i = 0; i < safeList.length; i++) {
          var item = safeList[i];
          var look = item.look || {};
          var typeMap = { rocky: 0, ocean: 1, gas: 2, ice: 3, adrian: 4, erid: 5 };
          var incl = (look.inclination || 0) * DEG;
          var b = {
            id: item.id,
            typeNum: typeMap[look.type] != null ? typeMap[look.type] : 0,
            orbit: look.orbit || 3 + i,
            radius: look.radius || 0.3,
            speed: look.speed || 0.2,
            phase: look.phase || 0,
            cosIncl: Math.cos(incl),
            sinIncl: Math.sin(incl),
            tilt: (look.tilt || 0) * DEG,
            spin: look.spin || 0.1,
            seed: look.seed != null ? look.seed : 1.3 + i * 1.71,
            colA: hexToRgb(look.colors && look.colors[0], [0.6, 0.5, 0.4]),
            colB: hexToRgb(look.colors && look.colors[1], [0.8, 0.7, 0.55]),
            colC: hexToRgb(look.colors && look.colors[2], [1.0, 0.92, 0.8]),
            atmo: hexToRgb(look.atmo, [1.0, 0.75, 0.5]),
            atmoStr: look.atmoStrength != null ? look.atmoStrength : 0.6,
            ring: look.ring || null,
            ringOpacity: look.ring && look.ring.opacity != null ? look.ring.opacity : (look.ringOpacity != null ? look.ringOpacity : 0.8),
            ringOuter: look.ring ? look.ring.outer || 2.1 : 0,
            ringSpin: look.ring && look.ring.spin != null ? look.ring.spin : (look.ringSpin != null ? look.ringSpin : 0.05),
            ringA: hexToRgb(look.ring && look.ring.colors && look.ring.colors[0], [0.92, 0.8, 0.64]),
            ringB: hexToRgb(look.ring && look.ring.colors && look.ring.colors[1], [0.55, 0.42, 0.36]),
            eridRings: !!look.eridRings,
            glowOpacity: look.glowOpacity != null ? look.glowOpacity : 0.62
          };
          bodies.push(b);
          if (b.orbit > maxOrbit) maxOrbit = b.orbit;
          for (var s = 0; s < ORBIT_SEGMENTS; s++) {
            orbitPoint(b, (s / ORBIT_SEGMENTS) * Math.PI * 2, arr, (i * ORBIT_SEGMENTS + s) * 3);
          }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, orbitBuf);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
      },

      resize: function (w, h, pixelRatio) {
        cssW = Math.max(1, w);
        cssH = Math.max(1, h);
        dpr = Math.max(1, pixelRatio || 1);
        aspect = cssW / cssH;
        fbW = Math.max(1, Math.round(cssW * dpr));
        fbH = Math.max(1, Math.round(cssH * dpr));
        if (canvas.width !== fbW) canvas.width = fbW;
        if (canvas.height !== fbH) canvas.height = fbH;
        perspective(projMat, FOV, aspect, NEAR, FAR);
      },

      systemDistance: function () {
        var fit = maxOrbit + 1.85;
        var distW = fit / (TAN_HALF * Math.max(0.4, aspect));
        var distH = (maxOrbit * 0.62 + 0.8) / TAN_HALF;
        return Math.max(distW, distH);
      },

      getBody: function (id) {
        for (var i = 0; i < bodies.length; i++) {
          if (bodies[i].id === id) return bodies[i];
        }
        return null;
      },

      getWorldPosition: function (id, simTime, shipTime) {
        if (shipCfg && id === shipCfg.id) return shipPosition(simTime, shipTime || 0);
        var b = engine.getBody(id);
        return b ? worldPosition(b, simTime) : [0, 0, 0];
      },

      getRadius: function (id) {
        if (shipCfg && id === shipCfg.id) return shipCfg.radius;
        var b = engine.getBody(id);
        return b ? b.radius : STAR_RADIUS;
      },

      getShipCfg: function () {
        return shipCfg;
      },

      project: function (id) {
        return lastProj[id] || { visible: false, x: 0, y: 0, radius: 0, depth: 0 };
      },

      setLost: function (value) {
        lost = !!value;
      },

      render: function (s) {
        if (lost) return;
        var time = s.time || 0;
        var simTime = s.simTime || 0;
        var yaw = s.yaw;
        var pitch = s.pitch;
        var dist = s.dist;
        var tx = s.tx || 0, ty = s.ty || 0, tz = s.tz || 0;
        var selectedId = s.selectedId || null;

        eye[0] = tx + dist * Math.cos(pitch) * Math.sin(yaw);
        eye[1] = ty + dist * Math.sin(pitch);
        eye[2] = tz + dist * Math.cos(pitch) * Math.cos(yaw);

        /* Evitar que la cámara entre en el planeta al seguir una nave en órbita */
        if (shipCfg && selectedId === shipCfg.id) {
          var colPlanet = engine.getBody(shipCfg.planetId);
          if (colPlanet) {
            var cp = worldPosition(colPlanet, simTime);
            var colR = colPlanet.radius + 0.12;
            var edx = eye[0] - tx, edy = eye[1] - ty, edz = eye[2] - tz;
            var elen = Math.sqrt(edx * edx + edy * edy + edz * edz) || 1;
            var enx = edx / elen, eny = edy / elen, enz = edz / elen;
            var cox = tx - cp[0], coy = ty - cp[1], coz = tz - cp[2];
            var cval = cox * cox + coy * coy + coz * coz - colR * colR;
            var bval = cox * enx + coy * eny + coz * enz;
            if (cval > 0 && bval < 0) {
              var disc = bval * bval - cval;
              if (disc > 0) {
                var hit = -bval - Math.sqrt(disc);
                if (hit > 0.25 && hit < elen) {
                  var nd = Math.max(0.25, hit - 0.04);
                  eye[0] = tx + enx * nd;
                  eye[1] = ty + eny * nd;
                  eye[2] = tz + enz * nd;
                }
              }
            }
          }
        }

        lookAt(viewMat, eye[0], eye[1], eye[2], tx, ty, tz);
        mat4Multiply(viewProj, projMat, viewMat);

        for (var k = 0; k < 16; k++) viewRot[k] = viewMat[k];
        viewRot[12] = 0;
        viewRot[13] = 0;
        viewRot[14] = 0;
        mat4Multiply(skyVP, projMat, viewRot);

        /* Desplazamiento de escena para dejar libre el panel lateral/inferior. */
        var shiftX = s.shiftX || 0;
        var shiftY = s.shiftY || 0;
        if (shiftX || shiftY) {
          var shiftNdcX = (2 * shiftX) / cssW;
          var shiftNdcY = (-2 * shiftY) / cssH;
          for (var sc = 0; sc < 4; sc++) {
            viewProj[sc * 4] += shiftNdcX * viewProj[sc * 4 + 3];
            viewProj[sc * 4 + 1] += shiftNdcY * viewProj[sc * 4 + 3];
          }
        }

        gl.viewport(0, 0, fbW, fbH);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clearColor(0.011, 0.012, 0.028, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        /* 1. Cielo profundo: Vía Láctea procedural ----------------------- */
        if (skyTex) {
          gl.disable(gl.BLEND);
          gl.disable(gl.DEPTH_TEST);
          gl.depthMask(false);
          gl.useProgram(progBg.p);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, skyTex);
          gl.uniform1i(U(progBg, "uTex"), 0);
          gl.uniform3f(U(progBg, "uRight"), viewMat[0], viewMat[4], viewMat[8]);
          gl.uniform3f(U(progBg, "uUp"), viewMat[1], viewMat[5], viewMat[9]);
          gl.uniform3f(U(progBg, "uForward"), -viewMat[2], -viewMat[6], -viewMat[10]);
          gl.uniform2f(U(progBg, "uTan"), TAN_HALF * aspect, TAN_HALF);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
          var aBg = A(progBg, "aPos");
          if (aBg >= 0) {
            gl.enableVertexAttribArray(aBg);
            gl.vertexAttribPointer(aBg, 2, gl.FLOAT, false, 0, 0);
          }
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (aBg >= 0) gl.disableVertexAttribArray(aBg);
        }

        /* 2. Campo estelar ------------------------------------------------ */
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        gl.useProgram(progSky.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuf);
        var aDir = A(progSky, "aDir");
        var aColor = A(progSky, "aColor");
        var aSize = A(progSky, "aSize");
        var aPhase = A(progSky, "aPhase");
        if (aDir >= 0) { gl.enableVertexAttribArray(aDir); gl.vertexAttribPointer(aDir, 3, gl.FLOAT, false, 32, 0); }
        if (aColor >= 0) { gl.enableVertexAttribArray(aColor); gl.vertexAttribPointer(aColor, 3, gl.FLOAT, false, 32, 12); }
        if (aSize >= 0) { gl.enableVertexAttribArray(aSize); gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, 32, 24); }
        if (aPhase >= 0) { gl.enableVertexAttribArray(aPhase); gl.vertexAttribPointer(aPhase, 1, gl.FLOAT, false, 32, 28); }
        gl.uniformMatrix4fv(U(progSky, "uSkyVP"), false, skyVP);
        gl.uniform1f(U(progSky, "uTime"), time);
        gl.uniform1f(U(progSky, "uPointScale"), dpr * clamp(cssH / 760, 0.95, 1.85));
        gl.drawArrays(gl.POINTS, 0, starCount);
        disableAttribs(progSky, ["aDir", "aColor", "aSize", "aPhase"]);

        /* 2. Halo de la estrella ------------------------------------------ */
        var starClipX = viewProj[12];
        var starClipY = viewProj[13];
        var starClipW = viewProj[15];
        if (starClipW > 0.15) {
          var ndcX = starClipX / starClipW;
          var ndcY = starClipY / starClipW;
          var haloR = (projMat[5] * STAR_RADIUS * 3.4) / starClipW;
          var haloIntensity = clamp(1.16 - dist / (engine.systemDistance() * 2.6), 0.68, 0.98);
          gl.disable(gl.DEPTH_TEST);
          gl.useProgram(progHalo.p);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
          var aCorner = A(progHalo, "aCorner");
          if (aCorner >= 0) {
            gl.enableVertexAttribArray(aCorner);
            gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, 0, 0);
          }
          gl.uniform2f(U(progHalo, "uCenter"), ndcX, ndcY);
          gl.uniform2f(U(progHalo, "uSize"), haloR / aspect, haloR);
          gl.uniform1f(U(progHalo, "uTime"), time);
          gl.uniform1f(U(progHalo, "uIntensity"), haloIntensity);
          gl.uniform3f(U(progHalo, "uHaloA"), haloA[0], haloA[1], haloA[2]);
          gl.uniform3f(U(progHalo, "uHaloB"), haloB[0], haloB[1], haloB[2]);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          if (aCorner >= 0) gl.disableVertexAttribArray(aCorner);
        }

        /* 3. Esfera de la estrella ---------------------------------------- */
        gl.disable(gl.BLEND);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.useProgram(progSun.p);
        modelStar(modelMat, STAR_RADIUS);
        gl.uniformMatrix4fv(U(progSun, "uModel"), false, modelMat);
        gl.uniformMatrix4fv(U(progSun, "uVP"), false, viewProj);
        gl.uniform3f(U(progSun, "uCamPos"), eye[0], eye[1], eye[2]);
        gl.uniform1f(U(progSun, "uTime"), time);
        gl.uniform3f(U(progSun, "uStarDeep"), starDeep[0], starDeep[1], starDeep[2]);
        gl.uniform3f(U(progSun, "uStarMid"), starMid[0], starMid[1], starMid[2]);
        gl.uniform3f(U(progSun, "uStarHot"), starHot[0], starHot[1], starHot[2]);
        bindSphere(progSun);
        gl.drawElements(gl.TRIANGLES, sphere.count, gl.UNSIGNED_SHORT, 0);
        disableAttribs(progSun, ["aPos", "aNormal"]);

        /* 4. Órbitas ------------------------------------------------------ */
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        gl.useProgram(progOrbit.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, orbitBuf);
        var aOrbit = A(progOrbit, "aPos");
        if (aOrbit >= 0) {
          gl.enableVertexAttribArray(aOrbit);
          gl.vertexAttribPointer(aOrbit, 3, gl.FLOAT, false, 0, 0);
        }
        gl.uniformMatrix4fv(U(progOrbit, "uVP"), false, viewProj);
        var selectedIndex = -1;
        for (var oi = 0; oi < bodies.length; oi++) {
          if (bodies[oi].id === selectedId) {
            selectedIndex = oi;
            continue;
          }
          gl.uniform3f(U(progOrbit, "uColor"), orbitColors[0], orbitColors[1], orbitColors[2]);
          gl.uniform1f(U(progOrbit, "uAlpha"), 0.2);
          gl.drawArrays(gl.LINE_LOOP, oi * ORBIT_SEGMENTS, ORBIT_SEGMENTS);
        }
        if (selectedIndex >= 0) {
          gl.uniform3f(U(progOrbit, "uColor"), selectedColor[0], selectedColor[1], selectedColor[2]);
          gl.uniform1f(U(progOrbit, "uAlpha"), 0.72);
          gl.drawArrays(gl.LINE_LOOP, selectedIndex * ORBIT_SEGMENTS, ORBIT_SEGMENTS);
        }
        if (aOrbit >= 0) gl.disableVertexAttribArray(aOrbit);

        /* 5. Posiciones y proyecciones ------------------------------------ */
        lastProj[starId] = projectPoint(0, 0, 0, STAR_RADIUS, lastProj[starId] || {});
        var drawList = [];
        for (var bi = 0; bi < bodies.length; bi++) {
          var body = bodies[bi];
          var wp = worldPosition(body, simTime);
          lastProj[body.id] = projectPoint(wp[0], wp[1], wp[2], body.radius, lastProj[body.id] || {});
          var dx = wp[0] - eye[0], dy = wp[1] - eye[1], dz = wp[2] - eye[2];
          drawList.push({ b: body, x: wp[0], y: wp[1], z: wp[2], d: dx * dx + dy * dy + dz * dz });
        }
        drawList.sort(function (a, b) {
          return b.d - a.d;
        });

        /* 6. Planetas y anillos ------------------------------------------- */
        for (var di = 0; di < drawList.length; di++) {
          var it = drawList[di];
          var bb = it.b;
          var progBody = bb.typeNum === 4 ? progAdrian : (bb.typeNum === 5 ? progErid : progPlanet);
          gl.disable(gl.BLEND);
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(true);
          gl.useProgram(progBody.p);
          modelSphere(modelMat, it.x, it.y, it.z, bb.tilt, time * bb.spin + bb.seed * 3.0, bb.radius);
          gl.uniformMatrix4fv(U(progBody, "uModel"), false, modelMat);
          gl.uniformMatrix4fv(U(progBody, "uVP"), false, viewProj);
          gl.uniform3f(U(progBody, "uCamPos"), eye[0], eye[1], eye[2]);
          gl.uniform3f(U(progBody, "uColA"), bb.colA[0], bb.colA[1], bb.colA[2]);
          gl.uniform3f(U(progBody, "uColB"), bb.colB[0], bb.colB[1], bb.colB[2]);
          gl.uniform3f(U(progBody, "uColC"), bb.colC[0], bb.colC[1], bb.colC[2]);
          gl.uniform3f(U(progBody, "uAtmo"), bb.atmo[0], bb.atmo[1], bb.atmo[2]);
          gl.uniform1f(U(progBody, "uType"), bb.typeNum);
          gl.uniform1f(U(progBody, "uSeed"), bb.seed);
          gl.uniform1f(U(progBody, "uTime"), time);
          gl.uniform1f(U(progBody, "uAtmoStr"), bb.atmoStr);
          bindSphere(progBody);
          gl.drawElements(gl.TRIANGLES, sphere.count, gl.UNSIGNED_SHORT, 0);
          disableAttribs(progBody, ["aPos", "aNormal"]);

          if (bb.eridRings) {
            gl.enable(gl.BLEND);
            gl.depthMask(false);

            /* Halo azul aditivo alrededor del sistema de anillos */
            gl.blendFunc(gl.ONE, gl.ONE);
            gl.useProgram(progEglow.p);
            modelSphere(modelMat, it.x, it.y, it.z, bb.tilt, time * bb.ringSpin * 0.45 + bb.seed * 1.3, bb.radius * ERID_GLOW_SCALE);
            gl.uniformMatrix4fv(U(progEglow, "uModel"), false, modelMat);
            gl.uniformMatrix4fv(U(progEglow, "uVP"), false, viewProj);
            gl.uniform1f(U(progEglow, "uSeed"), bb.seed * 1.4 + 0.7);
            gl.uniform1f(U(progEglow, "uOpacity"), bb.glowOpacity);
            gl.bindBuffer(gl.ARRAY_BUFFER, eridGlowMesh.pos);
            var aEglow = A(progEglow, "aPos");
            if (aEglow >= 0) {
              gl.enableVertexAttribArray(aEglow);
              gl.vertexAttribPointer(aEglow, 3, gl.FLOAT, false, 0, 0);
            }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eridGlowMesh.idx);
            gl.drawElements(gl.TRIANGLES, eridGlowMesh.count, gl.UNSIGNED_SHORT, 0);
            if (aEglow >= 0) gl.disableVertexAttribArray(aEglow);

            /* Bandas densas de hielo, carbón y ámbar */
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.useProgram(progEring.p);
            modelSphere(modelMat, it.x, it.y, it.z, bb.tilt, time * bb.ringSpin, bb.radius * ERID_RING_SCALE);
            gl.uniformMatrix4fv(U(progEring, "uModel"), false, modelMat);
            gl.uniformMatrix4fv(U(progEring, "uVP"), false, viewProj);
            gl.uniform3f(U(progEring, "uCamPos"), eye[0], eye[1], eye[2]);
            gl.uniform1f(U(progEring, "uSeed"), bb.seed * 1.7 + 0.9);
            gl.uniform1f(U(progEring, "uOpacity"), bb.ringOpacity);
            gl.bindBuffer(gl.ARRAY_BUFFER, eridRingMesh.pos);
            var aEring = A(progEring, "aPos");
            if (aEring >= 0) {
              gl.enableVertexAttribArray(aEring);
              gl.vertexAttribPointer(aEring, 3, gl.FLOAT, false, 0, 0);
            }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eridRingMesh.idx);
            gl.drawElements(gl.TRIANGLES, eridRingMesh.count, gl.UNSIGNED_SHORT, 0);
            if (aEring >= 0) gl.disableVertexAttribArray(aEring);

            gl.depthMask(true);
            gl.disable(gl.BLEND);
          } else if (bb.ring && bb.ringOuter > 0) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(false);
            gl.useProgram(progRing.p);
            modelSphere(modelMat, it.x, it.y, it.z, bb.tilt, time * bb.ringSpin, bb.radius * bb.ringOuter);
            gl.uniformMatrix4fv(U(progRing, "uModel"), false, modelMat);
            gl.uniformMatrix4fv(U(progRing, "uVP"), false, viewProj);
            gl.uniform3f(U(progRing, "uColA"), bb.ringA[0], bb.ringA[1], bb.ringA[2]);
            gl.uniform3f(U(progRing, "uColB"), bb.ringB[0], bb.ringB[1], bb.ringB[2]);
            gl.uniform1f(U(progRing, "uSeed"), bb.seed * 1.7 + 0.4);
            gl.uniform1f(U(progRing, "uOpacity"), bb.ringOpacity);
            gl.bindBuffer(gl.ARRAY_BUFFER, ringMesh.pos);
            var aRing = A(progRing, "aPos");
            if (aRing >= 0) {
              gl.enableVertexAttribArray(aRing);
              gl.vertexAttribPointer(aRing, 3, gl.FLOAT, false, 0, 0);
            }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ringMesh.idx);
            gl.drawElements(gl.TRIANGLES, ringMesh.count, gl.UNSIGNED_SHORT, 0);
            if (aRing >= 0) gl.disableVertexAttribArray(aRing);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
        }

        /* 7. Nave en órbita alrededor de su planeta ----------------------- */
        var useBlip = !!(shipCfg && shipCfg.model === "blip" && blipGeo && blipVBO && blipIBO);
        var shipReady = useBlip || !!(shipCfg && shipGeo && shipVBO && shipIBO);
        if (shipReady) {
          var sd = shipData(simTime, time);
          if (sd) {
            var shipFocused = selectedId === shipCfg.id;
            if (shipFocused) {
              gl.depthMask(true);
              gl.clear(gl.DEPTH_BUFFER_BIT);
            }
            var sprog = useBlip ? progBlip : progShip;
            var sVbo = useBlip ? blipVBO : shipVBO;
            var sIbo = useBlip ? blipIBO : shipIBO;
            var sCount = useBlip ? blipCount : shipCount;
            makeShipMatrix(modelMat, sd, shipCfg.length);
            gl.disable(gl.BLEND);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(true);
            gl.useProgram(sprog.p);
            gl.uniformMatrix4fv(U(sprog, "uModel"), false, modelMat);
            gl.uniformMatrix4fv(U(sprog, "uVP"), false, viewProj);
            gl.uniform3f(U(sprog, "uCamPos"), eye[0], eye[1], eye[2]);
            gl.uniform1f(U(sprog, "uTime"), time);

            gl.bindBuffer(gl.ARRAY_BUFFER, sVbo);
            var stride = 48;
            var aShipPos = A(sprog, "aPos");
            var aShipNrm = A(sprog, "aNormal");
            var aShipCol = A(sprog, "aColor");
            var aShipUv = A(sprog, "aUV");
            var aShipMat = A(sprog, "aMat");
            if (aShipPos >= 0) { gl.enableVertexAttribArray(aShipPos); gl.vertexAttribPointer(aShipPos, 3, gl.FLOAT, false, stride, 0); }
            if (aShipNrm >= 0) { gl.enableVertexAttribArray(aShipNrm); gl.vertexAttribPointer(aShipNrm, 3, gl.FLOAT, false, stride, 12); }
            if (aShipCol >= 0) { gl.enableVertexAttribArray(aShipCol); gl.vertexAttribPointer(aShipCol, 3, gl.FLOAT, false, stride, 24); }
            if (aShipUv >= 0) { gl.enableVertexAttribArray(aShipUv); gl.vertexAttribPointer(aShipUv, 2, gl.FLOAT, false, stride, 36); }
            if (aShipMat >= 0) { gl.enableVertexAttribArray(aShipMat); gl.vertexAttribPointer(aShipMat, 1, gl.FLOAT, false, stride, 44); }
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sIbo);
            gl.drawElements(gl.TRIANGLES, sCount, gl.UNSIGNED_SHORT, 0);
            disableAttribs(sprog, ["aPos", "aNormal", "aColor", "aUV", "aMat"]);

            var shipProj = projectPoint(sd.pos[0], sd.pos[1], sd.pos[2], shipCfg.length * 0.36, lastProj[shipCfg.id] || {});
            shipProj.occluded = false;
            var planetProj = lastProj[shipCfg.planetId];
            if (!shipFocused && shipProj.visible && planetProj && planetProj.visible) {
              var odx = shipProj.x - planetProj.x;
              var ody = shipProj.y - planetProj.y;
              var occlR = planetProj.radius * 0.94;
              if (odx * odx + ody * ody < occlR * occlR && shipProj.depth > planetProj.depth + 0.03) {
                shipProj.visible = false;
                shipProj.occluded = true;
              }
            }
            lastProj[shipCfg.id] = shipProj;
          }
        }

        /* 8. Línea Petrova: río de plasma y enjambre de Astrophage -------- */
        var petAmt = typeof s.petrova === "number" ? s.petrova : 0;
        if (petAmt > 0.002) {
          var pPlanet = engine.getBody("adrian");
          if (pPlanet) {
            var pPos = worldPosition(pPlanet, simTime);
            var pDist = Math.sqrt(pPos[0] * pPos[0] + pPos[2] * pPos[2]) || 1;
            var pDir = [pPos[0] / pDist, 0, pPos[2] / pDist];
            var pSide = [-pDir[2], 0, pDir[0]];
            var pEndR = Math.max(2.4, pDist - 0.55);
            var pBend = 0.62;
            var pLift = 0.64;
            var focalPx = projMat[5] * 0.5 * cssH * dpr;
            var maxPoint = Math.min(pointSizeMax, 68 * dpr);

            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE);
            gl.enable(gl.DEPTH_TEST);
            gl.depthMask(false);

            /* Ribón en tres capas aditivas */
            gl.useProgram(progPRib.p);
            gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuf);
            var aRU = A(progPRib, "aU");
            var aRV = A(progPRib, "aV");
            if (aRU >= 0) { gl.enableVertexAttribArray(aRU); gl.vertexAttribPointer(aRU, 1, gl.FLOAT, false, 8, 0); }
            if (aRV >= 0) { gl.enableVertexAttribArray(aRV); gl.vertexAttribPointer(aRV, 1, gl.FLOAT, false, 8, 4); }
            gl.uniformMatrix4fv(U(progPRib, "uVP"), false, viewProj);
            gl.uniform3f(U(progPRib, "uCamPos"), eye[0], eye[1], eye[2]);
            gl.uniform3f(U(progPRib, "uDir"), pDir[0], pDir[1], pDir[2]);
            gl.uniform3f(U(progPRib, "uSide"), pSide[0], pSide[1], pSide[2]);
            gl.uniform1f(U(progPRib, "uEndR"), pEndR);
            gl.uniform1f(U(progPRib, "uBend"), pBend);
            gl.uniform1f(U(progPRib, "uLift"), pLift);
            gl.uniform1f(U(progPRib, "uTime"), time);
            gl.uniform1f(U(progPRib, "uIntensity"), petAmt);
            gl.uniform3f(U(progPRib, "uColA"), 0.30, 0.012, 0.035);
            gl.uniform3f(U(progPRib, "uColB"), 0.98, 0.16, 0.32);
            gl.uniform3f(U(progPRib, "uColC"), 1.0, 0.92, 0.95);
            for (var pl = 0; pl < 3; pl++) {
              gl.uniform1f(U(progPRib, "uWidth"), petrovaUniLayers[pl]);
              gl.uniform1f(U(progPRib, "uLayer"), pl);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, (petrovaSeg + 1) * 2);
            }
            disableAttribs(progPRib, ["aU", "aV"]);

            /* Enjambre: glints, motas y bokeh */
            gl.useProgram(progPParts.p);
            gl.bindBuffer(gl.ARRAY_BUFFER, petrovaBuf);
            var aPU = A(progPParts, "aU");
            var aPO = A(progPParts, "aOffset");
            var aPP = A(progPParts, "aParams");
            var aPK = A(progPParts, "aKind");
            if (aPU >= 0) { gl.enableVertexAttribArray(aPU); gl.vertexAttribPointer(aPU, 1, gl.FLOAT, false, 32, 0); }
            if (aPO >= 0) { gl.enableVertexAttribArray(aPO); gl.vertexAttribPointer(aPO, 3, gl.FLOAT, false, 32, 4); }
            if (aPP >= 0) { gl.enableVertexAttribArray(aPP); gl.vertexAttribPointer(aPP, 3, gl.FLOAT, false, 32, 16); }
            if (aPK >= 0) { gl.enableVertexAttribArray(aPK); gl.vertexAttribPointer(aPK, 1, gl.FLOAT, false, 32, 28); }
            gl.uniformMatrix4fv(U(progPParts, "uVP"), false, viewProj);
            gl.uniform3f(U(progPParts, "uCamPos"), eye[0], eye[1], eye[2]);
            gl.uniform3f(U(progPParts, "uDir"), pDir[0], pDir[1], pDir[2]);
            gl.uniform3f(U(progPParts, "uSide"), pSide[0], pSide[1], pSide[2]);
            gl.uniform3f(U(progPParts, "uPlanetPos"), pPos[0], pPos[1], pPos[2]);
            gl.uniform1f(U(progPParts, "uEndR"), pEndR);
            gl.uniform1f(U(progPParts, "uBend"), pBend);
            gl.uniform1f(U(progPParts, "uLift"), pLift);
            gl.uniform1f(U(progPParts, "uTime"), time);
            gl.uniform1f(U(progPParts, "uFocalPx"), focalPx);
            gl.uniform1f(U(progPParts, "uMaxPoint"), maxPoint);
            gl.uniform1f(U(progPParts, "uIntensity"), petAmt);
            gl.drawArrays(gl.POINTS, 0, petrovaCount);
            disableAttribs(progPParts, ["aU", "aOffset", "aParams", "aKind"]);

            gl.depthMask(true);
            gl.disable(gl.BLEND);
          }
        }
      }
    };

    engine.resize(1, 1, 1);
    return engine;
  }

  window.HMEngine = { create: create };
})();
