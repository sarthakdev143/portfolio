// components/world/shader.ts
// The whole lake is one fragment shader. Nothing in it is a mesh: the sky, the water,
// the standing words and the drop are all found by analytic ray intersection, so the
// reflections, the refraction through the drop and the fog agree with one another the
// way they do in a photograph. Ripples are summed wave packets (a ring buffer of 32),
// so they cost the same at any resolution.

export const MAX_RIPPLES = 32;
export const MAX_LIGHTS = 8;

export const VERTEX = /* glsl */ `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCamPos, uCamF, uCamR, uCamU;
uniform float uTanHalf;

uniform sampler2D uMonTex0, uMonTex1;
uniform vec4 uMon0, uMon1;      // cap height, distance (z), x offset, sink (0 standing, 1 under)
uniform float uMonAsp0, uMonAsp1; // texture width / height
uniform float uMonOn0, uMonOn1;

uniform vec4 uRip[${MAX_RIPPLES}];
uniform int uRipN;
uniform vec4 uDrop;             // centre, radius (0: none)
uniform vec4 uLights[${MAX_LIGHTS}];
uniform int uLightN;
uniform vec3 uLampCol;

uniform vec3 uSkyTop, uSkyHor, uFog, uSunDir, uSunCol, uDeep, uInk;
uniform float uFogA, uFogD, uStars, uExposure, uMist, uDropWob;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
  return s;
}

float fbm2(vec2 p) { return 0.62 * vnoise(p) + 0.38 * vnoise(p * 2.03 + vec2(17.1, 9.2)); }

// Value noise and its gradient, analytically.
vec3 noised(vec2 x) {
  vec2 i = floor(x), f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = h21(i), b = h21(i + vec2(1, 0)), c = h21(i + vec2(0, 1)), d = h21(i + vec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx));
}

// The sky along a ray. Reflections skip the cloud streaks (they're lost in the ripples).
vec3 sky(vec3 rd, bool clouds) {
  float y = max(rd.y, 0.0);
  vec3 c = mix(uSkyHor, uSkyTop, pow(smoothstep(0.0, 0.62, y), 0.72));
  float s = max(dot(rd, uSunDir), 0.0);
  c += uSunCol * (pow(s, 5.0) * 0.10 + pow(s, 40.0) * 0.16 + pow(s, 700.0) * 0.9 + pow(s, 9000.0) * 2.5);
  if (clouds) {
    vec2 q = rd.xz / (rd.y + 0.06);
    float cl = fbm(q * 0.22 + vec2(uTime * 0.003, 0.0));
    c = mix(c, c * 1.05 + 0.012, smoothstep(0.5, 0.85, cl) * smoothstep(0.02, 0.3, y) * 0.7);
  }
  if (uStars > 0.0) {
    vec2 g = vec2(atan(rd.x, -rd.z), asin(clamp(rd.y, -1.0, 1.0))) * 260.0;
    vec2 cell = floor(g);
    float h = h21(cell);
    float d = length(fract(g) - 0.5);
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
    c += vec3(0.85, 0.9, 1.0) * step(0.9965, h) * smoothstep(0.32, 0.0, d) * tw * uStars * smoothstep(0.02, 0.25, y);
  }
  c = mix(c, uFog, exp(-y * 22.0) * 0.75);
  return c;
}

// A standing word: a vertical plane at z = -M.y, cap height M.x, x offset M.z.
// Returns (coverage, distance, blurred coverage, the word's height); bias softens it
// (reflections are softer than the thing reflected).
vec4 monHit(vec3 ro, vec3 rd, sampler2D tex, vec4 M, float asp, float on, float bias) {
  if (on <= 0.0 || rd.z > -1e-4) return vec4(0.0, 1e9, 0.0, 1.0);
  float t = (-M.y - ro.z) / rd.z;
  if (t <= 0.0) return vec4(0.0, 1e9, 0.0, 1.0);
  vec3 p = ro + rd * t;
  float w = M.x * asp;
  vec2 uv = vec2((p.x - M.z) / w + 0.5, p.y / M.x + M.w);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || p.y < 0.0) return vec4(0.0, 1e9, 0.0, 1.0);
  // Texels per screen pixel, plus a little: the word's edges stay soft at any render
  // scale instead of stair-stepping when the canvas is upscaled.
  float tpp = 512.0 * t * 2.0 * uTanHalf / (M.x * uRes.y);
  float lod = clamp(log2(max(tpp, 1e-4)) + 0.6 + bias, 0.0, 6.0);
  vec2 st = vec2(uv.x, 1.0 - uv.y);
  float cov = textureLod(tex, st, lod).r;
  return vec4(cov * on, t, 0.0, M.x * 0.94);
}
vec4 monuments(vec3 ro, vec3 rd, float bias) {
  vec4 a = monHit(ro, rd, uMonTex0, uMon0, uMonAsp0, uMonOn0, bias);
  vec4 b = monHit(ro, rd, uMonTex1, uMon1, uMonAsp1, uMonOn1, bias);
  float cov = 1.0 - (1.0 - a.x) * (1.0 - b.x);
  bool useA = a.x > 0.002 && (b.x <= 0.002 || a.y < b.y);
  vec4 n = useA ? a : b;
  return vec4(cov, (a.x > 0.002 || b.x > 0.002) ? n.y : 1e9, n.z, n.w);
}

// The words are stone: weathered, darker where the lake has wet them, a little sky on
// their upper faces.
vec3 monColor(vec3 ro, vec3 rd, vec4 m) {
  vec3 p = ro + rd * m.y;
  float h = clamp(p.y / max(m.w, 0.1), 0.0, 1.0);
  vec3 c = uInk;
  float streak = vnoise(vec2(p.x * 1.7, p.y * 0.12));
  float grain = vnoise(p.xy * 7.0);
  c *= 0.84 + 0.24 * streak + 0.08 * grain;
  c *= mix(0.72, 1.06, smoothstep(0.0, 0.5, h));
  c *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.32, p.y));
  c += uSkyTop * 0.07 * h;
  return c;
}

vec3 fogApply(vec3 c, vec3 ro, vec3 rd, float t) {
  float b = 0.55;
  float fy = abs(rd.y) < 1e-4 ? t : (1.0 - exp(-t * rd.y * b)) / (rd.y * b);
  float dens = uFogA * exp(-ro.y * b) * fy + t * uFogD;
  vec2 hp = (ro + rd * min(t, 90.0)).xz;
  dens *= 1.0 - uMist * 0.45 + uMist * 0.9 * fbm2(hp * 0.05 + vec2(uTime * 0.025, uTime * 0.01));
  float f = 1.0 - exp(-dens);
  vec3 fc = uFog + uSunCol * pow(max(dot(rd, uSunDir), 0.0), 6.0) * 0.10;
  return mix(c, fc, clamp(f, 0.0, 1.0));
}

// A lantern's glow along a ray: a hot core and a soft halo. w runs from the ray's origin
// to the lantern. Past ~0.08 rad the halo is below a 255th, so it's skipped.
float lampTerm(vec3 w, vec3 rd, float tmax) {
  float tp = dot(w, rd);
  if (tp < 0.0 || tp > tmax) return 0.0;
  float a2 = max(dot(w, w) - tp * tp, 0.0) / (tp * tp);
  if (a2 > 0.0064) return 0.0;
  return exp(-a2 / 3.24e-6) * 2.6 + 0.03 / (1.0 + a2 / 3.025e-5);
}

vec3 lamps(vec3 ro, vec3 rd, float tmax) {
  float acc = 0.0;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightN) break;
    vec4 L = uLights[i];
    acc += L.w * lampTerm(L.xyz - ro, rd, tmax);
  }
  return uLampCol * acc;
}

// For a point p on the water, one pass over the lanterns: their glints along the
// reflected ray rr, the warm pools they cast on the water around p, and their glow along
// the view ray (ro, rd) up to tmax.
void lampsAtWater(vec3 ro, vec3 rd, float tmax, vec3 p, vec3 rr, out vec3 glint, out vec3 pool, out vec3 direct) {
  float g = 0.0, w = 0.0, d = 0.0;
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightN) break;
    vec4 L = uLights[i];
    vec2 dx = p.xz - L.xz;
    w += L.w / (1.0 + dot(dx, dx) * 2.5);
    g += L.w * lampTerm(L.xyz - p, rr, 1e9);
    d += L.w * lampTerm(L.xyz - ro, rd, tmax);
  }
  glint = uLampCol * g;
  pool = uLampCol * (w * 0.07);
  direct = uLampCol * d;
}

vec3 dropRadii() {
  float w = (sin(uTime * 2.1) * 0.035 + sin(uTime * 3.7 + 1.0) * 0.012) * uDropWob;
  return uDrop.w * vec3(1.0 + w, 1.0 - 2.0 * w + 0.05, 1.0 + w);
}
vec2 dropHit(vec3 ro, vec3 rd) {
  if (uDrop.w <= 0.0) return vec2(1e9);
  vec3 r = dropRadii();
  vec3 o = (ro - uDrop.xyz) / r, d = rd / r;
  float a = dot(d, d), b = dot(o, d), c = dot(o, o) - 1.0;
  float h = b * b - a * c;
  if (h < 0.0) return vec2(1e9);
  h = sqrt(h);
  return vec2((-b - h) / a, (-b + h) / a);
}
vec3 dropN(vec3 p) { vec3 r = dropRadii(); return normalize((p - uDrop.xyz) / (r * r)); }

vec3 flatWater(vec3 ro, vec3 rd, float t) {
  vec3 p = ro + rd * t;
  vec3 rr = reflect(rd, vec3(0.0, 1.0, 0.0));
  float F = 0.02 + 0.98 * pow(1.0 - abs(rd.y), 5.0);
  vec3 refl = sky(rr, false);
  vec4 m = monuments(p, rr, 1.6);
  if (m.x > 0.0) refl = mix(refl, fogApply(monColor(p, rr, m), p, rr, m.y), m.x);
  return mix(uDeep, refl * 0.92, F);
}

// Everything except the drop, seen along a ray; bias softens the words (reflections).
vec3 env(vec3 ro, vec3 rd, float bias) {
  float tw = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
  vec4 m = monuments(ro, rd, bias);
  vec3 c;
  if (tw < 1e8) c = fogApply(flatWater(ro, rd, tw), ro, rd, tw);
  else c = sky(rd, false);
  if (m.x > 0.0 && m.y < tw) c = mix(c, fogApply(monColor(ro, rd, m), ro, rd, m.y), m.x);
  return c;
}

vec3 shadeDrop(vec3 ro, vec3 rd, vec2 th) {
  vec3 p = ro + rd * th.x, n = dropN(p);
  float cosi = clamp(dot(-rd, n), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 refl = env(p, reflect(rd, n), 0.4);
  vec3 r1 = refract(rd, n, 1.0 / 1.333);
  vec3 o2 = p + r1 * 1e-3;
  vec2 t2 = dropHit(o2, r1);
  vec3 p2 = o2 + r1 * t2.y;
  vec3 n2 = dropN(p2);
  vec3 r2 = refract(r1, -n2, 1.333);
  if (dot(r2, r2) < 0.5) r2 = reflect(r1, -n2);
  vec3 refr = env(p2, r2, 0.4) * vec3(0.93, 0.97, 0.98);
  vec3 c = mix(refr, refl, F);
  float s = max(dot(reflect(rd, n), uSunDir), 0.0);
  c += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 60.0) * 0.25);
  c *= mix(0.78, 1.0, smoothstep(0.0, 0.45, cosi));
  return c;
}

vec2 waterSlope(vec2 p, float dist) {
  vec2 g = vec2(0.0);
  float att = 1.0 / (1.0 + dist * 0.11);
  const vec3 W[5] = vec3[5](vec3(0.80, 0.60, 0.9), vec3(-0.40, 0.92, 1.7), vec3(0.95, -0.30, 2.9), vec3(-0.70, -0.71, 4.3), vec3(0.20, 0.98, 6.1));
  for (int i = 0; i < 5; i++) {
    vec2 d = normalize(W[i].xy);
    float k = W[i].z;
    float a = 0.0072 / k;
    float ph = dot(d, p) * k + uTime * sqrt(9.8 * k) * 0.35 + float(i) * 1.7;
    g += a * k * cos(ph) * d * (i > 2 ? att * att : att);
  }
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRipN) break;
    vec4 R = uRip[i];
    float age = uTime - R.z;
    if (age < 0.0 || age > 9.0) continue;
    float amp = exp(-age * 0.42) * R.w;
    if (amp < 0.0015) continue;
    vec2 d = p - R.xy;
    float r = length(d) + 1e-4;
    float x = r - age * 0.9;
    float w = 0.22 + age * 0.16;
    if (abs(x) > 3.0 * w) continue;
    float k = 11.0 / (1.0 + age * 0.25);
    float e = exp(-x * x / (w * w)) * amp / (1.0 + r * 0.35);
    g += e * k * cos(k * x) * d / r;
  }
  g /= (1.0 + dist * 0.035);
  float fade = exp(-dist * 0.06);
  if (fade > 0.02) {
    float gust = smoothstep(0.3, 0.8, vnoise(p * 0.07 + vec2(uTime * 0.015, -uTime * 0.01)));
    vec2 q = p * 1.5 + vec2(uTime * 0.16, uTime * 0.1);
    vec2 m = noised(q).yz * 0.75 + noised(q * 2.3 + vec2(-uTime * 0.27, uTime * 0.19)).yz * 0.8;
    g += m * 0.0105 * fade * (0.35 + 1.3 * gust);
  }
  return g;
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(uCamF + (uv.x * uCamR + uv.y * uCamU) * 2.0 * uTanHalf);
  vec3 ro = uCamPos;
  vec3 col;
  vec2 dh = dropHit(ro, rd);
  float tw = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
  vec4 m = monuments(ro, rd, 0.0);
  float tHit = min(tw, m.x > 0.0 ? m.y : 1e9);
  vec3 lampGlow = vec3(0.0);
  bool wet = false;

  if (dh.x > 0.0 && dh.x < 1e8 && dh.x < tHit) {
    col = fogApply(shadeDrop(ro, rd, dh), ro, rd, dh.x);
    tHit = dh.x;
  } else if (tw < 1e8) {
    vec3 p = ro + rd * tw;
    vec2 g = waterSlope(p.xz, tw);
    vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
    vec3 rr = reflect(rd, n);
    rr.y = abs(rr.y) + 1e-3;
    rr = normalize(rr);
    float cosi = clamp(dot(-rd, n), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
    vec3 refl;
    vec2 rdh = dropHit(p, rr);
    if (rdh.x > 0.0 && rdh.x < 1e8) refl = shadeDrop(p, rr, rdh);
    else refl = env(p + vec3(0.0, 1e-3, 0.0), rr, 1.7);
    vec3 glint, pool;
    lampsAtWater(ro, rd, tHit, p, rr, glint, pool, lampGlow);
    wet = true;
    refl += glint;
    vec3 body = uDeep * (0.85 + 0.3 * vnoise(p.xz * 0.5)) + pool;
    col = mix(body, refl * 0.92, F);
    // The drop's shadow and the light it gathers, on the water below it.
    if (uDrop.w > 0.0 && uDrop.y > -uDrop.w) {
      float hgt = max(uDrop.y, 0.0);
      vec2 dd = p.xz - uDrop.xz;
      float sh = exp(-dot(dd, dd) / (uDrop.w * uDrop.w * (1.8 + hgt * 1.6))) * exp(-hgt * 0.5);
      col *= 1.0 - 0.2 * sh;
      vec2 cc = dd + uSunDir.xz * hgt * 0.15;
      col += uSunCol * exp(-dot(cc, cc) / (uDrop.w * uDrop.w * 0.06)) * 0.16 * exp(-hgt * 0.7);
    }
    float s = max(dot(rr, uSunDir), 0.0);
    col += uSunCol * pow(s, 380.0) * 2.2 * smoothstep(0.0, 1.0, length(g) * 30.0);
    if (m.x > 0.0 && m.y < tw) col = mix(col, monColor(ro, rd, m), m.x);
    col = fogApply(col, ro, rd, min(tw, m.x > 0.0 ? m.y : tw));
  } else {
    col = sky(rd, true);
    if (m.x > 0.0) col = mix(col, fogApply(monColor(ro, rd, m), ro, rd, m.y), m.x);
  }
  col += wet ? lampGlow : lamps(ro, rd, tHit);

  col = aces(col * uExposure);
  col = pow(col, vec3(1.0 / 2.2));
  outColor = vec4(col, 1.0);
}
`;

