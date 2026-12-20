(function () {
  "use strict";

  var FP = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

  var NOISE = `float hash3(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i + vec3(0.0, 0.0, 0.0)), hash3(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash3(i + vec3(0.0, 1.0, 0.0)), hash3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0.0, 0.0, 1.0)), hash3(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash3(i + vec3(0.0, 1.0, 1.0)), hash3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return s;
}`;

  var SKY_VS = `precision highp float;
attribute vec3 aDir;
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
uniform mat4 uSkyVP;
uniform float uTime;
uniform float uPointScale;
varying vec3 vColor;
varying float vAlpha;
varying float vBig;
void main() {
  gl_Position = uSkyVP * vec4(aDir * 80.0, 1.0);
  gl_PointSize = aSize * uPointScale;
  float tw = 0.74 + 0.26 * sin(uTime * 1.15 + aPhase * 19.0);
  vColor = aColor;
  vAlpha = tw;
  vBig = smoothstep(3.3, 4.7, aSize);
}`;

  var SKY_FS = FP + `
varying vec3 vColor;
varying float vAlpha;
varying float vBig;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c) * 2.0;
  if (d > 1.0) discard;
  float a = pow(1.0 - d, 1.7);
  float cx = abs(c.x);
  float cy = abs(c.y);
  float spike = max(exp(-cx * 42.0) * exp(-cy * 5.0), exp(-cy * 42.0) * exp(-cx * 5.0));
  float glint = spike * vBig * 0.62;
  vec3 col = vColor * (a + glint) * vAlpha;
  gl_FragColor = vec4(col, a * vAlpha);
}`;

  var GALAXY_VS = `precision highp float;
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

  var GALAXY_FS = FP + NOISE + `
uniform vec3 uGalNormal;
uniform vec3 uGalCore;
uniform float uSeed;
varying vec2 vUv;
void main() {
  float lon = (vUv.x * 2.0 - 1.0) * 3.14159265359;
  float lat = (vUv.y - 0.5) * 3.14159265359;
  vec3 dir = normalize(vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon)));
  float glat = dot(dir, uGalNormal);
  float band = exp(-glat * glat / 0.009);
  float halo = exp(-glat * glat / 0.06);
  float n1 = fbm(dir * 4.0 + uSeed);
  float n2 = fbm(dir * 9.5 + vec3(3.7, 1.1, 8.3) + uSeed * 1.3);
  float n3 = fbm(dir * 22.0 + vec3(9.1, 4.4, 2.6) + uSeed * 0.7);
  float n4 = fbm(dir * 46.0 + vec3(2.3, 7.4, 5.5) + uSeed * 1.9);
  float clouds = smoothstep(0.28, 0.74, n1 * 0.38 + n2 * 0.34 + n3 * 0.20 + n4 * 0.08);
  float knots = smoothstep(0.48, 0.74, n2 * 0.44 + n3 * 0.34 + n4 * 0.22);
  float dustField = fbm(dir * 9.5 + vec3(1.7, 6.2, 3.9) + uSeed * 2.1);
  float dust = smoothstep(0.46, 0.66, dustField);
  float lanes = 1.0 - dust * (0.22 + 0.38 * band);
  float granule = 0.68 + 0.32 * smoothstep(0.32, 0.68, n4);
  float dc = max(dot(dir, uGalCore), 0.0);
  float coreTight = pow(dc, 36.0);
  float coreBroad = pow(dc, 14.0);
  vec3 col = vec3(0.005, 0.007, 0.018);
  vec3 cool = vec3(0.085, 0.125, 0.28);
  vec3 pale = vec3(0.36, 0.44, 0.64);
  vec3 violet = vec3(0.17, 0.11, 0.27);
  vec3 warm = vec3(0.66, 0.50, 0.34);
  float density = band * (0.22 + 0.78 * clouds) * granule;
  vec3 neb = mix(cool, violet, smoothstep(0.42, 0.72, n1) * 0.5);
  neb = mix(neb, pale, knots * 0.42);
  neb = mix(neb, warm, clamp(coreBroad * 0.55 + coreTight * 0.55, 0.0, 1.0));
  col += neb * density * lanes * 0.70;
  col += pale * band * knots * lanes * granule * 0.16;
  col += warm * (coreTight * 0.40 + coreBroad * 0.07) * (0.45 + 0.55 * knots) * lanes;
  col += cool * halo * (0.25 + 0.5 * n1) * 0.09;
  gl_FragColor = vec4(col, 1.0);
}`;

  var BG_VS = `precision highp float;
