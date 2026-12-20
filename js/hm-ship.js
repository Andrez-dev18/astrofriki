(function () {
  "use strict";

  /* Geometría procedural de la Hail Mary (configuración de crucero).
     Eje local X: morro (+X) a motores (-X). Y: alas/paneles. Z: lateral.
     Cada vértice: posición(3), normal(3), color(3), uv(2), material(1). */

  var TAU = Math.PI * 2;

  var COL = {
    hull: [0.86, 0.87, 0.85],
    hull2: [0.72, 0.745, 0.755],
    shade: [0.56, 0.60, 0.645],
    metal: [0.34, 0.37, 0.41],
    dark: [0.065, 0.075, 0.095],
    gold: [0.80, 0.62, 0.24],
    panel: [0.055, 0.095, 0.145],
    frame: [0.23, 0.27, 0.32],
    glow: [1.0, 0.52, 0.16]
  };

  function norm(v) {
    var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  function buildGeometry(lowPower) {
    var verts = [];
    var indices = [];
    var tankSeg = lowPower ? 14 : 22;
    var hubSeg = lowPower ? 18 : 28;
    var detailSeg = lowPower ? 10 : 16;

    function vert(x, y, z, nx, ny, nz, c, u, v, mat) {
      verts.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], u, v, mat);
      return verts.length / 12 - 1;
    }

    function discX(x, cy, cz, r, facing, col, mat, seg) {
      var center = vert(x, cy, cz, facing, 0, 0, col, 0.5, 0.5, mat);
      var ring = [];
      for (var i = 0; i < seg; i++) {
        var a = (i / seg) * TAU;
        ring.push(vert(x, cy + Math.cos(a) * r, cz + Math.sin(a) * r, facing, 0, 0, col, i / seg, 1, mat));
      }
      for (var j = 0; j < seg; j++) {
        var n = (j + 1) % seg;
        if (facing > 0) indices.push(center, ring[j], ring[n]);
        else indices.push(center, ring[n], ring[j]);
      }
    }

    function cylinderX(x0, x1, r0, r1, cy, cz, seg, col, mat, cap0, cap1, capCol) {
      var slope = (r1 - r0) / (x1 - x0);
      var i;
      for (i = 0; i < seg; i++) {
        var a0 = (i / seg) * TAU;
        var a1 = ((i + 1) / seg) * TAU;
        var c0 = Math.cos(a0), s0 = Math.sin(a0);
        var c1 = Math.cos(a1), s1 = Math.sin(a1);
        var n0 = norm([-slope, c0, s0]);
        var n1 = norm([-slope, c1, s1]);
        var v0 = vert(x0, cy + c0 * r0, cz + s0 * r0, n0[0], n0[1], n0[2], col, i / seg, 0, mat);
        var v1 = vert(x0, cy + c1 * r0, cz + s1 * r0, n1[0], n1[1], n1[2], col, (i + 1) / seg, 0, mat);
        var v2 = vert(x1, cy + c1 * r1, cz + s1 * r1, n1[0], n1[1], n1[2], col, (i + 1) / seg, 1, mat);
        var v3 = vert(x1, cy + c0 * r1, cz + s0 * r1, n0[0], n0[1], n0[2], col, i / seg, 1, mat);
        indices.push(v0, v1, v2, v0, v2, v3);
      }
      if (cap0) discX(x0, cy, cz, r0, -1, capCol || col, mat, seg);
      if (cap1) discX(x1, cy, cz, r1, 1, capCol || col, mat, seg);
    }

    function box(cx, cy, cz, sx, sy, sz, col, mat, uvScale) {
      var x0 = cx - sx / 2, x1 = cx + sx / 2;
      var y0 = cy - sy / 2, y1 = cy + sy / 2;
      var z0 = cz - sz / 2, z1 = cz + sz / 2;
      var us = uvScale || 1;

      function face(p, n, w, h) {
        var a = vert(p[0][0], p[0][1], p[0][2], n[0], n[1], n[2], col, 0, 0, mat);
        var b = vert(p[1][0], p[1][1], p[1][2], n[0], n[1], n[2], col, w * us, 0, mat);
        var c = vert(p[2][0], p[2][1], p[2][2], n[0], n[1], n[2], col, w * us, h * us, mat);
        var d = vert(p[3][0], p[3][1], p[3][2], n[0], n[1], n[2], col, 0, h * us, mat);
        indices.push(a, b, c, a, c, d);
      }

      // +X / -X
      face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], sz, sy);
      face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], sz, sy);
      // +Y / -Y
      face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], sx, sz);
      face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], sx, sz);
      // +Z / -Z
      face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], sx, sy);
      face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], sx, sy);
    }

    /* ------------------------------------------------------------------ */
    /* Módulo tripulado y columna central                                  */
    /* ------------------------------------------------------------------ */

    // Columna trasera y adaptador
    cylinderX(-0.34, -0.06, 0.034, 0.034, 0, 0, detailSeg, COL.shade, 0, false, false);
    cylinderX(-0.19, -0.165, 0.039, 0.039, 0, 0, detailSeg, COL.gold, 2, true, true);
    cylinderX(-0.36, -0.26, 0.062, 0.048, 0, 0, detailSeg, COL.dark, 0, true, true);

    // Sección de máquinas expuesta
    cylinderX(-0.06, 0.075, 0.044, 0.044, 0, 0, detailSeg, COL.metal, 0, true, true);
    cylinderX(-0.06, -0.045, 0.050, 0.050, 0, 0, detailSeg, COL.dark, 0, true, true);
    cylinderX(0.060, 0.075, 0.050, 0.050, 0, 0, detailSeg, COL.gold, 2, true, true);
    for (var g = 0; g < 6; g++) {
      var ga = (g / 6) * TAU + 0.3;
      var gy = Math.cos(ga) * 0.048;
      var gz = Math.sin(ga) * 0.048;
      box(0.008, gy, gz, 0.085, 0.026, 0.030, g % 2 ? COL.hull2 : COL.metal, 0, 1.6);
    }
    // Cajas de aviónica y depósitos pequeños
    box(0.018, 0.056, 0.022, 0.060, 0.020, 0.032, COL.hull2, 0, 2.2);
    box(0.018, -0.052, -0.02, 0.048, 0.018, 0.036, COL.metal, 0, 2.0);
    box(-0.10, 0.0, 0.044, 0.10, 0.026, 0.026, COL.hull2, 0, 2.0);

    // Módulo habitable blanco
    cylinderX(0.075, 0.315, 0.037, 0.037, 0, 0, detailSeg, COL.hull, 0, true, false);
    cylinderX(0.145, 0.168, 0.039, 0.039, 0, 0, detailSeg, COL.gold, 2, true, true);
    cylinderX(0.300, 0.318, 0.040, 0.040, 0, 0, detailSeg, COL.gold, 2, true, true);
    cylinderX(0.215, 0.235, 0.039, 0.039, 0, 0, detailSeg, COL.dark, 0, true, true);
    box(0.095, 0.040, 0.0, 0.040, 0.016, 0.030, COL.dark, 0, 2.0);

    // Morro cónico y antena
    cylinderX(0.315, 0.39, 0.034, 0.024, 0, 0, detailSeg, COL.hull, 0, false, false);
    cylinderX(0.39, 0.505, 0.024, 0.006, 0, 0, detailSeg, COL.hull2, 0, false, false);
    cylinderX(0.505, 0.555, 0.004, 0.002, 0, 0, 6, COL.metal, 2, false, false);
    box(0.345, 0.0, 0.036, 0.030, 0.030, 0.020, COL.metal, 0, 1.5);

    /* ------------------------------------------------------------------ */
    /* Tres grandes depósitos de astrofago en triángulo                    */
    /* ------------------------------------------------------------------ */

    var tankAngles = [Math.PI / 2, Math.PI / 2 + TAU / 3, Math.PI / 2 + (2 * TAU) / 3];
    var orbitR = 0.116;

    for (var t = 0; t < tankAngles.length; t++) {
      var ty = Math.cos(tankAngles[t]) * orbitR;
      var tz = Math.sin(tankAngles[t]) * orbitR;
      var tr = 0.057;

      // Cuerpo principal del depósito
      cylinderX(-0.405, 0.085, tr, tr, ty, tz, tankSeg, COL.hull, 0, true, false);
      // Morro cónico del depósito
      cylinderX(0.085, 0.235, tr, 0.013, ty, tz, tankSeg, COL.hull, 0, false, true);
      cylinderX(0.082, 0.095, tr + 0.003, tr + 0.003, ty, tz, tankSeg, COL.dark, 0, true, true);
      // Bandas térmicas oscuras
      cylinderX(-0.26, -0.20, tr + 0.002, tr + 0.002, ty, tz, tankSeg, COL.dark, 0, true, true);
      cylinderX(-0.075, -0.045, tr + 0.002, tr + 0.002, ty, tz, tankSeg, COL.dark, 0, true, true);
      // Anillos dorados
      cylinderX(0.045, 0.064, tr + 0.0035, tr + 0.0035, ty, tz, tankSeg, COL.gold, 2, true, true);
      cylinderX(-0.385, -0.368, tr + 0.003, tr + 0.003, ty, tz, tankSeg, COL.gold, 2, true, true);
      // Pequeñas cajas de servicio
      box(-0.14, ty + tr * 0.98, tz, 0.055, 0.018, 0.04, COL.hull2, 0, 2.0);
      box(-0.33, ty + tr * 0.9, tz + tr * 0.44, 0.04, 0.02, 0.035, COL.metal, 0, 1.5);

      // Boquilla del motor y resplandor interior
      cylinderX(-0.455, -0.405, 0.058, 0.040, ty, tz, tankSeg, COL.metal, 0, false, false);
      cylinderX(-0.475, -0.455, 0.041, 0.047, ty, tz, tankSeg, COL.dark, 0, true, false, COL.dark);
      discX(-0.468, ty, tz, 0.033, -1, COL.glow, 3, detailSeg);
    }

    // Cono/hub trasero que une los depósitos
    cylinderX(-0.425, -0.315, 0.168, 0.086, 0, 0, hubSeg, COL.shade, 0, true, true, COL.hull2);
    cylinderX(-0.438, -0.422, 0.171, 0.169, 0, 0, hubSeg, COL.gold, 2, true, true);
    cylinderX(-0.34, -0.325, 0.14, 0.14, 0, 0, hubSeg, COL.dark, 0, true, true);

    /* ------------------------------------------------------------------ */
    /* Grandes paneles laterales (radiadores / colectores)                 */
    /* ------------------------------------------------------------------ */

    var panelX0 = -0.635, panelX1 = -0.125;
    var panelY0 = 0.205, panelY1 = 0.565;
    var panelCx = (panelX0 + panelX1) / 2;
    var panelCy = (panelY0 + panelY1) / 2;
    var panelSx = panelX1 - panelX0;
    var panelSy = panelY1 - panelY0;

    for (var side = -1; side <= 1; side += 2) {
      var py = side * panelCy;
      // Panel principal
      box(panelCx, py, 0.0, panelSx, panelSy, 0.010, COL.panel, 1, 1.0);
      // Larguero central y marco estructural
      box(panelCx, py, 0.0, 0.032, panelSy + 0.030, 0.022, COL.frame, 2, 1.0);
      box(panelCx, side * (panelY1 + 0.008), 0.0, panelSx + 0.020, 0.018, 0.024, COL.frame, 2, 1.0);
      // Travesaños
      for (var b = 0; b < 4; b++) {
        var bx = panelX0 + ((b + 0.5) / 4) * panelSx;
        box(bx, py, 0.0, 0.014, panelSy, 0.018, COL.frame, 2, 1.0);
      }
      // Soportes hacia el hub
      box(-0.36, side * 0.235, 0.0, 0.078, 0.048, 0.030, COL.metal, 2, 1.0);
      box(-0.30, side * 0.12, 0.0, 0.030, 0.13, 0.024, COL.frame, 2, 1.0);
    }

    return {
      data: new Float32Array(verts),
      indices: new Uint16Array(indices),
      count: indices.length
    };
  }

  /* ------------------------------------------------------------------ */
  /* Blip-A: nave eridiana de Rocky                                      */
  /* ------------------------------------------------------------------ */

  function buildBlipGeometry(lowPower) {
    var verts = [];
    var indices = [];
    var seg = lowPower ? 6 : 8;

    var C = {
      hull: [0.37, 0.40, 0.44],
      light: [0.52, 0.55, 0.59],
      mid: [0.28, 0.31, 0.35],
      dark: [0.15, 0.17, 0.20],
      deep: [0.085, 0.095, 0.115],
      ring: [0.46, 0.41, 0.34],
      bronze: [0.42, 0.32, 0.20]
    };

    function vert(x, y, z, nx, ny, nz, c, mat) {
      verts.push(x, y, z, nx, ny, nz, c[0], c[1], c[2], 0, 0, mat);
      return verts.length / 12 - 1;
    }

    function prismXY(points, z0, z1, col, mat, topCol) {
      var pts = points.slice();
      var area = 0;
      var i;
      for (i = 0; i < pts.length; i++) {
        var a = pts[i];
        var b = pts[(i + 1) % pts.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (area < 0) pts.reverse();
      var n = pts.length;
      var top = topCol || col;

      // Tapas superior e inferior
      var cTop = vert(pts[0][0], pts[0][1], z1, 0, 0, 1, top, mat);
      var cBot = vert(pts[0][0], pts[0][1], z0, 0, 0, -1, top, mat);
      var j;
      for (i = 1; i < n - 1; i++) {
        var t1 = vert(pts[i][0], pts[i][1], z1, 0, 0, 1, top, mat);
        var t2 = vert(pts[i + 1][0], pts[i + 1][1], z1, 0, 0, 1, top, mat);
        indices.push(cTop, t1, t2);
        var b1 = vert(pts[i][0], pts[i][1], z0, 0, 0, -1, col, mat);
        var b2 = vert(pts[i + 1][0], pts[i + 1][1], z0, 0, 0, -1, col, mat);
        indices.push(cBot, b2, b1);
      }

      // Laterales
      for (i = 0; i < n; i++) {
        var p = pts[i];
        var q = pts[(i + 1) % n];
        var dx = q[0] - p[0];
        var dy = q[1] - p[1];
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        var nx = dy / len;
        var ny = -dx / len;
        var v0 = vert(p[0], p[1], z0, nx, ny, 0, col, mat);
        var v1 = vert(q[0], q[1], z0, nx, ny, 0, col, mat);
        var v2 = vert(q[0], q[1], z1, nx, ny, 0, col, mat);
        var v3 = vert(p[0], p[1], z1, nx, ny, 0, col, mat);
        indices.push(v0, v1, v2, v0, v2, v3);
      }
    }

    function slab(points, half, col, topCol) {
      prismXY(points, -half, half, col, 0, topCol || col);
      return points;
    }

    function plate(points, zBase, thickness, col, dir) {
      var z0 = dir > 0 ? zBase : -zBase - thickness;
      var z1 = z0 + thickness;
      prismXY(points, z0, z1, col, 0, col);
    }

    function ngon(cx, cy, r, sides) {
      var pts = [];
      for (var i = 0; i < sides; i++) {
        var a = (i / sides) * TAU + Math.PI / sides;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      return pts;
    }

    function port(cx, cy, zBase, dir, r) {
      var outer = ngon(cx, cy, r, seg);
      var inner = ngon(cx, cy, r * 0.56, seg);
      prismXY(outer, Math.min(dir * zBase, dir * (zBase + 0.012)), Math.max(dir * zBase, dir * (zBase + 0.012)), C.light, 0, C.light);
      if (dir > 0) {
        prismXY(inner, zBase + 0.012, zBase + 0.016, C.dark, 0, C.dark);
      } else {
        prismXY(inner, -zBase - 0.016, -zBase - 0.012, C.dark, 0, C.dark);
      }
    }

    function cylinderX(x0, x1, r0, r1, cy, cz, sides, col, mat) {
      var slope = (r1 - r0) / (x1 - x0);
      var i;
      for (i = 0; i < sides; i++) {
        var a0 = (i / sides) * TAU;
        var a1 = ((i + 1) / sides) * TAU;
        var c0 = Math.cos(a0), s0 = Math.sin(a0);
        var c1 = Math.cos(a1), s1 = Math.sin(a1);
        var n0 = norm([-slope, c0, s0]);
        var n1 = norm([-slope, c1, s1]);
        var v0 = vert(x0, cy + c0 * r0, cz + s0 * r0, n0[0], n0[1], n0[2], col, mat);
        var v1 = vert(x0, cy + c1 * r0, cz + s1 * r0, n1[0], n1[1], n1[2], col, mat);
        var v2 = vert(x1, cy + c1 * r1, cz + s1 * r1, n1[0], n1[1], n1[2], col, mat);
        var v3 = vert(x1, cy + c0 * r1, cz + s0 * r1, n0[0], n0[1], n0[2], col, mat);
        indices.push(v0, v1, v2, v0, v2, v3);
      }
      // Tapa frontal (la trasera queda oculta dentro del cuerpo)
      var center = vert(x1, cy, cz, 1, 0, 0, col, mat);
      var prev = null;
      var first = null;
      for (i = 0; i <= sides; i++) {
        var a = (i / sides) * TAU;
        var p = vert(x1, cy + Math.cos(a) * r1, cz + Math.sin(a) * r1, 1, 0, 0, col, mat);
        if (i === 0) first = p;
        if (prev !== null) indices.push(center, p, prev);
        prev = p;
      }
      void first;
    }

    /* Cuerpo central blindado ------------------------------------------ */

    slab([[-0.17, -0.10], [-0.04, -0.155], [0.10, -0.15], [0.20, -0.075], [0.20, 0.075], [0.10, 0.15], [-0.04, 0.155], [-0.17, 0.10]], 0.060, C.hull, C.hull);
    plate([[-0.12, -0.085], [-0.02, -0.128], [0.09, -0.118], [0.16, -0.06], [0.16, 0.06], [0.09, 0.118], [-0.02, 0.128], [-0.12, 0.085]], 0.060, 0.014, C.light, 1);
    plate([[-0.12, -0.085], [-0.02, -0.128], [0.09, -0.118], [0.16, -0.06], [0.16, 0.06], [0.09, 0.118], [-0.02, 0.128], [-0.12, 0.085]], 0.060, 0.014, C.light, -1);
    plate([[-0.075, -0.10], [0.02, -0.115], [0.085, -0.06], [0.085, 0.06], [0.02, 0.115], [-0.075, 0.10], [-0.11, 0.0]], 0.074, 0.012, C.mid, 1);
    plate([[-0.075, -0.10], [0.02, -0.115], [0.085, -0.06], [0.085, 0.06], [0.02, 0.115], [-0.075, 0.10], [-0.11, 0.0]], 0.074, 0.012, C.mid, -1);

    // Bloque donde se cruzan las alas
    slab([[-0.10, -0.20], [0.08, -0.20], [0.105, -0.14], [0.105, 0.14], [0.08, 0.20], [-0.10, 0.20], [-0.125, 0.14], [-0.125, -0.14]], 0.076, C.mid, C.hull);
    plate([[-0.06, -0.17], [0.055, -0.17], [0.07, -0.12], [0.07, 0.12], [0.055, 0.17], [-0.06, 0.17], [-0.085, 0.12], [-0.085, -0.12]], 0.076, 0.010, C.light, 1);
    plate([[-0.06, -0.17], [0.055, -0.17], [0.07, -0.12], [0.07, 0.12], [0.055, 0.17], [-0.06, 0.17], [-0.085, 0.12], [-0.085, -0.12]], 0.076, 0.010, C.light, -1);

    // Bloque trasero
    slab([[-0.25, -0.085], [-0.17, -0.11], [-0.17, 0.11], [-0.25, 0.085]], 0.050, C.dark, C.mid);
    slab([[-0.34, -0.060], [-0.25, -0.092], [-0.17, -0.095], [-0.17, 0.095], [-0.25, 0.092], [-0.34, 0.060]], 0.046, C.hull, C.hull);
    plate([[-0.30, -0.045], [-0.23, -0.070], [-0.18, -0.075], [-0.18, 0.075], [-0.23, 0.070], [-0.30, 0.045]], 0.046, 0.012, C.light, 1);
    plate([[-0.30, -0.045], [-0.23, -0.070], [-0.18, -0.075], [-0.18, 0.075], [-0.23, 0.070], [-0.30, 0.045]], 0.046, 0.012, C.light, -1);

    /* Brazos gemelos delanteros ---------------------------------------- */

    // Brazo superior (más grueso y largo)
    slab([[0.0, 0.035], [0.50, 0.035], [0.56, 0.060], [0.56, 0.100], [0.50, 0.125], [0.0, 0.125]], 0.046, C.hull, C.hull);
    plate([[0.075, 0.054], [0.43, 0.052], [0.465, 0.062], [0.465, 0.100], [0.43, 0.106], [0.075, 0.108]], 0.046, 0.014, C.light, 1);
    plate([[0.075, 0.054], [0.43, 0.052], [0.465, 0.062], [0.465, 0.100], [0.43, 0.106], [0.075, 0.108]], 0.046, 0.014, C.light, -1);
    slab([[0.49, 0.058], [0.56, 0.060], [0.585, 0.070], [0.585, 0.090], [0.56, 0.100], [0.49, 0.102]], 0.036, C.mid, C.light);
    plate([[0.18, 0.062], [0.34, 0.060], [0.365, 0.070], [0.365, 0.094], [0.34, 0.100], [0.18, 0.102]], 0.060, 0.010, C.mid, 1);
    plate([[0.18, 0.062], [0.34, 0.060], [0.365, 0.070], [0.365, 0.094], [0.34, 0.100], [0.18, 0.102]], 0.060, 0.010, C.mid, -1);

    // Brazo inferior (más fino y algo más corto)
    slab([[0.04, -0.100], [0.46, -0.100], [0.52, -0.072], [0.52, -0.050], [0.46, -0.035], [0.04, -0.035]], 0.038, C.hull, C.hull);
    plate([[0.105, -0.088], [0.405, -0.088], [0.44, -0.076], [0.44, -0.058], [0.405, -0.048], [0.105, -0.048]], 0.038, 0.014, C.light, 1);
    plate([[0.105, -0.088], [0.405, -0.088], [0.44, -0.076], [0.44, -0.058], [0.405, -0.048], [0.105, -0.048]], 0.038, 0.014, C.light, -1);
    slab([[0.45, -0.074], [0.52, -0.072], [0.555, -0.064], [0.555, -0.052], [0.52, -0.050], [0.45, -0.050]], 0.030, C.mid, C.light);
    plate([[0.20, -0.078], [0.34, -0.078], [0.36, -0.068], [0.36, -0.055], [0.34, -0.048], [0.20, -0.048]], 0.052, 0.010, C.mid, 1);
    plate([[0.20, -0.078], [0.34, -0.078], [0.36, -0.068], [0.36, -0.055], [0.34, -0.048], [0.20, -0.048]], 0.052, 0.010, C.mid, -1);

    /* Alas en cruz ------------------------------------------------------ */

    var wingHalf = 0.032;
    var ridgeBase = 0.032;
    var ridgeT = 0.016;

    // Ala superior (+Y)
    slab([[-0.12, 0.12], [0.18, 0.12], [0.20, 0.28], [-0.08, 0.30]], wingHalf, C.hull, C.hull);
    slab([[-0.06, 0.295], [0.195, 0.275], [0.16, 0.42], [-0.03, 0.435]], wingHalf, C.hull, C.hull);
    slab([[-0.01, 0.43], [0.155, 0.415], [0.105, 0.52], [0.02, 0.535]], wingHalf, C.mid, C.hull);
    slab([[0.02, 0.525], [0.10, 0.515], [0.08, 0.585], [0.015, 0.59]], wingHalf, C.mid, C.light);

    plate([[-0.105, 0.145], [0.165, 0.145], [0.175, 0.255], [-0.075, 0.27]], ridgeBase, ridgeT, C.light, 1);
    plate([[-0.105, 0.145], [0.165, 0.145], [0.175, 0.255], [-0.075, 0.27]], ridgeBase, ridgeT, C.light, -1);
    plate([[-0.035, 0.15], [0.055, 0.15], [0.045, 0.40], [-0.02, 0.405]], ridgeBase + ridgeT, 0.012, C.dark, 1);
    plate([[-0.035, 0.15], [0.055, 0.15], [0.045, 0.40], [-0.02, 0.405]], ridgeBase + ridgeT, 0.012, C.dark, -1);
    plate([[0.005, 0.415], [0.05, 0.412], [0.036, 0.515], [0.012, 0.52]], ridgeBase + ridgeT, 0.010, C.mid, 1);
    plate([[0.005, 0.415], [0.05, 0.412], [0.036, 0.515], [0.012, 0.52]], ridgeBase + ridgeT, 0.010, C.mid, -1);

    // Ala inferior (-Y)
    slab([[-0.11, -0.12], [0.155, -0.12], [0.16, -0.30], [-0.10, -0.30]], wingHalf, C.hull, C.hull);
    slab([[-0.07, -0.43], [0.14, -0.42], [0.16, -0.30], [-0.10, -0.30]], wingHalf, C.hull, C.hull);
    slab([[-0.05, -0.52], [0.09, -0.51], [0.14, -0.42], [-0.07, -0.43]], wingHalf, C.mid, C.hull);
    slab([[-0.03, -0.585], [0.04, -0.58], [0.09, -0.512], [-0.05, -0.52]], wingHalf, C.mid, C.light);

    plate([[-0.085, -0.145], [0.13, -0.145], [0.135, -0.275], [-0.075, -0.275]], ridgeBase, ridgeT, C.light, 1);
    plate([[-0.085, -0.145], [0.13, -0.145], [0.135, -0.275], [-0.075, -0.275]], ridgeBase, ridgeT, C.light, -1);
    plate([[-0.03, -0.15], [0.05, -0.15], [0.04, -0.395], [-0.02, -0.395]], ridgeBase + ridgeT, 0.012, C.dark, 1);
    plate([[-0.03, -0.15], [0.05, -0.15], [0.04, -0.395], [-0.02, -0.395]], ridgeBase + ridgeT, 0.012, C.dark, -1);
    plate([[0.0, -0.41], [0.045, -0.41], [0.03, -0.50], [0.0, -0.50]], ridgeBase + ridgeT, 0.010, C.mid, 1);
    plate([[0.0, -0.41], [0.045, -0.41], [0.03, -0.50], [0.0, -0.50]], ridgeBase + ridgeT, 0.010, C.mid, -1);

    /* Popa: tres pequeñas boquillas ------------------------------------- */

    var nozzles = [[0.04, 0.022], [0.04, -0.022], [-0.045, 0.0]];
    for (var nz = 0; nz < nozzles.length; nz++) {
      var ny = nozzles[nz][0];
      var nzz = nozzles[nz][1];
      cylinderX(-0.43, -0.325, 0.022, 0.024, ny, nzz, seg + 2, C.mid, 1);
      cylinderX(-0.352, -0.335, 0.028, 0.028, ny, nzz, seg + 2, C.bronze, 1);
      cylinderX(-0.445, -0.43, 0.018, 0.021, ny, nzz, seg + 2, C.deep, 1);
    }

    /* Puertos / bosses circulares --------------------------------------- */

    var wingPorts = [
      [0.035, 0.22, 0.027], [0.055, 0.35, 0.025], [0.05, 0.47, 0.022],
      [0.02, -0.22, 0.027], [0.03, -0.36, 0.025], [0.02, -0.47, 0.022]
    ];
    for (var wp = 0; wp < wingPorts.length; wp++) {
      port(wingPorts[wp][0], wingPorts[wp][1], wingHalf, 1, wingPorts[wp][2]);
      port(wingPorts[wp][0], wingPorts[wp][1], wingHalf, -1, wingPorts[wp][2]);
    }
    var bodyPorts = [[-0.06, 0.0, 0.018], [0.055, -0.03, 0.015], [0.03, 0.05, 0.013]];
    for (var bp = 0; bp < bodyPorts.length; bp++) {
      port(bodyPorts[bp][0], bodyPorts[bp][1], 0.086, 1, bodyPorts[bp][2]);
      port(bodyPorts[bp][0], bodyPorts[bp][1], 0.086, -1, bodyPorts[bp][2]);
    }
    var prongPorts = [[0.24, 0.081, 0.020], [0.31, 0.081, 0.016], [0.26, -0.068, 0.018], [0.33, -0.068, 0.015]];
    for (var pp = 0; pp < prongPorts.length; pp++) {
      port(prongPorts[pp][0], prongPorts[pp][1], pp < 2 ? 0.060 : 0.052, 1, prongPorts[pp][2]);
      port(prongPorts[pp][0], prongPorts[pp][1], pp < 2 ? 0.060 : 0.052, -1, prongPorts[pp][2]);
    }

    return {
      data: new Float32Array(verts),
      indices: new Uint16Array(indices),
      count: indices.length
    };
  }

  window.HMShip = { buildGeometry: buildGeometry, buildBlipGeometry: buildBlipGeometry };
})();