/**
 * The scene, drawn small for speed, brought up to the screen: a Catmull-Rom (bicubic)
 * filter in five bilinear taps keeps edges clean instead of stair-stepped, then the
 * lens's falloff and a whisper of dither, at the screen's own resolution.
 */
export const UPSCALE = /* glsl */ `#version 300 es
precision highp float;
out vec4 outColor;
uniform sampler2D uSrc;
uniform vec2 uSrcRes;
uniform vec2 uOutRes;
uniform float uTime;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

vec3 catmullRom(vec2 uv) {
  vec2 pos = uv * uSrcRes;
  vec2 c = floor(pos - 0.5) + 0.5;
  vec2 f = pos - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 o12 = w2 / w12;
  vec2 t0 = (c - 1.0) / uSrcRes, t3 = (c + 2.0) / uSrcRes, t12 = (c + o12) / uSrcRes;
  vec3 r = vec3(0.0);
  r += texture(uSrc, vec2(t12.x, t0.y)).rgb * w12.x * w0.y;
  r += texture(uSrc, vec2(t0.x, t12.y)).rgb * w0.x * w12.y;
  r += texture(uSrc, vec2(t12.x, t12.y)).rgb * w12.x * w12.y;
  r += texture(uSrc, vec2(t3.x, t12.y)).rgb * w3.x * w12.y;
  r += texture(uSrc, vec2(t12.x, t3.y)).rgb * w12.x * w3.y;
  float wsum = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(r / wsum, 0.0);
}

void main() {
  vec2 q = gl_FragCoord.xy / uOutRes;
  vec3 col = catmullRom(q);
  col *= 0.9 + 0.1 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.25);
  col += (h21(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * (1.5 / 255.0);
  outColor = vec4(col, 1.0);
}
`;
