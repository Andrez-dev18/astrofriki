(function () {
  "use strict";

  /* Motor 3D en WebGL puro (sin dependencias).
     - Estrellas reales detectadas en la foto de Hubble, con color de su halo, en un volumen 3D.
     - Render HDR (si el GPU lo permite) + bloom con color + tone mapping que preserva el tono.
     - Capa de atmósfera de color generada desde el mapa de densidad de la foto.
     - La foto vive en una capa DOM bajo el canvas; el canvas se mezcla con mix-blend-mode: screen,
       así que no hay texturas de la foto ni problemas de CORS al abrir con file://. */

  var IMG_ASPECT = 3887 / 3427; // mitad del ancho para una altura de mundo = 1
  var IMG_H_REF = 1129;
  var FOV = (45 * Math.PI) / 180;
  var TAN_HALF = Math.tan(FOV / 2);
  var FOCAL = 1 / TAN_HALF;
  var D_MIN = 0.42;
  var NEAR = 0.05;
  var FAR = 60;
  var STRIDE = 13; // floats por estrella

  function clamp(v, a, b) {
    return Math.min(b, Math.max(a, v));
  }

  function decodeBase64(b64) {
    var bin = window.atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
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

  /* ------------------------------------------------------------------ */
  /* Shaders                                                              */
  /* ------------------------------------------------------------------ */

  var STAR_VS = [
    "precision highp float;",
    "attribute vec3 aPos;",
    "attribute vec3 aColor;",
    "attribute float aSize;",
    "attribute float aBright;",
    "attribute float aPhase;",
    "attribute vec4 aExtra;", // x: giro, y: deriva, z: picos, w: tenue procedural
    "uniform mat4 uView;",
    "uniform mat4 uProj;",
    "uniform float uTime;",
    "uniform float uMorph;",
    "uniform float uSpin;",
    "uniform float uFaint;",
    "uniform float uFocal;",
    "uniform float uMaxPoint;",
    "uniform float uPreExposure;",
    "uniform vec2 uShift;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "varying float vSpike;",
    "void main() {",
    "  vec3 p = aPos;",
    "  float r = length(p.xy);",
    "  float swirl = uSpin * uMorph * aExtra.x * (1.0 + 0.55 * clamp(1.0 - r, 0.0, 1.0));",
    "  float cs = cos(swirl);",
    "  float sn = sin(swirl);",
    "  p.xy = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y);",
    "  vec2 wob = vec2(sin(uTime * 0.52 + aPhase * 31.0), cos(uTime * 0.41 + aPhase * 47.0));",
    "  p.xy += wob * aExtra.y * uMorph;",
    "  p.z *= uMorph;",
    "  vec4 eye = uView * vec4(p, 1.0);",
    "  float depth = -eye.z;",
    "  if (depth < 0.06) {",
    "    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);",
    "    gl_PointSize = 1.0;",
    "    vAlpha = 0.0;",
    "    vColor = vec3(0.0);",
    "    vSpike = 0.0;",
    "    return;",
    "  }",
    "  vec4 clip = uProj * eye;",
    "  clip.xy += uShift * clip.w;",
    "  gl_Position = clip;",
    "  float tw = 0.78 + 0.22 * sin(uTime * (0.8 + aPhase * 2.3) + aPhase * 6.2831);",
    "  float pxSize = aSize * uFocal / depth;",
    "  gl_PointSize = clamp(pxSize, 1.0, uMaxPoint);",
    "  float edgeFade = smoothstep(0.06, 0.5, depth);",
    "  float tinyFade = clamp(pxSize / 1.7, 0.0, 1.0);",
    "  float nearSoft = mix(1.0, clamp(70.0 / max(pxSize, 1.0), 0.4, 1.0), 0.55);",
    "  float alpha = aBright * tw * edgeFade * tinyFade * nearSoft * uPreExposure;",
    "  if (aExtra.w > 0.5) alpha *= uFaint;",
    "  vAlpha = alpha;",
    "  vColor = aColor;",
    "  vSpike = aExtra.z;",
    "}"
  ].join("\n");

  var STAR_FS = [
    "precision highp float;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "varying float vSpike;",
    "void main() {",
    "  vec2 uv = gl_PointCoord * 2.0 - 1.0;",
    "  float r2 = dot(uv, uv);",
    "  if (r2 > 1.0) discard;",
    "  float d = sqrt(r2);",
    "  vec3 c = vColor;",
    "  float core = exp(-r2 * 26.0);",
    "  float mid = exp(-r2 * 9.0) * 0.42;",
    "  float halo = exp(-r2 * 3.2) * 0.2;",
    "  vec3 col = c * (mid + halo) + mix(c, vec3(1.0, 0.975, 0.94), 0.6) * core * 1.35;",
    "  if (vSpike > 0.5) {",
    "    float ax = exp(-abs(uv.y) * 34.0) * exp(-abs(uv.x) * 2.5);",
    "    float ay = exp(-abs(uv.x) * 34.0) * exp(-abs(uv.y) * 2.5);",
    "    float rays = ax + ay;",
    "    float u1 = abs(uv.x - uv.y) * 0.7071;",
    "    float u2 = abs(uv.x + uv.y) * 0.7071;",
    "    float dg = (exp(-u1 * 30.0) * exp(-u2 * 6.5) + exp(-u2 * 30.0) * exp(-u1 * 6.5)) * 0.32;",
    "    col += c * (rays * 0.8 + dg * 0.55) + vec3(1.0, 0.96, 0.9) * rays * 0.28;",
    "  }",
    "  float edge = 1.0 - smoothstep(0.68, 1.0, d);",
    "  float a = vAlpha * edge;",
    "  if (a < 0.0015) discard;",
    "  gl_FragColor = vec4(col * a, a);",
    "}"
  ].join("\n");

  var ATMO_VS = [
    "precision highp float;",
    "attribute vec3 aPos;",
    "attribute vec2 aUv;",
    "uniform mat4 uView;",
    "uniform mat4 uProj;",
    "varying vec2 vUv;",
    "varying float vFade;",
    "void main() {",
    "  vec4 eye = uView * vec4(aPos, 1.0);",
    "  float depth = -eye.z;",
    "  if (depth < 0.06) {",
    "    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);",
    "    vFade = 0.0;",
    "    vUv = aUv;",
    "    return;",
    "  }",
    "  gl_Position = uProj * eye;",
    "  vUv = aUv;",
    "  vFade = smoothstep(0.06, 0.5, depth);",
    "}"
  ].join("\n");

  var ATMO_FS = [
    "precision highp float;",
    "uniform sampler2D uTex;",
    "uniform float uStrength;",
    "varying vec2 vUv;",
    "varying float vFade;",
    "void main() {",
    "  vec3 c = texture2D(uTex, vUv).rgb;",
    "  float bx = min(vUv.x, 1.0 - vUv.x);",
    "  float by = min(vUv.y, 1.0 - vUv.y);",
    "  float border = smoothstep(0.0, 0.16, min(bx, by));",
    "  float a = uStrength * vFade * border;",
    "  gl_FragColor = vec4(c * a, a);",
    "}"
  ].join("\n");

  var QUAD_VS = [
    "precision highp float;",
    "attribute vec2 aPos;",
    "varying vec2 vUv;",
    "void main() {",
    "  vUv = aPos * 0.5 + 0.5;",
    "  gl_Position = vec4(aPos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var BRIGHT_FS = [
    "precision highp float;",
    "uniform sampler2D uTex;",
    "uniform vec2 uTexel;",
    "varying vec2 vUv;",
    "void main() {",
    "  vec3 c = texture2D(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb",
    "         + texture2D(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb",
    "         + texture2D(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb",
    "         + texture2D(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb;",
    "  c *= 0.25;",
    "  float l = max(c.r, max(c.g, c.b));",
    "  float k = smoothstep(0.35, 1.3, l);",
    "  gl_FragColor = vec4(c * k, 1.0);",
    "}"
  ].join("\n");

  var BLUR_FS = [
    "precision highp float;",
    "uniform sampler2D uTex;",
    "uniform vec2 uDir;",
    "varying vec2 vUv;",
    "void main() {",
    "  vec3 sum = texture2D(uTex, vUv).rgb * 0.227027;",
    "  sum += (texture2D(uTex, vUv + uDir * 1.3846).rgb + texture2D(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;",
    "  sum += (texture2D(uTex, vUv + uDir * 3.2308).rgb + texture2D(uTex, vUv - uDir * 3.2308).rgb) * 0.070270;",
    "  gl_FragColor = vec4(sum, 1.0);",
    "}"
  ].join("\n");

  /* Cielo procedural equirectangular (Vía Láctea, polvo, nebulosas) */
  var SKYGEN_FS = [
    "precision highp float;",
    "varying vec2 vUv;",
    "float hash3(vec3 p) {",
    "  p = fract(p * vec3(0.1031, 0.1030, 0.0973));",
    "  p += dot(p, p.yzx + 33.33);",
    "  return fract((p.x + p.y) * p.z);",
    "}",
    "float vnoise(vec3 p) {",
    "  vec3 i = floor(p);",
    "  vec3 f = fract(p);",
    "  f = f * f * (3.0 - 2.0 * f);",
    "  float a = mix(hash3(i), hash3(i + vec3(1.0, 0.0, 0.0)), f.x);",
    "  float b = mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x);",
    "  float c = mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x);",
    "  float d = mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x);",
    "  return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);",
    "}",
    "float fbm(vec3 p) {",
    "  float s = 0.0;",
    "  float a = 0.5;",
    "  for (int i = 0; i < 4; i++) {",
    "    s += a * vnoise(p);",
    "    p = p * 2.03 + vec3(1.7, 9.2, 3.4);",
    "    a *= 0.5;",
    "  }",
    "  return s;",
    "}",
    "void main() {",
    "  float lon = (vUv.x - 0.5) * 6.2831853;",
    "  float lat = (vUv.y - 0.5) * 3.14159265;",
    "  float cl = cos(lat);",
    "  vec3 dir = vec3(cl * cos(lon), sin(lat), cl * sin(lon));",
    "  vec3 n = normalize(vec3(0.34, 0.78, -0.52));",
    "  float b = dot(dir, n);",
    "  float bandNarrow = exp(-b * b * 15.0);",
    "  float bandWide = exp(-b * b * 4.2);",
    "  float band = bandNarrow + 0.18 * bandWide;",
    "  vec3 gc = normalize(vec3(-0.58, 0.08, 0.81));",
    "  float bulge = pow(max(0.0, dot(dir, gc)), 7.0);",
    "  float n1 = fbm(dir * 2.6 + vec3(1.0));",
    "  float n2 = fbm(dir * 5.2 + vec3(5.0));",
    "  float dust = fbm(dir * 6.5 + vec3(11.0));",
    "  float lane = smoothstep(0.46, 0.68, n1 * 0.55 + dust * 0.45);",
    "  float dark = 0.85 * lane * smoothstep(0.08, 0.5, band);",
    "  vec3 cool = vec3(0.36, 0.48, 0.72);",
    "  vec3 warm = vec3(1.0, 0.8, 0.54);",
    "  vec3 col = mix(cool, warm, clamp(bulge * 1.6 + bandWide * 0.22 + n2 * 0.08, 0.0, 1.0));",
    "  float glow = bandNarrow * (0.35 + 0.9 * n1) + bandWide * 0.1 * (0.4 + 0.9 * n2);",
    "  glow *= 1.0 - dark;",
    "  col *= glow;",
    "  float h = fbm(dir * 3.8 + vec3(17.0));",
    "  float hii = smoothstep(0.68, 0.86, h) * bandWide;",
    "  col += vec3(0.9, 0.25, 0.5) * hii * 0.55;",
    "  float teal = smoothstep(0.7, 0.88, fbm(dir * 3.0 + vec3(23.0))) * bandWide;",
    "  col += vec3(0.14, 0.5, 0.7) * teal * 0.3;",
    "  col += warm * bulge * (0.22 + 0.78 * bulge) * 0.75 * (0.5 + 0.5 * n2);",
    "  gl_FragColor = vec4(clamp(col * 0.4, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  /* Estrellas del cielo profundo y galaxias lejanas (ligadas a la cámara) */
  var SKY_VS = [
    "precision highp float;",
    "attribute vec3 aDir;",
    "attribute vec3 aColor;",
    "attribute float aSize;",
    "attribute float aBright;",
    "attribute float aPhase;",
    "attribute vec4 aExtra;", // x picos, y forma (0 estrella, 1 galaxia), z ángulo, w elongación
    "uniform mat4 uView;",
    "uniform mat4 uProj;",
    "uniform vec3 uCamPos;",
    "uniform float uTime;",
    "uniform float uPxScale;",
    "uniform float uMaxPoint;",
    "uniform float uAlpha;",
    "uniform float uTwinkle;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "varying vec4 vExtra;",
    "varying float vPhase;",
    "void main() {",
    "  vec3 p = uCamPos + normalize(aDir) * 30.0;",
    "  gl_Position = uProj * (uView * vec4(p, 1.0));",
    "  float px = aSize * uPxScale;",
    "  gl_PointSize = clamp(px, 1.0, uMaxPoint);",
    "  float tw = 1.0;",
    "  if (aExtra.y < 0.5) {",
    "    tw = 1.0 + uTwinkle * sin(uTime * (0.7 + aPhase * 2.1) + aPhase * 6.2831);",
    "  }",
    "  float fade = clamp(px / 1.4, 0.0, 1.0);",
    "  vAlpha = aBright * tw * fade * uAlpha;",
    "  vColor = aColor;",
    "  vExtra = aExtra;",
    "  vPhase = aPhase;",
    "}"
  ].join("\n");

  var SKY_FS = [
    "precision highp float;",
    "varying vec3 vColor;",
    "varying float vAlpha;",
    "varying vec4 vExtra;",
    "varying float vPhase;",
    "void main() {",
    "  vec2 p = gl_PointCoord * 2.0 - 1.0;",
    "  float r2 = dot(p, p);",
    "  if (r2 > 1.0) discard;",
    "  vec3 col;",
    "  if (vExtra.y > 0.5) {",
    "    float ang = vExtra.z;",
    "    float c = cos(ang);",
    "    float s = sin(ang);",
    "    vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);",
    "    q.y *= mix(1.0, 2.6, clamp((vExtra.w - 1.0) / 2.0, 0.0, 1.0));",
    "    float rr = dot(q, q);",
    "    if (rr > 1.0) discard;",
    "    float halo = exp(-rr * 3.6);",
    "    float core = exp(-rr * 20.0);",
    "    float arms = 0.82 + 0.18 * sin(atan(q.y, q.x) * 2.0 + sqrt(rr) * 5.0 + vPhase * 6.2831);",
    "    col = vColor * halo * 0.9 * arms + mix(vColor, vec3(1.0, 0.94, 0.82), 0.5) * core * 1.1;",
    "    float edge = 1.0 - smoothstep(0.75, 1.0, sqrt(rr));",
    "    float a = vAlpha * 0.55 * edge;",
    "    gl_FragColor = vec4(col * a, a);",
    "    return;",
    "  }",
    "  float d = sqrt(r2);",
    "  float core = exp(-r2 * 28.0);",
    "  float mid = exp(-r2 * 9.0) * 0.45;",
    "  float halo = exp(-r2 * 3.2) * 0.22;",
    "  col = vColor * (mid + halo) + mix(vColor, vec3(1.0, 0.975, 0.94), 0.55) * core * 1.3;",
    "  if (vExtra.x > 0.5) {",
    "    float ax = exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 2.8);",
    "    float ay = exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 2.8);",
    "    float rays = ax + ay;",
    "    col += vColor * rays * 0.7 + vec3(1.0, 0.96, 0.9) * rays * 0.22;",
    "  }",
    "  float edge = 1.0 - smoothstep(0.68, 1.0, d);",
    "  float a = vAlpha * edge;",
    "  if (a < 0.0015) discard;",
    "  gl_FragColor = vec4(col * a, a);",
    "}"
  ].join("\n");

  /* Nebulosas volumétricas (billboards aditivos) */
  var CLOUD_VS = [
    "precision highp float;",
    "attribute vec3 aCenter;",
    "attribute vec3 aColor;",
    "attribute vec2 aCorner;",
    "attribute float aSize;",
    "attribute float aSeed;",
    "attribute float aOpacity;",
    "uniform mat4 uView;",
    "uniform mat4 uProj;",
    "uniform vec3 uCamPos;",
    "uniform vec3 uRight;",
    "uniform vec3 uUp;",
    "uniform float uAlpha;",
    "varying vec2 vUv;",
    "varying vec3 vColor;",
    "varying float vSeed;",
    "varying float vOpacity;",
    "void main() {",
    "  vUv = aCorner;",
    "  vColor = aColor;",
    "  vSeed = aSeed;",
    "  vec3 toCam = uCamPos - aCenter;",
    "  float dist = length(toCam);",
    "  float fadeNear = smoothstep(0.5, 1.5, dist / max(aSize, 0.001));",
    "  vOpacity = aOpacity * fadeNear * uAlpha;",
    "  vec3 wp = aCenter + (uRight * aCorner.x + uUp * aCorner.y) * aSize;",
    "  gl_Position = uProj * (uView * vec4(wp, 1.0));",
    "}"
  ].join("\n");

  var CLOUD_FS = [
    "precision highp float;",
    "varying vec2 vUv;",
    "varying vec3 vColor;",
    "varying float vSeed;",
    "varying float vOpacity;",
    "void main() {",
    "  float d = length(vUv);",
    "  if (d > 1.0) discard;",
    "  float soft = pow(1.0 - d * d, 2.2);",
    "  float wisp = 0.62 + 0.38 * sin(vUv.x * 4.6 + vSeed * 7.0) * sin(vUv.y * 4.1 + vSeed * 11.0);",
    "  float a = soft * wisp * vOpacity;",
    "  if (a < 0.001) discard;",
    "  gl_FragColor = vec4(vColor * a, a);",
    "}"
  ].join("\n");

  var COMPOSITE_FS = [
    "precision highp float;",
    "uniform sampler2D uScene;",
    "uniform sampler2D uBloom;",
    "uniform sampler2D uBloom2;",
    "uniform sampler2D uSky;",
    "uniform float uExposure;",
    "uniform float uBloomStrength;",
    "uniform float uBloom2Strength;",
    "uniform float uSaturation;",
    "uniform float uSpace;",
    "uniform float uSkyGain;",
    "uniform float uTime;",
    "uniform vec3 uCamF;",
    "uniform vec3 uCamR;",
    "uniform vec3 uCamU;",
    "uniform float uTanHalf;",
    "uniform float uAspect;",
    "uniform vec2 uRes;",
    "varying vec2 vUv;",
    "float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }",
    "vec3 spaceBg(vec2 uv) {",
    "  vec2 p = uv - 0.5;",
    "  float d = length(p * vec2(1.0, 1.15));",
    "  vec3 c = vec3(0.006, 0.008, 0.02);",
    "  c += vec3(0.014, 0.03, 0.06) * exp(-d * d * 4.5);",
    "  return c;",
    "}",
    "vec3 skyColor(vec2 uv) {",
    "  vec2 ndc = uv * 2.0 - 1.0;",
    "  vec3 dir = normalize(uCamF + uCamR * (ndc.x * uTanHalf * uAspect) + uCamU * (ndc.y * uTanHalf));",
    "  float u = atan(dir.z, dir.x) / 6.2831853 + 0.5;",
    "  float v = asin(clamp(dir.y, -1.0, 1.0)) / 3.14159265 + 0.5;",
    "  return texture2D(uSky, vec2(u, v)).rgb;",
    "}",
    "void main() {",
    "  vec3 c = texture2D(uScene, vUv).rgb;",
    "  vec3 b = texture2D(uBloom, vUv).rgb;",
    "  vec3 b2 = texture2D(uBloom2, vUv).rgb;",
    "  c = (c + b * uBloomStrength + b2 * uBloom2Strength) * uExposure;",
    "  c = 1.0 - exp(-c);",
    "  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));",
    "  c = clamp(mix(vec3(l), c, uSaturation), 0.0, 1.0);",
    "  if (uSpace > 0.001) {",
    "    vec3 sky = skyColor(vUv) * uSkyGain;",
    "    c += sky * uSpace;",
    "    float vg = smoothstep(0.42, 1.0, length((vUv - 0.5) * vec2(1.25, 1.0)) * 1.35);",
    "    c *= 1.0 - 0.18 * vg * uSpace;",
    "    float gr = hash(vUv * uRes + floor(uTime * 24.0) * vec2(17.0, 31.0)) - 0.5;",
    "    c += gr * 0.016 * uSpace;",
    "    c += spaceBg(vUv) * uSpace * 0.55;",
    "  }",
    "  c += (hash(vUv * uRes) - 0.5) / 255.0;",
    "  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  function compile(gl, type, src) {
    var sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      if (window.console && console.warn) console.warn("M30Engine shader:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    var vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (window.console && console.warn) console.warn("M30Engine link:", gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  /* ------------------------------------------------------------------ */
  /* Construcción de la población de estrellas                            */
  /* ------------------------------------------------------------------ */

  function buildStars(tier) {
    var d = window.M30_STARS_DATA;
    if (!d) return null;
    var low = tier === "low";
    var extra = low ? 12000 : 42000;
    var field = low ? 600 : 1600;
    var dust = low ? 40 : 110;
    var motes = low ? 90 : 220;
    var total = d.count + extra + field + dust + motes;
    var buf = new Float32Array(total * STRIDE);
    var o = 0;

    function put(x, y, z, r, g, b, size, bright, phase, rot, drift, spikes, faint) {
      buf[o++] = x;
      buf[o++] = y;
      buf[o++] = z;
      buf[o++] = r;
      buf[o++] = g;
      buf[o++] = b;
      buf[o++] = size;
      buf[o++] = bright;
      buf[o++] = phase;
      buf[o++] = rot;
      buf[o++] = drift;
      buf[o++] = spikes;
      buf[o++] = faint;
    }

    function boost(r, g, b, k) {
      var l = r * 0.3 + g * 0.59 + b * 0.11;
      var rr = clamp(l + (r - l) * k + 0.008, 0, 1);
      var gg = clamp(l + (g - l) * k + 0.008, 0, 1);
      var bb = clamp(l + (b - l) * k + 0.008, 0, 1);
      if (rr > bb * 1.04) {
        // tonos cálidos: dorado/ámbar más vivo
        rr = clamp(rr * 1.04 + 0.005, 0, 1);
        bb = clamp(bb * 0.9, 0, 1);
      } else if (bb > rr * 1.06) {
        // tonos fríos: azul más limpio
        bb = clamp(bb * 1.04 + 0.004, 0, 1);
      }
      return [rr, gg, bb];
    }

    var rand = mulberry32(0x4d3330);
    var halfW = IMG_ASPECT;
    var worldPerPx = 2 / IMG_H_REF;
    var stars = decodeBase64(d.stars);
    var view = new DataView(stars.buffer, stars.byteOffset, stars.byteLength);

    var i;
    var base;
    var u;
    var v;
    var sizePx;
    var mag;
    var r;
    var g;
    var b;
    var wx;
    var wy;
    var rr;
    var warm;
    var fg;
    var z;
    var rot;
    var drift;
    var spikes;
    var sizeWorld;
    var bright;
    var col;

    for (i = 0; i < d.count; i++) {
      base = i * 9;
      u = view.getUint16(base, true) / 65535;
      v = view.getUint16(base + 2, true) / 65535;
      sizePx = (stars[base + 4] / 255) * 5;
      mag = stars[base + 5] / 255;
      r = stars[base + 6] / 255;
      g = stars[base + 7] / 255;
      b = stars[base + 8] / 255;
      col = boost(r, g, b, 1.24);
      // Las estrellas blancas de la foto se reparten entre crema dorada, blanco y azul pálido
      // para que el núcleo tenga riqueza cromática también al acercarse.
      var rawMax = Math.max(r, Math.max(g, b));
      var rawMin = Math.min(r, Math.min(g, b));
      if (rawMax - rawMin < 0.07) {
        var tintRoll = rand();
        if (tintRoll < 0.47) col = boost(1.0, 0.85, 0.62, 1.2);
        else if (tintRoll < 0.72) col = boost(0.7, 0.84, 1.0, 1.2);
      }

      wx = (u - 0.5) * 2 * halfW;
      wy = (0.5 - v) * 2;
      rr = Math.sqrt(wx * wx + wy * wy);
      warm = r > b * 1.12 && r > g * 0.96;
      fg = sizePx > 3.5 && mag > 0.68 && warm && rr > 0.3;

      if (fg) {
        // Gigantes naranjas/amarillas en primer plano, delante del cúmulo.
        z = 0.6 + rand() * 0.42;
        rot = 0;
        drift = 0.0012;
        spikes = 1;
        sizeWorld = sizePx * worldPerPx * 8.6;
        bright = 0.48 + 0.4 * mag;
      } else if (rr <= 0.98) {
        // Volumen esférico del cúmulo (núcleo azul al centro, dorado alrededor).
        var q = rr / 0.98;
        var zmax = Math.sqrt(Math.max(0, 1 - q * q)) * 0.92;
        z = (rand() * 2 - 1) * zmax + (rand() - 0.5) * 0.05;
        rot = 0.45 + 0.5 * (1 - q);
        drift = 0.003 + rand() * 0.004;
        spikes = sizePx > 3.0 && mag > 0.62 ? 1 : 0;
        sizeWorld = sizePx * worldPerPx * 3.8;
        bright = 0.17 + 0.6 * mag;
      } else {
        // Halo: más plano y extendido, tonos cálidos.
        z = (rand() * 2 - 1) * 0.2;
        rot = 0.3;
        drift = 0.002 + rand() * 0.0025;
        spikes = sizePx > 3.2 && mag > 0.68 ? 1 : 0;
        sizeWorld = sizePx * worldPerPx * 3.8;
        bright = 0.15 + 0.56 * mag;
      }

      put(
        wx,
        wy,
        z,
        col[0],
        col[1],
        col[2],
        sizeWorld,
        bright,
        rand(),
        rot,
        drift,
        spikes,
        0
      );
    }

    // Mapa de densidad/color de la foto para el relleno procedural y la atmósfera.
    var grid = decodeBase64(d.grid);
    var cols = d.cols;
    var rows = d.rows;
    var cells = cols * rows;
    var cdf = new Float32Array(cells);
    var totalW = 0;
    var c;
    for (c = 0; c < cells; c++) {
      var wgt = grid[c * 4] / 255 + 0.03;
      totalW += wgt;
      cdf[c] = totalW;
    }
    for (c = 0; c < cells; c++) cdf[c] /= totalW;

    function sampleCell() {
      var t = rand();
      var lo = 0;
      var hi = cells - 1;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (cdf[mid] < t) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }

    // Paleta estelar: dorados, ámbar, crema, blancos, azul hielo y algunos rojizos.
    var PAL = [
      [1.0, 0.76, 0.4],    // oro
      [1.0, 0.64, 0.3],    // ámbar
      [1.0, 0.48, 0.27],   // naranja-rojo
      [1.0, 0.88, 0.68],   // crema
      [0.98, 0.97, 0.94],  // blanco
      [0.72, 0.84, 1.0],   // azul blanco
      [0.48, 0.72, 1.0]    // azul hielo
    ];
    // probabilidades para celdas cálidas (halo) y celdas frías (núcleo)
    var PW_WARM = [0.32, 0.16, 0.08, 0.24, 0.1, 0.08, 0.02];
    var PW_COOL = [0.17, 0.07, 0.04, 0.16, 0.22, 0.26, 0.08];

    function cellColor(cell) {
      var cr = grid[cell * 4 + 1] / 255;
      var cg = grid[cell * 4 + 2] / 255;
      var cb = grid[cell * 4 + 3] / 255;
      var cool = clamp((cb - cr) * 3.0 + 0.55, 0, 1);
      var rv = rand();
      var acc = 0;
      var pick = 0;
      for (var pi = 0; pi < PAL.length; pi++) {
        var pw = PW_WARM[pi] + (PW_COOL[pi] - PW_WARM[pi]) * cool;
        acc += pw;
        if (rv <= acc) {
          pick = pi;
          break;
        }
      }
      var pal = PAL[pick];
      // mezcla con el color de la celda para conservar la distribución espacial del color
      var mixCell = 0.22;
      var j = 0.92 + rand() * 0.16;
      return [
        clamp(pal[0] * (1 - mixCell) + cr * mixCell, 0, 1) * j,
        clamp(pal[1] * (1 - mixCell) + cg * mixCell, 0, 1) * j,
        clamp(pal[2] * (1 - mixCell) + cb * mixCell, 0, 1) * j
      ];
    }

    // Relleno procedural: volumen tenue del cúmulo muestreado de la densidad/color de la foto.
    for (i = 0; i < extra; i++) {
      var cell = sampleCell();
      var gx = cell % cols;
      var gy = (cell / cols) | 0;
      var uu = (gx + rand()) / cols;
      var vv = (gy + rand()) / rows;
      var x = (uu - 0.5) * 2 * halfW;
      var y = (0.5 - vv) * 2;
      var rr2 = Math.sqrt(x * x + y * y);
      var q2 = Math.min(1, rr2 / 1.0);
      var z2 = rr2 <= 1.0 ? Math.sqrt(Math.max(0, 1 - q2 * q2)) * 0.94 * (rand() * 2 - 1) : (rand() * 2 - 1) * 0.18;
      if (rr2 > 1.05) z2 = (rand() * 2 - 1) * 0.18;
      var colF = cellColor(cell);
      var warmF = colF[0] > colF[2] * 1.15;
      var spx = (0.55 + rand() * 1.15 + (rand() < 0.03 ? 1.2 : 0)) * (warmF ? 1.22 : 0.94);
      var brF = (0.13 + rand() * 0.28) * (warmF ? 1.42 : 0.92);
      if (rand() < 0.16) {
        spx *= 1.5;
        brF *= 1.8;
      }
      put(
        x,
        y,
        z2,
        colF[0],
        colF[1],
        colF[2],
        spx * worldPerPx * 4.0,
        brF,
        rand(),
        0.45 + 0.55 * (1 - q2) + rand() * 0.1,
        0.003 + rand() * 0.0035,
        0,
        1
      );
    }

    // Campo de estrellas de fondo lejano (se ve en la intro y en el modo 3D).
    var fieldTints = [
      [1.0, 0.86, 0.66],
      [1.0, 0.93, 0.8],
      [0.82, 0.9, 1.0],
      [0.95, 0.97, 1.0],
      [1.0, 0.74, 0.56]
    ];
    for (i = 0; i < field; i++) {
      var fc = fieldTints[(rand() * fieldTints.length) | 0];
      var fx = (rand() * 2 - 1) * 3.6;
      var fy = (rand() * 2 - 1) * 2.4;
      var fz = -1.4 - rand() * 3.4;
      put(
        fx,
        fy,
        fz,
        fc[0],
        fc[1],
        fc[2],
        (0.55 + rand() * 1.1) * worldPerPx * 4.0,
        0.1 + rand() * 0.2,
        rand(),
        0,
        0,
        0,
        1
      );
    }

    // Polvo/estrellas desenfocadas en primer plano (bokeh dorado al sumergirse).
    for (i = 0; i < dust; i++) {
      var bx = (rand() * 2 - 1) * 1.35;
      var by = (rand() * 2 - 1) * 0.9;
      var bz = 0.72 + rand() * 0.6;
      put(
        bx,
        by,
        bz,
        1.0,
        0.74,
        0.46,
        (2.0 + rand() * 2.4) * worldPerPx * 3.8,
        0.024 + rand() * 0.034,
        rand(),
        0,
        0.001,
        0,
        1
      );
    }

    // Motas de polvo flotando por todo el volumen (bokeh al orbitar y sumergirse).
    var moteTints = [
      [1.0, 0.78, 0.48],
      [1.0, 0.86, 0.66],
      [1.0, 0.92, 0.82],
      [0.74, 0.85, 1.0],
      [0.9, 0.93, 1.0],
      [1.0, 0.62, 0.4]
    ];
    for (i = 0; i < motes; i++) {
      // esfera alrededor del cúmulo, con más densidad en la zona visible
      var mt = moteTints[(rand() * moteTints.length) | 0];
      var theta = rand() * Math.PI * 2;
      var cosPhi = rand() * 2 - 1;
      var sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      var mr = 0.35 + Math.pow(rand(), 0.65) * 2.1;
      var mx = sinPhi * Math.cos(theta) * mr * 1.15;
      var my = sinPhi * Math.sin(theta) * mr * 0.9;
      var mz = cosPhi * mr;
      if (rand() < 0.3) {
        mx = (rand() * 2 - 1) * 1.6;
        my = (rand() * 2 - 1) * 1.0;
        mz = 0.55 + rand() * 1.6;
      }
      var msize = (0.012 + rand() * 0.02) * (rand() < 0.15 ? 1.7 : 1.0);
      put(
        mx,
        my,
        mz,
        mt[0],
        mt[1],
        mt[2],
        msize,
        0.07 + rand() * 0.16,
        rand(),
        0,
        0.004 + rand() * 0.009,
        0,
        1
      );
    }

    return { data: buf, count: total };
  }

  /* ------------------------------------------------------------------ */
  /* Cielo profundo: estrellas del cielo y galaxias lejanas               */
  /* ------------------------------------------------------------------ */

  function buildSky(tier) {
    var low = tier === "low";
    var stars = low ? 5500 : 14000;
    var galaxies = low ? 55 : 130;
    var total = stars + galaxies;
    var buf = new Float32Array(total * 13);
    var o = 0;
    var rand = mulberry32(0x5c1e1a);

    // base ortonormal del plano galáctico (misma normal que la textura del cielo)
    var nx = 0.34, ny = 0.78, nz = -0.52;
    var nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx /= nl; ny /= nl; nz /= nl;
    var t1x = ny, t1y = -nx, t1z = 0;
    var t1l = Math.sqrt(t1x * t1x + t1y * t1y) || 1;
    t1x /= t1l; t1y /= t1l;
    // t2 = n x t1
    var t2x = ny * t1z - nz * t1y;
    var t2y = nz * t1x - nx * t1z;
    var t2z = nx * t1y - ny * t1x;

    function randn() {
      return (rand() + rand() + rand() + rand() - 2) * 0.72;
    }

    function putSky(dx, dy, dz, r, g, b, size, bright, phase, spike, shape, angle, elong) {
      buf[o++] = dx;
      buf[o++] = dy;
      buf[o++] = dz;
      buf[o++] = r;
      buf[o++] = g;
      buf[o++] = b;
      buf[o++] = size;
      buf[o++] = bright;
      buf[o++] = phase;
      buf[o++] = spike;
      buf[o++] = shape;
      buf[o++] = angle;
      buf[o++] = elong;
    }

    // paleta de temperaturas del cielo profundo
    var tints = [
      [1.0, 0.94, 0.84],
      [1.0, 0.88, 0.7],
      [0.96, 0.97, 1.0],
      [0.74, 0.86, 1.0],
      [1.0, 0.75, 0.52],
      [1.0, 0.6, 0.42]
    ];
    var tw = [0.24, 0.22, 0.2, 0.18, 0.12, 0.04];

    function pickTint() {
      var rv = rand();
      var acc = 0;
      for (var i = 0; i < tints.length; i++) {
        acc += tw[i];
        if (rv <= acc) return tints[i];
      }
      return tints[0];
    }

    var i, dx, dy, dz, len, tint, u, br;

    for (i = 0; i < stars; i++) {
      // 45 % concentradas cerca de la Vía Láctea, el resto por toda la esfera
      if (rand() < 0.45) {
        var phi = rand() * Math.PI * 2;
        var off = randn() * 0.15;
        dx = t1x * Math.cos(phi) + t2x * Math.sin(phi) + nx * off;
        dy = t1y * Math.cos(phi) + t2y * Math.sin(phi) + ny * off;
        dz = t1z * Math.cos(phi) + t2z * Math.sin(phi) + nz * off;
      } else {
        var z = rand() * 2 - 1;
        var a = rand() * Math.PI * 2;
        var rr = Math.sqrt(Math.max(0, 1 - z * z));
        dx = rr * Math.cos(a);
        dy = z;
        dz = rr * Math.sin(a);
      }
      len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= len; dy /= len; dz /= len;

      tint = pickTint();
      u = rand();
      br = 0.08 + 0.55 * Math.pow(u, 2.4);
      var size = 1.15 + Math.pow(u, 1.6) * 1.35;
      var spike = 0;
      if (rand() < 0.026) {
        br = 0.55 + rand() * 0.35;
        size = 2.6 + rand() * 1.8;
        spike = 1;
        if (rand() < 0.35) tint = tints[3];
      }
      putSky(
        dx, dy, dz,
        tint[0], tint[1], tint[2],
        size, br, rand(), spike, 0, 0, 1
      );
    }

    // Galaxias lejanas: elipses difusas diminutas con núcleo brillante
    for (i = 0; i < galaxies; i++) {
      var gz = rand() * 2 - 1;
      var ga = rand() * Math.PI * 2;
      var gr = Math.sqrt(Math.max(0, 1 - gz * gz));
      dx = gr * Math.cos(ga);
      dy = gz;
      dz = gr * Math.sin(ga);
      var gt = rand();
      if (gt < 0.55) tint = [1.0, 0.84, 0.62];
      else if (gt < 0.8) tint = [0.78, 0.86, 1.0];
      else tint = [0.95, 0.74, 0.84];
      var gsize = 4.5 + rand() * 7.5;
      var gbr = 0.07 + rand() * 0.2;
      var gelong = 1.0 + rand() * 1.8;
      putSky(
        dx, dy, dz,
        tint[0], tint[1], tint[2],
        gsize, gbr, rand(), 0, 1, rand() * Math.PI, gelong
      );
    }

    return { data: buf, count: total };
  }

  /* ------------------------------------------------------------------ */
  /* Nebulosas volumétricas                                               */
  /* ------------------------------------------------------------------ */

  function buildClouds(tier) {
    var d = window.M30_STARS_DATA;
    if (!d) return null;
    var low = tier === "low";
    var count = low ? 16 : 34;
    var verts = count * 6;
    var buf = new Float32Array(verts * 11); // center3 color3 corner2 size1 seed1 opacity1
    var o = 0;
    var rand = mulberry32(0xc10d);
    var grid = decodeBase64(d.grid);
    var cols = d.cols;
    var rows = d.rows;
    var cells = cols * rows;
    var cdf = new Float32Array(cells);
    var totalW = 0;
    var c, wgt;
    for (c = 0; c < cells; c++) {
      wgt = grid[c * 4] / 255 + 0.04;
      totalW += wgt;
      cdf[c] = totalW;
    }
    for (c = 0; c < cells; c++) cdf[c] /= totalW;

    function sampleCell() {
      var t = rand();
      var lo = 0;
      var hi = cells - 1;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (cdf[mid] < t) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }

    for (var i = 0; i < count; i++) {
      var x, y, z;
      if (rand() < 0.72) {
        var cell = sampleCell();
        var gx = cell % cols;
        var gy = (cell / cols) | 0;
        var uu = (gx + rand()) / cols;
        var vv = (gy + rand()) / rows;
        x = (uu - 0.5) * 2 * IMG_ASPECT;
        y = (0.5 - vv) * 2;
        var rr = Math.sqrt(x * x + y * y);
        var q = Math.min(1, rr);
        z = (rand() * 2 - 1) * Math.sqrt(Math.max(0, 1 - q * q)) * 0.7;
      } else {
        var ang = rand() * Math.PI * 2;
        var rad = 0.55 + rand() * 0.7;
        x = Math.cos(ang) * rad * 1.1;
        y = Math.sin(ang) * rad;
        z = (rand() * 2 - 1) * 0.55;
      }
      var rr2 = Math.sqrt(x * x + y * y);
      var cr, cg, cb;
      if (rr2 > 0.95) {
        // halo exterior cálido
        cr = 1.0; cg = 0.68 + rand() * 0.1; cb = 0.34 + rand() * 0.12;
      } else if (rr2 < 0.4) {
        // núcleo azulado
        cr = 0.38 + rand() * 0.12; cg = 0.6 + rand() * 0.1; cb = 1.0;
      } else {
        var k = rand();
        if (k < 0.48) { cr = 0.44 + rand() * 0.12; cg = 0.66 + rand() * 0.1; cb = 1.0; }
        else if (k < 0.86) { cr = 1.0; cg = 0.68 + rand() * 0.12; cb = 0.36 + rand() * 0.14; }
        else { cr = 1.0; cg = 0.5; cb = 0.3; }
      }
      var size = (0.18 + rand() * 0.42) * (rr2 > 0.9 ? 1.22 : 1.0);
      var seed = rand();
      var opacity = 0.025 + rand() * 0.05;
      var corners = [-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1];
      for (var v = 0; v < 6; v++) {
        buf[o++] = x;
        buf[o++] = y;
        buf[o++] = z;
        buf[o++] = cr;
        buf[o++] = cg;
        buf[o++] = cb;
        buf[o++] = corners[v * 2];
        buf[o++] = corners[v * 2 + 1];
        buf[o++] = size;
        buf[o++] = seed;
        buf[o++] = opacity;
      }
    }
    return { data: buf, count: count };
  }

  /* ------------------------------------------------------------------ */
  /* Textura de atmósfera a partir de la rejilla                          */
  /* ------------------------------------------------------------------ */

  function buildAtmosphereTexture(gl) {
    var d = window.M30_STARS_DATA;
    if (!d) return null;
    var grid = decodeBase64(d.grid);
    var cols = d.cols;
    var rows = d.rows;
    var tex = new Uint8Array(cols * rows * 4);
    var cr = new Float32Array(cols * rows);
    var cg = new Float32Array(cols * rows);
    var cb = new Float32Array(cols * rows);
    var gy, gx, gi;
    for (gy = 0; gy < rows; gy++) {
      for (gx = 0; gx < cols; gx++) {
        gi = gy * cols + gx;
        var w = grid[gi * 4] / 255;
        var inten = Math.pow(w, 1.25);
        var r = grid[gi * 4 + 1] / 255;
        var g = grid[gi * 4 + 2] / 255;
        var b = grid[gi * 4 + 3] / 255;
        var al = r * 0.3 + g * 0.59 + b * 0.11;
        r = clamp(al + (r - al) * 1.2, 0, 1);
        g = clamp(al + (g - al) * 1.2, 0, 1);
        b = clamp(al + (b - al) * 1.2, 0, 1);
        if (r > b * 1.04) b *= 0.9;
        cr[gi] = clamp(r * inten * 0.95 + 0.032 * inten, 0, 1);
        cg[gi] = clamp(g * inten * 0.95 + 0.024 * inten, 0, 1);
        cb[gi] = clamp(b * inten * 0.95 + 0.014 * inten, 0, 1);
      }
    }
    // suavizado separable de la rejilla (evita manchas rectangulares al acercarse)
    var tr = new Float32Array(cr.length);
    var tg = new Float32Array(cg.length);
    var tb = new Float32Array(cb.length);
    function smooth(src, dst) {
      var y, x, i, o;
      for (y = 0; y < rows; y++) {
        for (x = 0; x < cols; x++) {
          i = y * cols + x;
          o = y * cols + Math.max(0, x - 1);
          var p = y * cols + Math.min(cols - 1, x + 1);
          dst[i] = src[o] * 0.27 + src[i] * 0.46 + src[p] * 0.27;
        }
      }
      for (x = 0; x < cols; x++) {
        for (y = 0; y < rows; y++) {
          i = y * cols + x;
          var u0 = Math.max(0, y - 1) * cols + x;
          var u1 = Math.min(rows - 1, y + 1) * cols + x;
          src[i] = dst[u0] * 0.27 + dst[i] * 0.46 + dst[u1] * 0.27;
        }
      }
    }
    smooth(cr, tr);
    smooth(cg, tg);
    smooth(cb, tb);
    smooth(cr, tr);
    smooth(cg, tg);
    smooth(cb, tb);
    for (gy = 0; gy < rows; gy++) {
      var rowFlip = rows - 1 - gy; // GL: primera fila = abajo
      for (gx = 0; gx < cols; gx++) {
        gi = gy * cols + gx;
        var di = (rowFlip * cols + gx) * 4;
        tex[di] = Math.round(cr[gi] * 255);
        tex[di + 1] = Math.round(cg[gi] * 255);
        tex[di + 2] = Math.round(cb[gi] * 255);
        tex[di + 3] = 255;
      }
    }
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, tex);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return t;
  }

  /* ------------------------------------------------------------------ */
  /* Motor                                                                */
  /* ------------------------------------------------------------------ */

  function create(canvas, opts) {
    opts = opts || {};
    if (!canvas || !window.M30_STARS_DATA) return null;
    var attrs = {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "high-performance"
    };
    var gl = null;
    try {
      gl = canvas.getContext("webgl", attrs) || canvas.getContext("experimental-webgl", attrs);
    } catch (err) {
      gl = null;
    }
    if (!gl) return null;

    var progStar = createProgram(gl, STAR_VS, STAR_FS);
    var progAtmo = createProgram(gl, ATMO_VS, ATMO_FS);
    var progSkyGen = createProgram(gl, QUAD_VS, SKYGEN_FS);
    var progSky = createProgram(gl, SKY_VS, SKY_FS);
    var progCloud = createProgram(gl, CLOUD_VS, CLOUD_FS);
    var progBright = createProgram(gl, QUAD_VS, BRIGHT_FS);
    var progBlur = createProgram(gl, QUAD_VS, BLUR_FS);
    var progComp = createProgram(gl, QUAD_VS, COMPOSITE_FS);
    if (!progStar || !progAtmo || !progSkyGen || !progSky || !progCloud || !progBright || !progBlur || !progComp) {
      return null;
    }

    var tier = opts.lowPower ? "low" : "high";
    var built = buildStars(tier);
    if (!built) return null;
    var skyBuilt = buildSky(tier);
    var cloudsBuilt = buildClouds(tier);

    var locStar = {
      pos: gl.getAttribLocation(progStar, "aPos"),
      color: gl.getAttribLocation(progStar, "aColor"),
      size: gl.getAttribLocation(progStar, "aSize"),
      bright: gl.getAttribLocation(progStar, "aBright"),
      phase: gl.getAttribLocation(progStar, "aPhase"),
      extra: gl.getAttribLocation(progStar, "aExtra"),
      view: gl.getUniformLocation(progStar, "uView"),
      proj: gl.getUniformLocation(progStar, "uProj"),
      time: gl.getUniformLocation(progStar, "uTime"),
      morph: gl.getUniformLocation(progStar, "uMorph"),
      spin: gl.getUniformLocation(progStar, "uSpin"),
      faint: gl.getUniformLocation(progStar, "uFaint"),
      focal: gl.getUniformLocation(progStar, "uFocal"),
      maxPoint: gl.getUniformLocation(progStar, "uMaxPoint"),
      preExposure: gl.getUniformLocation(progStar, "uPreExposure"),
      shift: gl.getUniformLocation(progStar, "uShift")
    };
    var locAtmo = {
      pos: gl.getAttribLocation(progAtmo, "aPos"),
      uv: gl.getAttribLocation(progAtmo, "aUv"),
      view: gl.getUniformLocation(progAtmo, "uView"),
      proj: gl.getUniformLocation(progAtmo, "uProj"),
      tex: gl.getUniformLocation(progAtmo, "uTex"),
      strength: gl.getUniformLocation(progAtmo, "uStrength")
    };

    var locSky = {
      dir: gl.getAttribLocation(progSky, "aDir"),
      color: gl.getAttribLocation(progSky, "aColor"),
      size: gl.getAttribLocation(progSky, "aSize"),
      bright: gl.getAttribLocation(progSky, "aBright"),
      phase: gl.getAttribLocation(progSky, "aPhase"),
      extra: gl.getAttribLocation(progSky, "aExtra"),
      view: gl.getUniformLocation(progSky, "uView"),
      proj: gl.getUniformLocation(progSky, "uProj"),
      camPos: gl.getUniformLocation(progSky, "uCamPos"),
      time: gl.getUniformLocation(progSky, "uTime"),
      pxScale: gl.getUniformLocation(progSky, "uPxScale"),
      maxPoint: gl.getUniformLocation(progSky, "uMaxPoint"),
      alpha: gl.getUniformLocation(progSky, "uAlpha"),
      twinkle: gl.getUniformLocation(progSky, "uTwinkle")
    };
    var locCloud = {
      center: gl.getAttribLocation(progCloud, "aCenter"),
      color: gl.getAttribLocation(progCloud, "aColor"),
      corner: gl.getAttribLocation(progCloud, "aCorner"),
      size: gl.getAttribLocation(progCloud, "aSize"),
      seed: gl.getAttribLocation(progCloud, "aSeed"),
      opacity: gl.getAttribLocation(progCloud, "aOpacity"),
      view: gl.getUniformLocation(progCloud, "uView"),
      proj: gl.getUniformLocation(progCloud, "uProj"),
      camPos: gl.getUniformLocation(progCloud, "uCamPos"),
      right: gl.getUniformLocation(progCloud, "uRight"),
      up: gl.getUniformLocation(progCloud, "uUp"),
      alpha: gl.getUniformLocation(progCloud, "uAlpha")
    };

    // Buffer de estrellas
    var starBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, built.data, gl.STATIC_DRAW);
    var totalStars = built.count;
    var strideBytes = STRIDE * 4;

    // Buffer del cielo profundo (estrellas + galaxias)
    var skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, skyBuilt.data, gl.STATIC_DRAW);
    var skyCount = skyBuilt.count;
    var skyStride = 13 * 4;

    // Buffer de nebulosas (billboards)
    var cloudBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, cloudsBuilt.data, gl.STATIC_DRAW);
    var cloudCount = cloudsBuilt.count * 6;
    var cloudStride = 11 * 4;

    // Quad de pantalla completa (bloom/compuesto)
    var quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    // Geometría de la atmósfera (plano aditivo en z = 0)
    var atmoBuffer = gl.createBuffer();
    var atmoP = 1.04;
    var ax = IMG_ASPECT * atmoP;
    var ay = atmoP;
    gl.bindBuffer(gl.ARRAY_BUFFER, atmoBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-ax, -ay, 0, 0, 0, ax, -ay, 0, 1, 0, -ax, ay, 0, 0, 1, ax, ay, 0, 1, 1]),
      gl.STATIC_DRAW
    );
    var atmoTex = buildAtmosphereTexture(gl);

    // Extensiones HDR
    var halfFloatExt = null;
    var colorBufHalf = null;
    var hdrType = null;
    try {
      halfFloatExt = gl.getExtension("OES_texture_half_float");
      colorBufHalf = gl.getExtension("EXT_color_buffer_half_float");
      var halfLinear = gl.getExtension("OES_texture_half_float_linear");
      if (halfFloatExt && colorBufHalf && halfLinear) hdrType = halfFloatExt.HALF_FLOAT_OES;
    } catch (err) {
      hdrType = null;
    }

    var pointRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    var maxPoint = opts.lowPower ? 60 : 88;
    if (pointRange && pointRange.length > 1) {
      maxPoint = Math.min(maxPoint, Math.max(32, pointRange[1]));
    }

    var viewMat = new Float32Array(16);
    var projMat = new Float32Array(16);
    var cssW = 1;
    var cssH = 1;
    var aspect = 1;
    var d0 = 2.414;
    var zoomMax = 5.5;
    var lastShiftX = 0;
    var lastShiftY = 0;
    var lost = false;
    var hdr = false;
    var useBloom = true;
    var sceneT = null;
    var bloomA = null;
    var bloomB = null;
    var bloomC = null;
    var bloomD = null;
    var bw = 1;
    var bh = 1;
    var b2w = 1;
    var b2h = 1;
    var pixelRatio = 1;
    var skyTex = null;
    var useBloom2 = false;

    function makeTarget(w, h, type) {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, null);
      var fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if (!ok) {
        gl.deleteFramebuffer(fb);
        gl.deleteTexture(tex);
        return null;
      }
      return { fb: fb, tex: tex, w: w, h: h };
    }

    function disposeTargets() {
      if (sceneT) {
        gl.deleteFramebuffer(sceneT.fb);
        gl.deleteTexture(sceneT.tex);
        sceneT = null;
      }
      if (bloomA) {
        gl.deleteFramebuffer(bloomA.fb);
        gl.deleteTexture(bloomA.tex);
        bloomA = null;
      }
      if (bloomB) {
        gl.deleteFramebuffer(bloomB.fb);
        gl.deleteTexture(bloomB.tex);
        bloomB = null;
      }
      if (bloomC) {
        gl.deleteFramebuffer(bloomC.fb);
        gl.deleteTexture(bloomC.tex);
        bloomC = null;
      }
      if (bloomD) {
        gl.deleteFramebuffer(bloomD.fb);
        gl.deleteTexture(bloomD.tex);
        bloomD = null;
      }
    }

    function allocTargets() {
      disposeTargets();
      var pw = canvas.width;
      var ph = canvas.height;
      hdr = false;
      if (hdrType) {
        sceneT = makeTarget(pw, ph, hdrType);
        if (sceneT) hdr = true;
      }
      if (!sceneT) {
        sceneT = makeTarget(pw, ph, gl.UNSIGNED_BYTE);
      }
      if (!sceneT) {
        useBloom = false;
        useBloom2 = false;
        return;
      }
      bw = Math.max(1, Math.round(pw / 4));
      bh = Math.max(1, Math.round(ph / 4));
      bloomA = makeTarget(bw, bh, gl.UNSIGNED_BYTE);
      bloomB = makeTarget(bw, bh, gl.UNSIGNED_BYTE);
      if (!bloomA || !bloomB) useBloom = false;
      b2w = Math.max(1, Math.round(pw / 8));
      b2h = Math.max(1, Math.round(ph / 8));
      bloomC = makeTarget(b2w, b2h, gl.UNSIGNED_BYTE);
      bloomD = makeTarget(b2w, b2h, gl.UNSIGNED_BYTE);
      useBloom2 = !!(bloomC && bloomD);
    }

    function createSkyTexture() {
      var sw = opts.lowPower ? 1024 : 2048;
      var sh = Math.max(128, Math.round(sw / 2));
      var tgt = makeTarget(sw, sh, gl.UNSIGNED_BYTE);
      if (!tgt) return null;
      gl.bindTexture(gl.TEXTURE_2D, tgt.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, tgt.fb);
      gl.viewport(0, 0, sw, sh);
      gl.disable(gl.BLEND);
      gl.useProgram(progSkyGen);
      drawFullscreenProg(progSkyGen);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.deleteFramebuffer(tgt.fb);
      return tgt.tex;
    }

    function createBlackTexture() {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      gl.bindTexture(gl.TEXTURE_2D, null);
      return t;
    }

    try {
      skyTex = createSkyTexture();
    } catch (errSky) {
      skyTex = null;
    }
    if (!skyTex) skyTex = createBlackTexture();

    function setStarAttribs() {
      var s = strideBytes;
      if (locStar.pos >= 0) {
        gl.enableVertexAttribArray(locStar.pos);
        gl.vertexAttribPointer(locStar.pos, 3, gl.FLOAT, false, s, 0);
      }
      if (locStar.color >= 0) {
        gl.enableVertexAttribArray(locStar.color);
        gl.vertexAttribPointer(locStar.color, 3, gl.FLOAT, false, s, 3 * 4);
      }
      if (locStar.size >= 0) {
        gl.enableVertexAttribArray(locStar.size);
        gl.vertexAttribPointer(locStar.size, 1, gl.FLOAT, false, s, 6 * 4);
      }
      if (locStar.bright >= 0) {
        gl.enableVertexAttribArray(locStar.bright);
        gl.vertexAttribPointer(locStar.bright, 1, gl.FLOAT, false, s, 7 * 4);
      }
      if (locStar.phase >= 0) {
        gl.enableVertexAttribArray(locStar.phase);
        gl.vertexAttribPointer(locStar.phase, 1, gl.FLOAT, false, s, 8 * 4);
      }
      if (locStar.extra >= 0) {
        gl.enableVertexAttribArray(locStar.extra);
        gl.vertexAttribPointer(locStar.extra, 4, gl.FLOAT, false, s, 9 * 4);
      }
    }

    function setSkyAttribs() {
      var s = skyStride;
      var attrs = [
        [locSky.dir, 3, 0],
        [locSky.color, 3, 3 * 4],
        [locSky.size, 1, 6 * 4],
        [locSky.bright, 1, 7 * 4],
        [locSky.phase, 1, 8 * 4],
        [locSky.extra, 4, 9 * 4]
      ];
      for (var i = 0; i < attrs.length; i++) {
        var a = attrs[i];
        if (a[0] >= 0) {
          gl.enableVertexAttribArray(a[0]);
          gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, s, a[2]);
        }
      }
    }

    function clearSkyAttribs() {
      var locs = [locSky.dir, locSky.color, locSky.size, locSky.bright, locSky.phase, locSky.extra];
      for (var i = 0; i < locs.length; i++) {
        if (locs[i] >= 0) gl.disableVertexAttribArray(locs[i]);
      }
    }

    function setCloudAttribs() {
      var s = cloudStride;
      if (locCloud.center >= 0) {
        gl.enableVertexAttribArray(locCloud.center);
        gl.vertexAttribPointer(locCloud.center, 3, gl.FLOAT, false, s, 0);
      }
      if (locCloud.color >= 0) {
        gl.enableVertexAttribArray(locCloud.color);
        gl.vertexAttribPointer(locCloud.color, 3, gl.FLOAT, false, s, 3 * 4);
      }
      if (locCloud.corner >= 0) {
        gl.enableVertexAttribArray(locCloud.corner);
        gl.vertexAttribPointer(locCloud.corner, 2, gl.FLOAT, false, s, 6 * 4);
      }
      if (locCloud.size >= 0) {
        gl.enableVertexAttribArray(locCloud.size);
        gl.vertexAttribPointer(locCloud.size, 1, gl.FLOAT, false, s, 8 * 4);
      }
      if (locCloud.seed >= 0) {
        gl.enableVertexAttribArray(locCloud.seed);
        gl.vertexAttribPointer(locCloud.seed, 1, gl.FLOAT, false, s, 9 * 4);
      }
      if (locCloud.opacity >= 0) {
        gl.enableVertexAttribArray(locCloud.opacity);
        gl.vertexAttribPointer(locCloud.opacity, 1, gl.FLOAT, false, s, 10 * 4);
      }
    }

    function clearCloudAttribs() {
      var locs = [locCloud.center, locCloud.color, locCloud.corner, locCloud.size, locCloud.seed, locCloud.opacity];
      for (var i = 0; i < locs.length; i++) {
        if (locs[i] >= 0) gl.disableVertexAttribArray(locs[i]);
      }
    }

    function drawFullscreenProg(prog) {
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      var loc = gl.getAttribLocation(prog, "aPos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disableVertexAttribArray(loc);
    }

    var engine = {
      gl: gl,
      halfW: IMG_ASPECT,
      imgAspect: IMG_ASPECT,
      d0: d0,
      zoomMax: zoomMax,
      starCount: totalStars,
      skyCount: skyCount,
      cloudCount: cloudCount,
      maxPoint: maxPoint,
      hdr: hdr,
      bloom: useBloom,
      bloom2: useBloom2,
      sky: !!skyTex,

      resize: function (w, h, dpr) {
        cssW = Math.max(1, w);
        cssH = Math.max(1, h);
        pixelRatio = dpr || 1;
        var pw = Math.max(1, Math.round(cssW * dpr));
        var ph = Math.max(1, Math.round(cssH * dpr));
        if (canvas.width !== pw) canvas.width = pw;
        if (canvas.height !== ph) canvas.height = ph;
        aspect = cssW / cssH;
        var visibleHalfH0 = Math.max(1, IMG_ASPECT / aspect);
        d0 = visibleHalfH0 / TAN_HALF;
        zoomMax = d0 / D_MIN;
        engine.d0 = d0;
        engine.zoomMax = zoomMax;
        engine.hdr = hdr;
        engine.bloom = useBloom;

        var f = FOCAL;
        var nf = 1 / (NEAR - FAR);
        projMat[0] = f / aspect;
        projMat[1] = 0;
        projMat[2] = 0;
        projMat[3] = 0;
        projMat[4] = 0;
        projMat[5] = f;
        projMat[6] = 0;
        projMat[7] = 0;
        projMat[8] = 0;
        projMat[9] = 0;
        projMat[10] = (FAR + NEAR) * nf;
        projMat[11] = -1;
        projMat[12] = 0;
        projMat[13] = 0;
        projMat[14] = 2 * FAR * NEAR * nf;
        projMat[15] = 0;

        try {
          allocTargets();
        } catch (err) {
          useBloom = false;
          sceneT = null;
        }
        engine.hdr = hdr;
        engine.bloom = useBloom;
        engine.bloom2 = useBloom2;
        engine.sky = !!skyTex;
      },

      render: function (s) {
        if (lost) return;
        var pw = canvas.width;
        var ph = canvas.height;
        if (!pw || !ph) return;

        var photoAmt = typeof s.photo === "number" ? s.photo : 1;
        var space = clamp(1 - photoAmt, 0, 1);
        var tx = s.tx;
        var ty = s.ty;
        var tz = s.tz;
        if (!s.calm) {
          // respiración/flotación sutil de la cámara
          tx += Math.sin(s.time * 0.21) * 0.012 + Math.sin(s.time * 0.13 + 1.7) * 0.006;
          ty += Math.cos(s.time * 0.17) * 0.010 + Math.sin(s.time * 0.11 + 0.6) * 0.005;
        }

        var dist = d0 / Math.max(0.05, s.zoom);
        var cp = Math.cos(s.pitch);
        var ex = tx + dist * Math.sin(s.yaw) * cp;
        var ey = ty + dist * Math.sin(s.pitch);
        var ez = tz + dist * Math.cos(s.yaw) * cp;

        var fx = tx - ex;
        var fy = ty - ey;
        var fz = tz - ez;
        var fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
        fx /= fl;
        fy /= fl;
        fz /= fl;

        var rx = -fz;
        var ry = 0;
        var rz = fx;
        var rl = Math.sqrt(rx * rx + rz * rz) || 1;
        rx /= rl;
        rz /= rl;

        var ux = ry * fz - rz * fy;
        var uy = rz * fx - rx * fz;
        var uz = rx * fy - ry * fx;

        // balanceo (roll) de cámara al arrastrar
        var roll = s.calm ? 0 : s.roll || 0;
        if (roll) {
          var cr = Math.cos(roll);
          var sr = Math.sin(roll);
          var nrx = rx * cr + ux * sr;
          var nry = ry * cr + uy * sr;
          var nrz = rz * cr + uz * sr;
          var nux = ux * cr - rx * sr;
          var nuy = uy * cr - ry * sr;
          var nuz = uz * cr - rz * sr;
          rx = nrx; ry = nry; rz = nrz;
          ux = nux; uy = nuy; uz = nuz;
        }

        viewMat[0] = rx;
        viewMat[1] = ux;
        viewMat[2] = -fx;
        viewMat[3] = 0;
        viewMat[4] = ry;
        viewMat[5] = uy;
        viewMat[6] = -fy;
        viewMat[7] = 0;
        viewMat[8] = rz;
        viewMat[9] = uz;
        viewMat[10] = -fz;
        viewMat[11] = 0;
        viewMat[12] = -(rx * ex + ry * ey + rz * ez);
        viewMat[13] = -(ux * ex + uy * ey + uz * ez);
        viewMat[14] = fx * ex + fy * ey + fz * ez;
        viewMat[15] = 1;

        lastShiftX = s.shiftX || 0;
        lastShiftY = s.shiftY || 0;
        var autoDim = 1 / (1 + Math.max(0, s.zoom - 1) * 0.17);
        if (autoDim < 0.4) autoDim = 0.4;
        var preExposure = (hdr ? 1.0 : 0.62) * autoDim;
        var atmoFade = clamp((dist - 0.55) / 0.6, 0, 1) / (1 + Math.max(0, s.zoom - 1.5) * 0.22);
        var skyAlpha = space * clamp(1.1 - Math.max(0, s.zoom - 1) * 0.35, 0.16, 1);

        /* --- 1. Escena: atmósfera + nebulosas + cielo + estrellas (aditivo, HDR si es posible) --- */
        var sceneFb = useBloom && sceneT ? sceneT.fb : null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFb);
        gl.viewport(0, 0, pw, ph);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);

        // atmósfera de color (capa base)
        if (atmoTex && s.faint > 0.01) {
          gl.useProgram(progAtmo);
          gl.bindBuffer(gl.ARRAY_BUFFER, atmoBuffer);
          gl.enableVertexAttribArray(locAtmo.pos);
          gl.vertexAttribPointer(locAtmo.pos, 3, gl.FLOAT, false, 5 * 4, 0);
          gl.enableVertexAttribArray(locAtmo.uv);
          gl.vertexAttribPointer(locAtmo.uv, 2, gl.FLOAT, false, 5 * 4, 3 * 4);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, atmoTex);
          gl.uniform1i(locAtmo.tex, 0);
          gl.uniform1f(locAtmo.strength, 0.3 * s.faint * preExposure * atmoFade);
          gl.uniformMatrix4fv(locAtmo.view, false, viewMat);
          gl.uniformMatrix4fv(locAtmo.proj, false, projMat);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.disableVertexAttribArray(locAtmo.pos);
          gl.disableVertexAttribArray(locAtmo.uv);
        }

        // nebulosas volumétricas (billboards)
        if (cloudsBuilt && s.faint > 0.01) {
          gl.useProgram(progCloud);
          gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
          setCloudAttribs();
          gl.uniformMatrix4fv(locCloud.view, false, viewMat);
          gl.uniformMatrix4fv(locCloud.proj, false, projMat);
          gl.uniform3f(locCloud.camPos, ex, ey, ez);
          gl.uniform3f(locCloud.right, rx, ry, rz);
          gl.uniform3f(locCloud.up, ux, uy, uz);
          gl.uniform1f(locCloud.alpha, s.faint * (0.7 + 0.3 * autoDim) * (hdr ? 1 : 0.8));
          gl.drawArrays(gl.TRIANGLES, 0, cloudCount);
          clearCloudAttribs();
        }

        // cielo profundo: estrellas y galaxias ligadas a la cámara
        if (skyTex && skyAlpha > 0.01) {
          gl.useProgram(progSky);
          gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
          setSkyAttribs();
          gl.uniformMatrix4fv(locSky.view, false, viewMat);
          gl.uniformMatrix4fv(locSky.proj, false, projMat);
          gl.uniform3f(locSky.camPos, ex, ey, ez);
          gl.uniform1f(locSky.time, s.time);
          gl.uniform1f(locSky.pxScale, pixelRatio);
          gl.uniform1f(locSky.maxPoint, opts.lowPower ? 26 : 40);
          gl.uniform1f(locSky.alpha, skyAlpha);
          gl.uniform1f(locSky.twinkle, 0.28);
          gl.drawArrays(gl.POINTS, 0, skyCount);
          clearSkyAttribs();
        }

        // estrellas y motas del cúmulo
        gl.useProgram(progStar);
        gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
        setStarAttribs();
        gl.uniformMatrix4fv(locStar.view, false, viewMat);
        gl.uniformMatrix4fv(locStar.proj, false, projMat);
        gl.uniform1f(locStar.time, s.time);
        gl.uniform1f(locStar.morph, s.morph);
        gl.uniform1f(locStar.spin, s.spin);
        gl.uniform1f(locStar.faint, s.faint);
        gl.uniform1f(locStar.focal, FOCAL * 0.5 * ph);
        gl.uniform1f(locStar.maxPoint, maxPoint);
        gl.uniform1f(locStar.preExposure, preExposure);
        gl.uniform2f(locStar.shift, lastShiftX, lastShiftY);
        gl.drawArrays(gl.POINTS, 0, totalStars);

        /* --- 2. Bloom (dos escalas) + compuesto --- */
        if (useBloom && sceneT && bloomA && bloomB) {
          gl.disable(gl.BLEND);

          // bright-pass + downsample a 1/4
          gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fb);
          gl.viewport(0, 0, bw, bh);
          gl.useProgram(progBright);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
          gl.uniform1i(gl.getUniformLocation(progBright, "uTex"), 0);
          gl.uniform2f(gl.getUniformLocation(progBright, "uTexel"), 1 / pw, 1 / ph);
          drawFullscreenProg(progBright);

          // blur separable, dos iteraciones
          gl.useProgram(progBlur);
          var locBlurTex = gl.getUniformLocation(progBlur, "uTex");
          var locBlurDir = gl.getUniformLocation(progBlur, "uDir");
          gl.uniform1i(locBlurTex, 0);
          for (var it = 0; it < 2; it++) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, bloomB.fb);
            gl.viewport(0, 0, bw, bh);
            gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
            gl.uniform2f(locBlurDir, 1 / bw, 0);
            drawFullscreenProg(progBlur);

            gl.bindFramebuffer(gl.FRAMEBUFFER, bloomA.fb);
            gl.viewport(0, 0, bw, bh);
            gl.bindTexture(gl.TEXTURE_2D, bloomB.tex);
            gl.uniform2f(locBlurDir, 0, 1 / bh);
            drawFullscreenProg(progBlur);
          }

          // segundo bloom más ancho a 1/8 (a partir del bloom 1/4)
          if (useBloom2 && bloomC && bloomD) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, bloomC.fb);
            gl.viewport(0, 0, b2w, b2h);
            gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
            gl.uniform2f(locBlurDir, 2.0 / bw, 0);
            drawFullscreenProg(progBlur);

            gl.bindFramebuffer(gl.FRAMEBUFFER, bloomD.fb);
            gl.viewport(0, 0, b2w, b2h);
            gl.bindTexture(gl.TEXTURE_2D, bloomC.tex);
            gl.uniform2f(locBlurDir, 0, 2.0 / bh);
            drawFullscreenProg(progBlur);

            gl.bindFramebuffer(gl.FRAMEBUFFER, bloomC.fb);
            gl.viewport(0, 0, b2w, b2h);
            gl.bindTexture(gl.TEXTURE_2D, bloomD.tex);
            gl.uniform2f(locBlurDir, 1.6 / bw, 0);
            drawFullscreenProg(progBlur);

            gl.bindFramebuffer(gl.FRAMEBUFFER, bloomD.fb);
            gl.viewport(0, 0, b2w, b2h);
            gl.bindTexture(gl.TEXTURE_2D, bloomC.tex);
            gl.uniform2f(locBlurDir, 0, 1.6 / bh);
            drawFullscreenProg(progBlur);
          }

          // compuesto final a pantalla (canvas opaco; CSS mix-blend-mode: screen)
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, pw, ph);
          gl.useProgram(progComp);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
          gl.uniform1i(gl.getUniformLocation(progComp, "uScene"), 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, bloomA.tex);
          gl.uniform1i(gl.getUniformLocation(progComp, "uBloom"), 1);
          gl.activeTexture(gl.TEXTURE2);
          gl.bindTexture(gl.TEXTURE_2D, useBloom2 && bloomD ? bloomD.tex : bloomA.tex);
          gl.uniform1i(gl.getUniformLocation(progComp, "uBloom2"), 2);
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, skyTex);
          gl.uniform1i(gl.getUniformLocation(progComp, "uSky"), 3);
          gl.activeTexture(gl.TEXTURE0);
          gl.uniform1f(gl.getUniformLocation(progComp, "uExposure"), hdr ? 0.9 : 1.35);
          gl.uniform1f(gl.getUniformLocation(progComp, "uBloomStrength"), hdr ? 0.3 : 0.27);
          gl.uniform1f(gl.getUniformLocation(progComp, "uBloom2Strength"), useBloom2 ? (hdr ? 0.24 : 0.2) : 0.0);
          gl.uniform1f(gl.getUniformLocation(progComp, "uSaturation"), 1.2);
          gl.uniform1f(gl.getUniformLocation(progComp, "uSpace"), space);
          gl.uniform1f(gl.getUniformLocation(progComp, "uSkyGain"), 1.25);
          gl.uniform1f(gl.getUniformLocation(progComp, "uTime"), s.time);
          gl.uniform3f(gl.getUniformLocation(progComp, "uCamF"), fx, fy, fz);
          gl.uniform3f(gl.getUniformLocation(progComp, "uCamR"), rx, ry, rz);
          gl.uniform3f(gl.getUniformLocation(progComp, "uCamU"), ux, uy, uz);
          gl.uniform1f(gl.getUniformLocation(progComp, "uTanHalf"), TAN_HALF);
          gl.uniform1f(gl.getUniformLocation(progComp, "uAspect"), aspect);
          gl.uniform2f(gl.getUniformLocation(progComp, "uRes"), pw, ph);
          drawFullscreenProg(progComp);
          gl.activeTexture(gl.TEXTURE0);
        } else {
          /* Ruta sin bloom (raro): dibujar escena directa a pantalla con mezcla aditiva clásica */
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, pw, ph);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          if (atmoTex && s.faint > 0.01) {
            gl.useProgram(progAtmo);
            gl.bindBuffer(gl.ARRAY_BUFFER, atmoBuffer);
            gl.enableVertexAttribArray(locAtmo.pos);
            gl.vertexAttribPointer(locAtmo.pos, 3, gl.FLOAT, false, 5 * 4, 0);
            gl.enableVertexAttribArray(locAtmo.uv);
            gl.vertexAttribPointer(locAtmo.uv, 2, gl.FLOAT, false, 5 * 4, 3 * 4);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, atmoTex);
            gl.uniform1i(locAtmo.tex, 0);
            gl.uniform1f(locAtmo.strength, 0.3 * s.faint * atmoFade);
            gl.uniformMatrix4fv(locAtmo.view, false, viewMat);
            gl.uniformMatrix4fv(locAtmo.proj, false, projMat);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.disableVertexAttribArray(locAtmo.pos);
            gl.disableVertexAttribArray(locAtmo.uv);
          }
          if (cloudsBuilt && s.faint > 0.01) {
            gl.useProgram(progCloud);
            gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuffer);
            setCloudAttribs();
            gl.uniformMatrix4fv(locCloud.view, false, viewMat);
            gl.uniformMatrix4fv(locCloud.proj, false, projMat);
            gl.uniform3f(locCloud.camPos, ex, ey, ez);
            gl.uniform3f(locCloud.right, rx, ry, rz);
            gl.uniform3f(locCloud.up, ux, uy, uz);
            gl.uniform1f(locCloud.alpha, s.faint * 0.7);
            gl.drawArrays(gl.TRIANGLES, 0, cloudCount);
            clearCloudAttribs();
          }
          if (skyTex && skyAlpha > 0.01) {
            gl.useProgram(progSky);
            gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
            setSkyAttribs();
            gl.uniformMatrix4fv(locSky.view, false, viewMat);
            gl.uniformMatrix4fv(locSky.proj, false, projMat);
            gl.uniform3f(locSky.camPos, ex, ey, ez);
            gl.uniform1f(locSky.time, s.time);
            gl.uniform1f(locSky.pxScale, pixelRatio);
            gl.uniform1f(locSky.maxPoint, opts.lowPower ? 26 : 40);
            gl.uniform1f(locSky.alpha, skyAlpha);
            gl.uniform1f(locSky.twinkle, 0.28);
            gl.drawArrays(gl.POINTS, 0, skyCount);
            clearSkyAttribs();
          }
          gl.useProgram(progStar);
          gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
          setStarAttribs();
          gl.uniformMatrix4fv(locStar.view, false, viewMat);
          gl.uniformMatrix4fv(locStar.proj, false, projMat);
          gl.uniform1f(locStar.time, s.time);
          gl.uniform1f(locStar.morph, s.morph);
          gl.uniform1f(locStar.spin, s.spin);
          gl.uniform1f(locStar.faint, s.faint);
          gl.uniform1f(locStar.focal, FOCAL * 0.5 * ph);
          gl.uniform1f(locStar.maxPoint, maxPoint);
          gl.uniform1f(locStar.preExposure, 0.78);
          gl.uniform2f(locStar.shift, lastShiftX, lastShiftY);
          gl.drawArrays(gl.POINTS, 0, totalStars);
        }
      },

      project: function (x, y, z) {
        var vx = viewMat[0] * x + viewMat[4] * y + viewMat[8] * z + viewMat[12];
        var vy = viewMat[1] * x + viewMat[5] * y + viewMat[9] * z + viewMat[13];
        var vz = viewMat[2] * x + viewMat[6] * y + viewMat[10] * z + viewMat[14];
        if (vz > -0.06) return { x: 0, y: 0, visible: false, depth: -vz };
        var cw = -vz;
        var cx = (projMat[0] * vx + projMat[4] * vy + projMat[8] * vz) / cw + lastShiftX;
        var cy = (projMat[5] * vy + projMat[9] * vz) / cw + lastShiftY;
        return {
          x: (cx * 0.5 + 0.5) * cssW,
          y: (0.5 - cy * 0.5) * cssH,
          visible: true,
          depth: cw
        };
      },

      setLost: function () {
        lost = true;
      }
    };

    engine.resize(1, 1, 1);
    return engine;
  }

  window.M30Engine = { create: create };
})();
