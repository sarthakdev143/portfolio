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
uniform float uFogA, uFogD, uStars, uExposure, uMist;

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
// Returns (coverage, distance).
vec2 monHit(vec3 ro, vec3 rd, sampler2D tex, vec4 M, float asp, float on) {
  if (on <= 0.0 || rd.z > -1e-4) return vec2(0.0, 1e9);
  float t = (-M.y - ro.z) / rd.z;
  if (t <= 0.0) return vec2(0.0, 1e9);
  vec3 p = ro + rd * t;
  float w = M.x * asp;
  vec2 uv = vec2((p.x - M.z) / w + 0.5, p.y / M.x + M.w);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || p.y < 0.0) return vec2(0.0, 1e9);
  // Texels per screen pixel, plus a little: the word's edges stay soft at any render
  // scale instead of stair-stepping when the canvas is upscaled.
  float tpp = 512.0 * t * 2.0 * uTanHalf / (M.x * uRes.y);
  float lod = clamp(log2(max(tpp, 1e-4)) + 0.6, 0.0, 5.0);
  return vec2(textureLod(tex, vec2(uv.x, 1.0 - uv.y), lod).r * on, t);
}
vec2 monuments(vec3 ro, vec3 rd) {
  vec2 a = monHit(ro, rd, uMonTex0, uMon0, uMonAsp0, uMonOn0);
  vec2 b = monHit(ro, rd, uMonTex1, uMon1, uMonAsp1, uMonOn1);
  float cov = 1.0 - (1.0 - a.x) * (1.0 - b.x);
  float t = min(a.x > 0.002 ? a.y : 1e9, b.x > 0.002 ? b.y : 1e9);
  return vec2(cov, t);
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

vec3 lamps(vec3 ro, vec3 rd, float tmax) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightN) break;
    vec4 L = uLights[i];
    if (L.w <= 0.001) continue;
    vec3 w = L.xyz - ro;
    float tp = dot(w, rd);
    if (tp < 0.0 || tp > tmax) continue;
    float ang = sqrt(max(dot(w, w) - tp * tp, 0.0)) / tp;
    acc += uLampCol * L.w * (exp(-pow(ang / 0.0022, 2.0)) * 2.2 + 0.035 / (1.0 + pow(ang / 0.006, 2.0)));
  }
  return acc;
}

vec3 dropRadii() {
  float w = sin(uTime * 2.1) * 0.035 + sin(uTime * 3.7 + 1.0) * 0.012;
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
  vec2 m = monuments(p, rr);
  refl = mix(refl, fogApply(uInk, p, rr, m.y), m.x);
  return mix(uDeep, refl * 0.92, F);
}

// Everything except the drop, seen along a ray.
vec3 env(vec3 ro, vec3 rd) {
  float tw = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
  vec2 m = monuments(ro, rd);
  vec3 c;
  if (tw < 1e8) c = fogApply(flatWater(ro, rd, tw), ro, rd, tw);
  else c = sky(rd, false);
  if (m.x > 0.0 && m.y < tw) c = mix(c, fogApply(uInk, ro, rd, m.y), m.x);
  return c;
}

vec3 shadeDrop(vec3 ro, vec3 rd, vec2 th) {
  vec3 p = ro + rd * th.x, n = dropN(p);
  float cosi = clamp(dot(-rd, n), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 refl = env(p, reflect(rd, n));
  vec3 r1 = refract(rd, n, 1.0 / 1.333);
  vec3 o2 = p + r1 * 1e-3;
  vec2 t2 = dropHit(o2, r1);
  vec3 p2 = o2 + r1 * t2.y;
  vec3 n2 = dropN(p2);
  vec3 r2 = refract(r1, -n2, 1.333);
  if (dot(r2, r2) < 0.5) r2 = reflect(r1, -n2);
  vec3 refr = env(p2, r2) * vec3(0.93, 0.97, 0.98);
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
    vec2 d = p - R.xy;
    float r = length(d) + 1e-4;
    float x = r - age * 0.9;
    float w = 0.22 + age * 0.16;
    float k = 11.0 / (1.0 + age * 0.25);
    float e = exp(-x * x / (w * w)) * exp(-age * 0.42) * R.w / (1.0 + r * 0.35);
    g += e * k * cos(k * x) * d / r;
  }
  return g / (1.0 + dist * 0.035);
}

vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 rd = normalize(uCamF + (uv.x * uCamR + uv.y * uCamU) * 2.0 * uTanHalf);
  vec3 ro = uCamPos;
  vec3 col;
  vec2 dh = dropHit(ro, rd);
  float tw = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
  vec2 m = monuments(ro, rd);
  float tHit = min(tw, m.x > 0.0 ? m.y : 1e9);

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
    else refl = env(p + vec3(0.0, 1e-3, 0.0), rr);
    refl += lamps(p, rr, 1e9);
    vec3 body = uDeep * (0.85 + 0.3 * vnoise(p.xz * 0.5));
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      if (i >= uLightN) break;
      vec4 L = uLights[i];
      float d2 = dot(p.xz - L.xz, p.xz - L.xz);
      body += uLampCol * L.w * 0.06 / (1.0 + d2 * 3.0);
    }
    col = mix(body, refl * 0.92, F);
    float s = max(dot(rr, uSunDir), 0.0);
    col += uSunCol * pow(s, 380.0) * 2.2 * smoothstep(0.0, 1.0, length(g) * 30.0);
    if (m.x > 0.0 && m.y < tw) col = mix(col, uInk, m.x);
    col = fogApply(col, ro, rd, min(tw, m.x > 0.0 ? m.y : tw));
  } else {
    col = sky(rd, true);
    if (m.x > 0.0) col = mix(col, fogApply(uInk, ro, rd, m.y), m.x);
  }
  col += lamps(ro, rd, tHit);

  col = aces(col * uExposure);
  col = pow(col, vec3(1.0 / 2.2));
  vec2 q = gl_FragCoord.xy / uRes;
  col *= 0.9 + 0.1 * pow(16.0 * q.x * q.y * (1.0 - q.x) * (1.0 - q.y), 0.25);
  col += (h21(gl_FragCoord.xy + fract(uTime) * 311.0) - 0.5) * 0.012;
  outColor = vec4(col, 1.0);
}
`;