attribute vec2 aPos;
varying vec2 vNdc;
void main() {
  vNdc = aPos;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`;

  var BG_FS = FP + `
uniform sampler2D uTex;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uForward;
uniform vec2 uTan;
varying vec2 vNdc;
void main() {
  vec3 dir = normalize(uForward + uRight * (vNdc.x * uTan.x) + uUp * (vNdc.y * uTan.y));
  float lon = atan(dir.z, dir.x);
  float lat = asin(clamp(dir.y, -1.0, 1.0));
  vec2 uv = vec2(lon / 6.28318530718 + 0.5, lat / 3.14159265359 + 0.5);
  vec3 col = texture2D(uTex, uv).rgb;
  gl_FragColor = vec4(col, 1.0);
}`;

  var ORBIT_VS = `precision highp float;
attribute vec3 aPos;
uniform mat4 uVP;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

  var ORBIT_FS = FP + `
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  gl_FragColor = vec4(uColor * uAlpha, uAlpha);
}`;

  var HALO_VS = `precision highp float;
attribute vec2 aCorner;
uniform vec2 uCenter;
uniform vec2 uSize;
varying vec2 vUV;
void main() {
  vUV = aCorner;
  gl_Position = vec4(uCenter + aCorner * uSize, 0.0, 1.0);
}`;

  var HALO_FS = FP + `
uniform float uTime;
uniform float uIntensity;
uniform vec3 uHaloA;
uniform vec3 uHaloB;
varying vec2 vUV;
void main() {
  float d = length(vUV);
  if (d > 1.0) discard;
  float a = atan(vUV.y, vUV.x);
  float core = exp(-d * d * 7.5);
  float glow = pow(max(0.0, 1.0 - d), 4.0);
  float rayA = pow(abs(sin(a * 3.0 + 0.6 + sin(uTime * 0.09) * 0.3)), 22.0);
  float rayB = pow(abs(sin(a * 5.0 + 1.7)), 34.0);
  float rays = (rayA + 0.55 * rayB) * pow(max(0.0, 1.0 - d), 2.8);
  float alpha = clamp(core * 0.66 + glow * 0.28 + rays * 0.12, 0.0, 1.0) * uIntensity;
  vec3 col = mix(uHaloA, uHaloB, core);
  gl_FragColor = vec4(col * alpha, alpha);
}`;

  var SPHERE_VS = `precision highp float;
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uVP;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = (uModel * vec4(aNormal, 0.0)).xyz;
  vObj = aPos;
  gl_Position = uVP * w;
}`;

  var SUN_FS = FP + NOISE + `
uniform vec3 uCamPos;
uniform float uTime;
uniform vec3 uStarDeep;
uniform vec3 uStarMid;
uniform vec3 uStarHot;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vN);
  vec3 V = normalize(uCamPos - vW);
  float mu = max(dot(N, V), 0.0);
  float n = fbm(p * 4.2 + vec3(uTime * 0.035, 0.0, uTime * 0.02));
  float cells = fbm(p * 10.5 - vec3(uTime * 0.03, 0.0, 0.0));
  float t = clamp(mu * 0.78 + (n - 0.5) * 0.62 + 0.22, 0.0, 1.0);
  vec3 col = mix(uStarDeep, uStarMid, smoothstep(0.08, 0.6, t));
  col = mix(col, uStarHot, smoothstep(0.52, 0.96, t));
  col *= 0.82 + 0.4 * n + 0.16 * cells;
  col *= mix(0.68, 1.14, pow(mu, 0.45));
  gl_FragColor = vec4(col, 1.0);
}`;

  var PLANET_FS = FP + NOISE + `
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
uniform vec3 uAtmo;
uniform vec3 uCamPos;
uniform float uType;
uniform float uSeed;
uniform float uTime;
uniform float uAtmoStr;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vN);
  vec3 L = normalize(-vW);
  vec3 V = normalize(uCamPos - vW);
  float ndl = dot(N, L);
  float day = smoothstep(-0.14, 0.3, ndl);
  vec3 col = uColA;
  float bright = 1.0;
  if (uType < 0.5) {
    float n = fbm(p * 3.2 + uSeed * 5.3);
    float n2 = fbm(p * 9.0 + uSeed * 2.1);
    col = mix(uColA, uColB, smoothstep(0.32, 0.68, n));
    col = mix(col, uColC, smoothstep(0.55, 0.8, n2) * 0.55);
    float crater = smoothstep(0.62, 0.72, vnoise(p * 16.0 + uSeed * 4.0));
    col *= 1.0 - crater * 0.28;
  } else if (uType < 1.5) {
    float n = fbm(p * 2.6 + uSeed * 3.7);
    float land = smoothstep(0.5, 0.6, n);
    col = mix(uColA, uColB, land);
    col = mix(col, uColC, smoothstep(0.64, 0.84, land) * 0.5);
    float ice = smoothstep(0.78, 0.9, abs(p.y) + fbm(p * 4.0 + uSeed) * 0.12);
    col = mix(col, uColC, ice);
    float cl = fbm(p * 4.2 + vec3(uTime * 0.02, 0.0, 0.0) + uSeed * 6.0);
    float cloud = smoothstep(0.54, 0.7, cl) * (1.0 - ice * 0.5);
    col = mix(col, vec3(0.95, 0.97, 1.0), cloud * 0.72);
  } else if (uType < 2.5) {
    float warp = fbm(p * 2.2 + uSeed * 4.1) - 0.5;
    float band = sin(p.y * 13.0 + warp * 3.6 + uSeed);
    float band2 = sin(p.y * 31.0 - warp * 5.0 + uSeed * 2.0);
    col = mix(uColA, uColB, smoothstep(-0.55, 0.55, band));
    col = mix(col, uColC, smoothstep(0.35, 0.9, band2 * 0.5 + 0.5) * 0.32);
    float storm = smoothstep(0.72, 0.86, fbm(p * 3.4 + uSeed * 7.0));
    col = mix(col, uColB * 1.15, storm * 0.45);
    bright = 1.03;
  } else {
    float n = fbm(p * 3.4 + uSeed * 4.9);
    float n2 = fbm(p * 8.0 - uSeed * 2.0);
    col = mix(uColA, uColB, smoothstep(0.3, 0.7, n));
    col = mix(col, uColC, smoothstep(0.5, 0.75, n2) * 0.6);
    float crack = smoothstep(0.78, 0.86, vnoise(vec3(p.x * 7.0, p.y * 18.0, p.z * 7.0) + uSeed));
    col = mix(col, uColC * 0.75, crack * 0.55);
    bright = 1.05;
  }
  float lit = 0.045 + 1.05 * day * (0.38 + 0.62 * max(ndl, 0.0));
  vec3 outc = col * lit * bright;
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float rim = fres * (0.18 + 0.82 * day);
  outc += uAtmo * rim * uAtmoStr;
  outc += uAtmo * 0.07 * smoothstep(-0.2, 0.25, ndl) * (1.0 - max(ndl, 0.0));
  gl_FragColor = vec4(outc, 1.0);
}`;

  var ADRIAN_FS = FP + NOISE + `
uniform vec3 uAtmo;
uniform vec3 uCamPos;
uniform float uSeed;
uniform float uTime;
uniform float uAtmoStr;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vN);
  vec3 L = normalize(-vW);
  vec3 V = normalize(uCamPos - vW);
  float ndl = dot(N, L);
  float wrap = smoothstep(-0.16, 0.29, ndl);
  float t = uTime;

  float lat = asin(clamp(p.y, -1.0, 1.0));

  // Gran deformación de dominio: convierte la esfera en un flujo marmolado.
  vec3 w1 = vec3(
    fbm(p * 1.9 + uSeed),
    fbm(p * 1.9 + vec3(4.7, 1.3, 8.9) + uSeed),
    fbm(p * 1.9 + vec3(9.3, 6.1, 2.4) + uSeed)
  ) - 0.5;
  vec3 q = normalize(p + w1 * 1.08);

  // Cizalladura zonal: cada franja gira a distinto ritmo y retuerce los remolinos.
  float twist = lat * 1.75 + 0.55 * sin(lat * 5.0 + w1.x * 4.0) + t * 0.018;
  float ct = cos(twist);
  float st = sin(twist);
  q.xz = vec2(ct * q.x - st * q.z, st * q.x + ct * q.z);
  q = normalize(q);

  vec3 w2 = vec3(
    fbm(q * 3.8 + vec3(0.0, 0.0, t * 0.022) + uSeed * 1.9),
    fbm(q * 3.8 + vec3(4.3, 2.2, 7.7) + uSeed * 1.9),
    fbm(q * 3.8 + vec3(8.1, 5.5, 1.1) + uSeed * 1.9)
  ) - 0.5;
  q = normalize(q + w2 * 0.64);

  float base = fbm(q * 2.4 + uSeed * 2.4);
  float fine = fbm(q * 6.8 + w2 * 2.7 + vec3(t * 0.026, 0.0, 0.0) + uSeed * 0.9);
  float micro = fbm(q * 14.5 + w1 * 3.4 - vec3(0.0, t * 0.02, 0.0) + uSeed * 2.2);
  float field = base * 0.58 + fine * 0.30 + micro * 0.12;

  // Grandes regiones ocres / tostadas, con bordes deshilachados por la turbulencia.
  float blobs = fbm(q * 1.28 + vec3(3.7, 1.2, 8.4) + uSeed * 0.9);
  float secondary = fbm(q * 1.62 + vec3(11.3, 5.4, 2.8) + uSeed * 1.25);
  float patches = max(smoothstep(0.48, 0.62, blobs), smoothstep(0.59, 0.71, secondary) * 0.85);
  float brightWisps = smoothstep(0.58, 0.76, fine * 0.62 + micro * 0.46);
  float darkVeins = smoothstep(0.50, 0.68, fbm(q * 5.2 + uSeed * 3.1 + w2 * 2.1 + vec3(0.0, 4.0, 0.0)));

  vec3 deep = vec3(0.012, 0.105, 0.060);
  vec3 emerald = vec3(0.090, 0.500, 0.185);
  vec3 lime = vec3(0.650, 0.960, 0.150);
  vec3 acid = vec3(0.900, 1.000, 0.380);
  vec3 ochre = vec3(0.840, 0.530, 0.120);
  vec3 brown = vec3(0.430, 0.200, 0.065);

  vec3 col = mix(deep, emerald, smoothstep(0.18, 0.56, field));
  col = mix(col, lime, smoothstep(0.38, 0.74, field) * 0.94);
  col = mix(col, acid, brightWisps * 0.64 * (1.0 - patches * 0.6));

  vec3 och = mix(brown, ochre, smoothstep(0.26, 0.70, fine * 0.65 + micro * 0.35));
  col = mix(col, och, patches * 0.92);
  col = mix(col, vec3(0.98, 0.74, 0.20), brightWisps * patches * 0.34);
  col *= 1.0 - 0.34 * darkVeins * (1.0 - patches * 0.45);

  float lit = 0.022 + wrap * (0.56 + 1.02 * max(ndl, 0.0));
  vec3 outc = col * lit;

  // Dispersión y brillo biológico en el limbo: el planeta parece iluminarse por dentro.
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  outc += uAtmo * fres * (0.22 + 0.78 * wrap) * uAtmoStr * 1.65;
  outc += vec3(0.18, 0.34, 0.05) * wrap * 0.10;
  gl_FragColor = vec4(outc, 1.0);
}`;

  var ERID_FS = FP + NOISE + `
uniform vec3 uAtmo;
uniform vec3 uCamPos;
uniform float uSeed;
uniform float uTime;
uniform float uAtmoStr;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 p = normalize(vObj);
  vec3 N = normalize(vN);
  vec3 L = normalize(-vW);
  vec3 V = normalize(uCamPos - vW);
  float ndl = dot(N, L);
  float wrap = smoothstep(-0.17, 0.30, ndl);
  float t = uTime;

  float lat = asin(clamp(p.y, -1.0, 1.0));

  // Flujo de nubes de amoniaco: remolinos azules con bandas y nubes altas.
  vec3 w1 = vec3(
    fbm(p * 1.85 + uSeed),
    fbm(p * 1.85 + vec3(4.7, 1.3, 8.9) + uSeed),
    fbm(p * 1.85 + vec3(9.3, 6.1, 2.4) + uSeed)
  ) - 0.5;
  vec3 q = normalize(p + w1 * 1.05);

  float twist = lat * 2.15 + 0.55 * sin(lat * 5.4 + w1.x * 4.2) + t * 0.014;
  float ct = cos(twist);
  float st = sin(twist);
  q.xz = vec2(ct * q.x - st * q.z, st * q.x + ct * q.z);
  q = normalize(q);

  vec3 w2 = vec3(
    fbm(q * 3.6 + vec3(0.0, 0.0, t * 0.018) + uSeed * 1.9),
    fbm(q * 3.6 + vec3(4.3, 2.2, 7.7) + uSeed * 1.9),
    fbm(q * 3.6 + vec3(8.1, 5.5, 1.1) + uSeed * 1.9)
  ) - 0.5;
  q = normalize(q + w2 * 0.62);

  float base = fbm(q * 2.2 + uSeed * 2.2);
  float fine = fbm(q * 6.4 + w2 * 2.6 + vec3(t * 0.022, 0.0, 0.0) + uSeed * 0.9);
  float micro = fbm(q * 13.5 + w1 * 3.2 - vec3(0.0, t * 0.016, 0.0) + uSeed * 2.4);
  float field = base * 0.52 + fine * 0.32 + micro * 0.16;

  float bands = sin(lat * 6.5 + w1.y * 3.3 + field * 2.2 + t * 0.012);
  float stormField = fbm(q * 1.5 + vec3(2.1, 5.3, 7.7) + uSeed * 1.1);
  float storm = smoothstep(0.52, 0.69, stormField);
  float wisps = smoothstep(0.55, 0.76, fine * 0.60 + micro * 0.46);
  float speck = smoothstep(0.56, 0.78, fbm(q * 20.0 + w1 * 3.5 + vec3(0.0, 0.0, t * 0.012) + uSeed * 1.7));
  float veins = smoothstep(0.52, 0.70, fbm(q * 5.4 + uSeed * 3.0 + w2 * 2.0 + vec3(0.0, 3.0, 0.0)));

  vec3 abyss = vec3(0.004, 0.014, 0.045);
  vec3 navy = vec3(0.014, 0.070, 0.190);
  vec3 cobalt = vec3(0.030, 0.230, 0.500);
  vec3 azure = vec3(0.080, 0.500, 0.840);
  vec3 cyan = vec3(0.300, 0.790, 0.980);
  vec3 pale = vec3(0.860, 0.970, 1.000);

  vec3 col = mix(abyss, navy, smoothstep(0.14, 0.44, field));
  col = mix(col, cobalt, smoothstep(0.26, 0.60, field) * 0.96);
  col = mix(col, azure, smoothstep(0.44, 0.76, field) * 0.86);
  col = mix(col, cyan, wisps * 0.72 * (1.0 - storm * 0.20));
  col = mix(col, pale, wisps * speck * 0.74);
  col = mix(col, cyan * 0.96 + pale * 0.22, storm * 0.68 * (0.62 + 0.38 * fine));
  col = mix(col, navy * 0.72, smoothstep(0.22, 0.82, bands) * 0.26);
  col *= 0.86 + 0.22 * smoothstep(-0.5, 0.7, bands);
  col *= 1.0 - 0.28 * veins;

  float lit = 0.020 + wrap * (0.66 + 1.12 * max(ndl, 0.0));
  vec3 outc = col * lit;

  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
  outc += uAtmo * fres * (0.25 + 0.75 * wrap) * uAtmoStr * 1.85;
  outc += vec3(0.05, 0.24, 0.42) * wrap * 0.18;
  outc += uAtmo * 0.08 * wrap * (0.5 + 0.5 * fine);
  gl_FragColor = vec4(outc, 1.0);
}`;

  var ERING_FS = FP + NOISE + `
uniform vec3 uCamPos;
uniform float uSeed;
uniform float uOpacity;
varying vec3 vObj;
float g(float x, float c, float w) {
  float d = (x - c) / w;
  return exp(-d * d);
}
void main() {
  float rn = length(vObj.xz);
  float t = clamp((rn - 0.4) / 0.6, 0.0, 1.0);
  float rE = 1.25 + t * 1.9;
  float ang = atan(vObj.z, vObj.x);

  float ice = g(t, 0.075, 0.018) * 1.0 + g(t, 0.105, 0.010) * 0.55 + g(t, 0.200, 0.014) * 0.9 + g(t, 0.235, 0.009) * 0.5 + g(t, 0.305, 0.012) * 0.45 + g(t, 0.585, 0.016) * 0.95 + g(t, 0.610, 0.012) * 0.48 + g(t, 0.780, 0.022) * 0.95 + g(t, 0.820, 0.012) * 0.5 + g(t, 0.930, 0.018) * 0.7 + g(t, 0.965, 0.010) * 0.35;
  float teal = g(t, 0.045, 0.028) * 0.40 + g(t, 0.130, 0.040) * 0.60 + g(t, 0.157, 0.022) * 0.35 + g(t, 0.270, 0.050) * 0.52 + g(t, 0.640, 0.042) * 0.62 + g(t, 0.850, 0.050) * 0.56 + g(t, 0.900, 0.060) * 0.30 + g(t, 0.930, 0.022) * 0.55 + g(t, 0.980, 0.030) * 0.30;
  float amber = g(t, 0.475, 0.009) * 1.0 + g(t, 0.475, 0.020) * 0.18;
  float dark = g(t, 0.365, 0.055) * 0.85 + g(t, 0.520, 0.045) * 0.80 + g(t, 0.710, 0.040) * 0.85 + g(t, 0.450, 0.020) * 0.40;

  float noise1 = vnoise(vec3(rE * 22.0 + uSeed, ang * 1.8, uSeed));
  float noise2 = vnoise(vec3(rE * 65.0 - uSeed * 3.0, ang * 1.1, 4.0));
  float fineMod = 0.76 + 0.24 * (noise1 * 0.58 + noise2 * 0.42);
  float ringlets = 0.80 + 0.20 * sin(t * 95.0 + noise1 * 7.0 + noise2 * 3.0);

  float body = 0.34;
  float alpha = (body * (0.60 + 0.40 * noise1) * ringlets) + teal * 0.64 * noise1 + ice * 0.88 * fineMod + amber * 1.0;
  alpha += 0.10 * teal * ringlets + 0.05 * body * ringlets;
  alpha *= 1.0 - dark * (0.70 + 0.22 * noise1);
  alpha *= smoothstep(0.0, 0.025, t) * (1.0 - smoothstep(0.955, 1.0, t));
  alpha = clamp(alpha * uOpacity, 0.0, 0.96);

  vec3 col = mix(vec3(0.035, 0.055, 0.070), vec3(0.120, 0.480, 0.680), clamp(teal * 0.9 + ice * 0.35, 0.0, 1.0));
  col = mix(col, vec3(0.540, 0.820, 0.950), clamp(ice * 0.95, 0.0, 1.0));
  col = mix(col, vec3(0.800, 0.960, 1.000), clamp(ice * 0.95 + teal * 0.15, 0.0, 1.0));
  col = mix(col, vec3(0.950, 0.550, 0.180), clamp(amber * 1.15, 0.0, 1.0));
  col = mix(col, vec3(0.035, 0.045, 0.055), clamp(dark * 0.75, 0.0, 1.0));

  gl_FragColor = vec4(col, alpha);
}`;

  var EGLOW_FS = FP + NOISE + `
uniform float uSeed;
uniform float uOpacity;
varying vec3 vObj;
void main() {
  float rn = length(vObj.xz);
  float t = clamp((rn - 0.24) / 0.76, 0.0, 1.0);
  float ang = atan(vObj.z, vObj.x);
  float n = vnoise(vec3(t * 9.0 + uSeed, ang * 1.4, 2.0));
  float peak = exp(-pow((t - 0.16) / 0.22, 2.0)) * 0.55;
  float outer = pow(max(0.0, 1.0 - t), 1.7) * 0.42;
  float alpha = clamp((peak + outer) * (0.72 + 0.28 * n) * uOpacity, 0.0, 1.0);
  vec3 col = mix(vec3(0.05, 0.30, 0.54), vec3(0.30, 0.80, 0.98), clamp(peak * 1.35, 0.0, 1.0));
  gl_FragColor = vec4(col * alpha, alpha);
}`;

  var SHIP_VS = `precision highp float;
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec2 aUV;
attribute float aMat;
uniform mat4 uModel;
uniform mat4 uVP;
varying vec3 vN;
varying vec3 vW;
varying vec3 vColor;
varying vec2 vUV;
varying float vMat;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = (uModel * vec4(aNormal, 0.0)).xyz;
  vColor = aColor;
  vUV = aUV;
  vMat = aMat;
  gl_Position = uVP * w;
}`;

  var SHIP_FS = FP + NOISE + `
uniform vec3 uCamPos;
uniform float uTime;
varying vec3 vN;
varying vec3 vW;
varying vec3 vColor;
varying vec2 vUV;
varying float vMat;
void main() {
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(-vW);
  float ndl = dot(N, L);
  float wrap = smoothstep(-0.18, 0.25, ndl);
  vec3 V = normalize(uCamPos - vW);
  vec3 base = vColor;
  vec3 col;

  if (vMat < 0.5) {
    float lu = smoothstep(0.47, 0.5, abs(fract(vUV.x * 12.0) - 0.5));
    float lv = smoothstep(0.485, 0.5, abs(fract(vUV.y * 8.0) - 0.5));
    float line = max(lu, lv) * 0.55;
    float grime = 0.86 + 0.14 * vnoise(vec3(vUV.x * 9.0, vUV.y * 26.0, 2.0));
    float scuff = smoothstep(0.60, 0.82, vnoise(vec3(vUV.x * 5.0, vUV.y * 10.0, 5.0)));
    col = base * grime * (1.0 - 0.34 * line) * (1.0 - 0.12 * scuff);
    col *= 0.06 + wrap * (0.42 + 0.82 * max(ndl, 0.0));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col += vec3(0.10, 0.13, 0.18) * fres * (0.25 + 0.75 * wrap);
  } else if (vMat < 1.5) {
    float gx = smoothstep(0.44, 0.5, abs(fract(vUV.x * 16.0) - 0.5));
    float gy = smoothstep(0.44, 0.5, abs(fract(vUV.y * 10.0) - 0.5));
    float grid = max(gx, gy);
    float cell = vnoise(vec3(floor(vUV.x * 16.0), floor(vUV.y * 10.0), 3.0));
    col = base * (0.74 + 0.36 * cell);
    col = mix(col, vec3(0.30, 0.38, 0.48), grid * 0.72);
    col *= 0.24 + 0.76 * wrap * (0.35 + 0.65 * max(ndl, 0.0));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.0);
    col += vec3(0.07, 0.11, 0.17) * fres;
  } else if (vMat < 2.5) {
    col = base * (0.16 + wrap * (0.45 + 0.82 * max(ndl, 0.0)));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
    col += base * fres * 0.55;
  } else {
    col = base * (0.72 + 0.28 * sin(uTime * 2.6 + vUV.x * 9.0));
  }

  gl_FragColor = vec4(col, 1.0);
}`;

  var BLIP_VS = `precision highp float;
attribute vec3 aPos;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec2 aUV;
attribute float aMat;
uniform mat4 uModel;
uniform mat4 uVP;
varying vec3 vN;
varying vec3 vW;
varying vec3 vObj;
varying vec3 vColor;
varying float vMat;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = (uModel * vec4(aNormal, 0.0)).xyz;
  vObj = aPos;
  vColor = aColor;
  vMat = aMat;
  gl_Position = uVP * w;
}`;

  var BLIP_FS = FP + NOISE + `
uniform vec3 uCamPos;
uniform float uTime;
varying vec3 vN;
varying vec3 vW;
varying vec3 vObj;
varying vec3 vColor;
varying float vMat;

float hexDist(vec2 p) {
  p = abs(p);
  return max(dot(p, vec2(0.8660254, 0.5)), p.y);
}

float xenPattern(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  float rnd = hash3(vec3(cell, 4.2));

  float hd = hexDist(f) * 2.0;
  float rings = abs(fract(hd * 5.0 + rnd) - 0.5) * 2.0;
  float ringGroove = smoothstep(0.30, 0.62, rings);

  vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * f;
  float k1 = abs(fract(q.x * (5.0 + floor(rnd * 3.0)) + rnd) - 0.5);
  float k2 = abs(fract(q.y * (5.0 + floor(fract(rnd * 7.13) * 3.0)) + 0.3) - 0.5);
  float stroke = smoothstep(0.32, 0.45, min(k1, k2));
  float frame = smoothstep(0.43, 0.48, max(abs(f.x), abs(f.y)));
  float maze = max(stroke, frame);

  return mix(maze, ringGroove, step(0.5, rnd));
}

void main() {
  vec3 N = normalize(vN);
  vec3 L = normalize(-vW);
  float ndl = dot(N, L);
  float wrap = smoothstep(-0.18, 0.22, ndl);
  vec3 V = normalize(uCamPos - vW);
  vec3 col;

  if (vMat < 0.5) {
    vec3 w = pow(abs(N), vec3(4.0));
    w /= (w.x + w.y + w.z + 0.0001);
    float pat = xenPattern(vObj.xy * 13.0) * w.z
      + xenPattern(vObj.xz * 13.0 + vec2(3.1, 1.7)) * w.y
      + xenPattern(vObj.yz * 13.0 + vec2(7.3, 2.9)) * w.x;
    float fine = xenPattern(vObj.xy * 29.0 + vec2(1.7, 5.3)) * w.z
      + xenPattern(vObj.xz * 29.0 + vec2(4.2, 8.1)) * w.y
      + xenPattern(vObj.yz * 29.0 + vec2(6.4, 0.7)) * w.x;
    float groove = clamp(max(pat * 0.86, fine * 0.56), 0.0, 1.0);
    float edge = smoothstep(0.02, 0.22, groove) * (1.0 - smoothstep(0.22, 0.55, groove));

    vec3 base = vColor;
    vec3 albedo = base * (0.78 + 0.30 * vnoise(vObj * 11.0));
    albedo = mix(albedo, albedo * vec3(0.22, 0.24, 0.28), groove * 0.85);
    float lit = 0.05 + wrap * (0.36 + 0.86 * max(ndl, 0.0));
    col = albedo * lit;
    col += vec3(0.34, 0.37, 0.42) * edge * 0.55 * (0.25 + 0.75 * wrap);

    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 38.0);
    col += vec3(1.0, 0.68, 0.42) * spec * 0.42 * wrap;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.7);
    col += vec3(0.13, 0.16, 0.21) * fres * (0.25 + 0.75 * wrap);
  } else if (vMat < 1.5) {
    vec3 base = vColor;
    float lit = 0.06 + wrap * (0.35 + 0.70 * max(ndl, 0.0));
    col = base * lit;
    vec3 H = normalize(L + V);
    col += vec3(0.8, 0.55, 0.32) * pow(max(dot(N, H), 0.0), 24.0) * 0.25 * wrap;
  } else {
    col = vColor * (0.75 + 0.25 * sin(uTime * 2.2));
  }

  gl_FragColor = vec4(col, 1.0);
}`;

  var PETROVA_PATH = `float petPulse(float u, float t) {
  float phase = fract(u - t * 0.21 + 0.08);
  return smoothstep(0.0, 0.09, phase) * (1.0 - smoothstep(0.09, 0.26, phase));
}

vec3 petPath(float u, vec3 dir, vec3 side, float endR, float bend, float lift, float t) {
  float a = u * 3.14159265359;
  float env = sin(a);
  float r = mix(1.24, endR, u) + 0.12 * sin(a * 2.0 + 0.4);
  r += env * (0.075 * sin(a * 3.1 - t * 1.15 + 0.6) + 0.03 * sin(a * 6.4 + t * 1.75));
  vec3 c = dir * r;
  float sideWob = 0.15 * env * sin(a * 2.8 - t * 1.25 + 0.35)
                + 0.065 * env * sin(a * 5.7 + t * 1.9 + 1.1)
                + 0.025 * env * sin(a * 9.2 - t * 2.6);
  c += side * (sin(a * 2.15 + 0.55) * bend - 0.42 * bend * sin(a) + sideWob);
  float liftWob = 0.11 * env * sin(a * 2.35 - t * 1.05 + 1.5)
                + 0.045 * env * sin(a * 5.1 + t * 1.65);
  c.y += lift * (sin(a) + 0.16 * sin(a * 2.0 + 1.0)) + liftWob;
  return c;
}`;

  var PETROVA_RIBBON_VS = `precision highp float;
attribute float aU;
attribute float aV;
uniform mat4 uVP;
uniform vec3 uCamPos;
uniform vec3 uDir;
uniform vec3 uSide;
uniform float uEndR;
uniform float uBend;
uniform float uLift;
uniform float uWidth;
uniform float uTime;
varying vec2 vUV;
${PETROVA_PATH}
void main() {
  float u = aU;
  vec3 c = petPath(u, uDir, uSide, uEndR, uBend, uLift, uTime);
  float wf = mix(0.16, 0.86, smoothstep(0.0, 0.55, u)) + 0.42 * smoothstep(0.55, 1.0, u);
  float wob = 1.0
    + 0.17 * sin(u * 12.0 - uTime * 1.7 + uWidth * 3.0)
    + 0.07 * sin(u * 25.0 + uTime * 2.3 - uWidth * 2.0);
  vec3 p = c + uSide * (aV * uWidth * wf * wob);
  vUV = vec2(u, aV);
  gl_Position = uVP * vec4(p, 1.0);
}`;

  var PETROVA_RIBBON_FS = FP + NOISE + `
uniform float uTime;
uniform float uIntensity;
uniform float uLayer;
uniform vec3 uColA;
uniform vec3 uColB;
uniform vec3 uColC;
varying vec2 vUV;
void main() {
  float u = vUV.x;
  float v = vUV.y;
  float edge = 1.0 - smoothstep(0.25, 1.0, abs(v));
  float phase = fract(u - uTime * 0.21 + 0.08);
  float pulse = smoothstep(0.0, 0.09, phase) * (1.0 - smoothstep(0.09, 0.26, phase));
  vec3 q = vec3(v * 1.5, u * 3.4 - uTime * 0.11, uTime * 0.03);
  float f1 = fbm(q * 2.1);
  vec3 warp = vec3(fbm(q * 3.0 + vec3(1.3, 4.1, 7.7)), fbm(q * 2.6 + vec3(5.7, 2.3, 9.1)), fbm(q * 2.3 + vec3(9.1, 6.4, 3.2))) - 0.5;
  float f2 = fbm(vec3(v * 2.9 + warp.x * 1.9, u * 5.4 - uTime * 0.20 + warp.y * 1.3, 2.0));
  float f3 = fbm(vec3(v * 5.1 + warp.y * 2.5, u * 9.0 - uTime * 0.30 + warp.x * 1.7, 5.0));
  float strands = sin((v * 3.5 + warp.x * 2.8 + f2 * 1.5 - uTime * 0.55) * 3.14159265);
  float wisps = pow(max(0.0, 1.0 - abs(strands) * 1.25), 3.0);
  float stream = 0.5 + 0.5 * sin(u * 15.0 - uTime * 5.2 + v * 2.2 + f2 * 2.6);
  float hot = smoothstep(0.56, 0.78, f2 * 0.55 + f3 * 0.45);
  float alpha;
  vec3 col;
  if (uLayer < 0.5) {
    float n = fbm(vec3(v * 1.8, u * 3.0 - uTime * 0.085, uTime * 0.018));
    alpha = edge * edge * (0.18 + 0.28 * n + 0.16 * pulse);
    col = mix(uColA, uColB, clamp(n * 0.65 + pulse * 0.3, 0.0, 1.0));
  } else if (uLayer < 1.5) {
    float n = f2 * 0.6 + f1 * 0.4;
    alpha = edge * (0.22 + 0.40 * n) * (0.45 + 0.55 * wisps) * (0.28 + 0.72 * pulse)
          + edge * hot * (0.18 + 0.22 * pulse);
    alpha *= 0.86 + 0.28 * stream;
    col = mix(uColA, uColB, smoothstep(0.3, 0.75, f1));
    col = mix(col, uColC, clamp(wisps * 0.62 + hot * 0.36 + pulse * 0.34 + stream * 0.08, 0.0, 1.0));
  } else {
    alpha = edge * edge * (wisps * 0.62 + hot * 0.46) * (0.30 + 0.70 * f3);
    alpha *= 0.72 + 0.62 * pulse + 0.25 * stream;
    col = mix(uColB, uColC, clamp(wisps * 0.74 + hot * 0.52 + pulse * 0.4, 0.0, 1.0));
  }
  float ends = smoothstep(0.0, 0.055, u) * (1.0 - smoothstep(0.91, 1.0, u));
  alpha *= ends * uIntensity;
  gl_FragColor = vec4(col * alpha, alpha);
}`;

  var PETROVA_PARTS_VS = `precision highp float;
attribute float aU;
attribute vec3 aOffset;
attribute vec3 aParams;
attribute float aKind;
uniform mat4 uVP;
uniform vec3 uCamPos;
uniform vec3 uDir;
uniform vec3 uSide;
uniform vec3 uPlanetPos;
uniform float uEndR;
uniform float uBend;
uniform float uLift;
uniform float uTime;
uniform float uFocalPx;
uniform float uMaxPoint;
uniform float uIntensity;
varying vec3 vColorA;
varying vec3 vColorB;
varying float vAlpha;
varying float vBig;
${PETROVA_PATH}
void main() {
  vec3 pos;
  float size = aParams.x;
  float bright = aParams.y;
  float seed = abs(aParams.z);
  float kind = aKind;
  float tw = 1.0;
  if (kind < 0.5) {
    float sgn = aParams.z < 0.0 ? -1.0 : 1.0;
    float cls = fract(seed * 7.31);
    float fast = step(0.72, cls) * 0.035;
    float speed = sgn < 0.0 ? -(0.016 + 0.024 * cls) : (0.055 + 0.10 * cls + fast);
    float u = fract(aU + uTime * speed);
    vec3 c = petPath(u, uDir, uSide, uEndR, uBend, uLift, uTime);
    float wf = mix(0.16, 1.05, smoothstep(0.0, 0.80, u)) + 0.55 * smoothstep(0.72, 1.0, u);
    float ang = aOffset.z * 6.28318 + uTime * (0.55 + 0.85 * seed) * (fract(seed * 5.7) - 0.5);
    float radWob = 1.0 + 0.14 * sin(uTime * (0.6 + 1.1 * seed) + seed * 23.0);
    vec2 cr = vec2(cos(ang), sin(ang)) * length(aOffset.xy) * radWob;
    pos = c + uSide * (cr.x * wf * 1.25) + vec3(0.0, 1.0, 0.0) * (cr.y * wf * 0.8) + uDir * (aOffset.z * 0.35);
    float ends = smoothstep(0.0, 0.04, u) * (1.0 - smoothstep(0.94, 1.0, u));
    bright *= ends;
    bright *= 0.82 + 0.55 * petPulse(u, uTime);
    tw = 0.65 + 0.35 * sin(uTime * (1.5 + 3.2 * fract(seed * 5.3)) + seed * 31.0);
  } else {
    vec3 off = normalize(aOffset + vec3(0.0, 0.0001, 0.0));
    float rad = 0.42 + fract(aParams.z * 9.7) * 2.3;
    float swirl = uTime * (0.09 + 0.15 * fract(seed * 4.3)) * (fract(seed * 8.1) > 0.5 ? 1.0 : -1.0);
    float cs = cos(swirl), sn = sin(swirl);
    float breathe = 1.0 + 0.09 * sin(uTime * (0.35 + 0.35 * seed) + seed * 19.0);
    vec3 o = vec3(off.x * cs - off.z * sn, off.y, off.x * sn + off.z * cs) * rad * breathe;
    o.y *= 0.78;
    pos = uPlanetPos + o + vec3(
      sin(uTime * 0.42 + seed * 9.0),
      cos(uTime * 0.34 + seed * 7.0),
      sin(uTime * 0.30 + seed * 13.0)
    ) * vec3(0.10, 0.08, 0.10);
    tw = 0.62 + 0.38 * sin(uTime * (1.35 + 2.6 * fract(seed * 6.1)) + seed * 17.0);
  }
  gl_Position = uVP * vec4(pos, 1.0);
  float dist = max(0.35, length(uCamPos - pos));
  gl_PointSize = clamp(size * uFocalPx / dist, 1.2, uMaxPoint);
  float pick = fract(seed * 11.3);
  vec3 deep = vec3(0.65, 0.04, 0.10);
  vec3 pink = vec3(1.0, 0.42, 0.55);
  vec3 hot = vec3(1.0, 0.90, 0.92);
  vColorA = mix(deep, pink, pick);
  vColorB = mix(pink, hot, fract(seed * 17.1));
  vAlpha = bright * tw * uIntensity;
  vBig = smoothstep(0.026, 0.068, size);
}`;

  var PETROVA_PARTS_FS = FP + `
varying vec3 vColorA;
varying vec3 vColorB;
varying float vAlpha;
varying float vBig;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = length(c);
  if (d > 1.0) discard;
  float core = exp(-d * d * 13.0);
  float disc = 1.0 - smoothstep(0.62, 1.0, d);
  float ring = smoothstep(0.28, 0.44, d) * (1.0 - smoothstep(0.56, 0.74, d));
  float tex = 0.78 + 0.22 * sin(atan(c.y, c.x) * 5.0 + d * 10.0);
  float smallA = core * 1.15 + disc * 0.12;
  float bigA = disc * (0.30 + 0.24 * tex) + ring * 0.16 + core * 0.78;
  float a = mix(smallA, bigA, vBig) * vAlpha;
  if (a < 0.003) discard;
  vec3 col = mix(vColorA, vColorB, clamp(core + vBig * 0.28, 0.0, 1.0));
  gl_FragColor = vec4(col * a, a);
}`;

  var RING_VS = `precision highp float;
attribute vec3 aPos;
uniform mat4 uModel;
uniform mat4 uVP;
varying vec3 vObj;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vObj = aPos;
  gl_Position = uVP * w;
}`;

  var RING_FS = FP + NOISE + `
uniform vec3 uColA;
uniform vec3 uColB;
uniform float uSeed;
uniform float uOpacity;
varying vec3 vObj;
void main() {
  float r = length(vObj.xz);
  float t = clamp((r - 0.62) / 0.38, 0.0, 1.0);
  float ang = atan(vObj.z, vObj.x);
  float g1 = vnoise(vec3(t * 22.0 + uSeed, ang * 1.7, uSeed));
  float g2 = vnoise(vec3(t * 58.0 - uSeed * 3.0, ang * 1.1, 4.0));
  float bands = 0.55 + 0.45 * sin(t * 34.0 + uSeed) * sin(t * 11.0);
  float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.94, 1.0, t));
  float gap = 1.0 - 0.9 * (1.0 - smoothstep(0.018, 0.034, abs(t - 0.6)));
  float alpha = uOpacity * (0.22 + 0.5 * g1 + 0.28 * g2) * bands * edge * gap;
  alpha = clamp(alpha, 0.0, 0.92);
  vec3 col = mix(uColA, uColB, smoothstep(0.25, 0.8, g1));
  gl_FragColor = vec4(col, alpha);
}`;

  window.HMShaders = {
    skyVS: SKY_VS,
    skyFS: SKY_FS,
    galaxyVS: GALAXY_VS,
    galaxyFS: GALAXY_FS,
    bgVS: BG_VS,
    bgFS: BG_FS,
    orbitVS: ORBIT_VS,
    orbitFS: ORBIT_FS,
    haloVS: HALO_VS,
    haloFS: HALO_FS,
    sphereVS: SPHERE_VS,
    sunFS: SUN_FS,
    planetFS: PLANET_FS,
    adrianFS: ADRIAN_FS,
    eridFS: ERID_FS,
    ringVS: RING_VS,
    ringFS: RING_FS,
    eringFS: ERING_FS,
    eglowFS: EGLOW_FS,
    shipVS: SHIP_VS,
    shipFS: SHIP_FS,
    blipVS: BLIP_VS,
    blipFS: BLIP_FS,
    petrovaRibbonVS: PETROVA_RIBBON_VS,
    petrovaRibbonFS: PETROVA_RIBBON_FS,
    petrovaPartsVS: PETROVA_PARTS_VS,
    petrovaPartsFS: PETROVA_PARTS_FS
  };
})();
