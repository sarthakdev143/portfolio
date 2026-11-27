// components/ocean/shaders.ts
// The GLSL every part of the ocean shares: how light dies in water, caustics, the
// view from below and above the surface.

/** Uniforms every ocean material reads (updated once per frame, shared by reference). */
export const OCEAN_DECLS = /* glsl */ `
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uWaterTop;
uniform vec3 uWaterBot;
uniform vec3 uShallow;
uniform float uDensity;
uniform float uLight;
uniform float uGlow;
uniform vec3 uSkyTop;
uniform vec3 uSkyHor;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uCaustics;
`;

export const OCEAN_FUNCS = /* glsl */ `
float oHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float oNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(oHash(i), oHash(i + vec2(1, 0)), f.x), mix(oHash(i + vec2(0, 1)), oHash(i + vec2(1, 1)), f.x), f.y);
}

// The water's colour along a direction: brighter looking up toward the light.
vec3 waterTint(vec3 dir) {
  float t = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  return mix(uWaterBot, uWaterTop, t * t * (3.0 - 2.0 * t));
}

// Light dying in water between the eye and a point: red goes first, then green, and
// the water's own colour takes over. Only the part of the sight line that is wet counts.
vec3 oceanFog(vec3 col, vec3 wp) {
  vec3 d = wp - uCamPos;
  float dist = length(d);
  vec3 dir = d / max(dist, 1e-4);
  float wet;
  if (uCamPos.y <= 0.0) wet = wp.y <= 0.0 ? dist : dist * (-uCamPos.y) / max(wp.y - uCamPos.y, 1e-4);
  else wet = wp.y >= 0.0 ? 0.0 : dist * (-wp.y) / max(uCamPos.y - wp.y, 1e-4);
  float k = uDensity / 0.03;
  col *= exp(-wet * vec3(0.14, 0.045, 0.028) * k);
  float f = 1.0 - exp(-wet * uDensity);
  vec3 fogc = uCamPos.y > 0.0 ? uShallow : waterTint(dir);
  col = mix(col, fogc, clamp(f, 0.0, 1.0));
  if (uCamPos.y > 0.0 && wp.y > -0.05) col = mix(col, uSkyHor, clamp(1.0 - exp(-dist * 0.0035), 0.0, 1.0));
  return col;
}

// Caustics: the net of light a rippling surface throws on everything below it.
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 3; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 3.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 7.0);
}

vec3 skyColor(vec3 dir) {
  float y = max(dir.y, 0.0);
  vec3 c = mix(uSkyHor, uSkyTop, pow(smoothstep(0.0, 0.3, y), 0.55));
  float s = max(dot(dir, uSunDir), 0.0);
  c += uSunCol * (pow(s, 8.0) * 0.14 + pow(s, 90.0) * 0.4 + pow(s, 1400.0) * 3.0);
  return c;
}
`;

/** A fullscreen backdrop: sky above the water, the water's body below it. */
export const BACKDROP_VERT = /* glsl */ `
uniform mat4 uInvViewProj;
varying vec3 vDir;
void main() {
  vec4 far = uInvViewProj * vec4(position.xy, 1.0, 1.0);
  vDir = far.xyz / far.w - cameraPosition;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

export const BACKDROP_FRAG = /* glsl */ `
${OCEAN_DECLS}
varying vec3 vDir;
${OCEAN_FUNCS}

// Shafts of sunlight: streaks that hang down from the surface and drift with it.
float shafts(vec3 dir) {
  float a = atan(dir.x, -dir.z);
  float n = sin(a * 21.0 + uTime * 0.13) * 0.5 + 0.5;
  n *= sin(a * 37.0 - uTime * 0.09 + 1.7) * 0.5 + 0.5;
  n += (sin(a * 11.0 + uTime * 0.05 + 4.0) * 0.5 + 0.5) * 0.35;
  n *= 0.6 + 0.4 * oNoise(vec2(a * 6.0, uTime * 0.07));
  return n * smoothstep(-0.35, 0.75, dir.y);
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 col;
  if (uCamPos.y > 0.0) {
    col = skyColor(dir);
  } else {
    col = waterTint(dir);
    col += uWaterTop * shafts(dir) * 0.32 * uLight;
    // The window to the sky overhead: bright, rippling, only near the surface.
    float win = smoothstep(0.62, 0.8, dir.y) * exp(uCamPos.y * 0.06);
    col += mix(uWaterTop, vec3(1.0), 0.35) * win * (0.55 + 0.25 * oNoise(dir.xz / max(dir.y, 0.2) * 3.0 + uTime * 0.2));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/** The surface: a mirror with a view down into it from above, Snell's window from below. */
export const SURFACE_VERT = /* glsl */ `
varying vec3 vWp;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MAX_RIPPLES = 16;

export const SURFACE_FRAG = /* glsl */ `
${OCEAN_DECLS}
uniform vec4 uRip[${MAX_RIPPLES}];
uniform int uRipN;
varying vec3 vWp;
${OCEAN_FUNCS}

vec2 slope(vec2 p, float dist) {
  vec2 g = vec2(0.0);
  float att = 1.0 / (1.0 + dist * 0.04);
  const vec3 W[5] = vec3[5](vec3(0.8, 0.6, 0.55), vec3(-0.45, 0.9, 0.9), vec3(0.95, -0.3, 1.7), vec3(-0.7, -0.7, 2.9), vec3(0.2, 0.98, 4.6));
  for (int i = 0; i < 5; i++) {
    vec2 d = normalize(W[i].xy);
    float k = W[i].z;
    float a = 0.11 / k;
    float ph = dot(d, p) * k + uTime * sqrt(9.8 * k) * 0.55 + float(i) * 1.7;
    g += a * k * cos(ph) * d * (i > 2 ? att : 1.0);
  }
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRipN) break;
    vec4 R = uRip[i];
    float age = uTime - R.z;
    if (age < 0.0 || age > 6.0) continue;
    vec2 d = p - R.xy;
    float r = length(d) + 1e-4;
    float x = r - age * 1.6;
    float w = 0.35 + age * 0.25;
    if (abs(x) > 3.0 * w) continue;
    float e = exp(-x * x / (w * w)) * exp(-age * 0.7) * R.w / (1.0 + r * 0.25);
    g += e * 6.0 * cos(6.0 * x) * d / r;
  }
  g += (vec2(oNoise(p * 1.7 + uTime * 0.4), oNoise(p * 1.7 - uTime * 0.37 + 9.0)) - 0.5) * 0.06 * att;
  return g;
}

void main() {
  vec3 v = vWp - uCamPos;
  float dist = length(v);
  v /= dist;
  vec2 g = slope(vWp.xz, dist);
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  vec4 outc;
  if (uCamPos.y > 0.0) {
    float cosi = clamp(dot(-v, n), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
    vec3 r = reflect(v, n);
    r.y = abs(r.y);
    vec3 refl = skyColor(r);
    float s = max(dot(r, uSunDir), 0.0);
    refl += uSunCol * pow(s, 420.0) * 6.0;
    vec3 body = uShallow * (0.75 + 0.25 * oNoise(vWp.xz * 0.15 + uTime * 0.05));
    vec3 col = mix(body, refl, F);
    // Near: you see into the water; far: it's all reflection.
    float a = mix(0.34, 1.0, clamp(F * 1.6 + smoothstep(25.0, 140.0, dist), 0.0, 1.0));
    col = mix(col, uSkyHor, clamp(1.0 - exp(-dist * 0.0035), 0.0, 1.0));
    outc = vec4(col, a);
  } else {
    // Looking up from below: inside Snell's window the sky shows through; outside it,
    // the surface is a mirror of the water.
    float cosI = clamp(dot(v, n), 0.0, 1.0);
    float k = 1.0 - 1.777 * (1.0 - cosI * cosI);
    float inside = smoothstep(-0.02, 0.14, k);
    vec3 below = waterTint(reflect(v, -n)) * 0.9;
    vec3 sky = mix(uWaterTop, vec3(1.0), 0.45) * (1.05 + 0.4 * length(g) * 8.0);
    vec3 col = mix(below, sky, inside);
    col = oceanFog(col, vWp);
    outc = vec4(col, 1.0);
  }
  gl_FragColor = outc;
  #include <colorspace_fragment>
}
`;

/** Marine snow: specks drifting in the water around the camera, wrapping forever. */
export const SNOW_VERT = /* glsl */ `
${OCEAN_DECLS}
attribute float aSize;
uniform float uBox;
uniform float uScale;
varying float vFade;
void main() {
  vec3 drift = vec3(sin(uTime * 0.07 + position.y * 9.0) * 0.6, -uTime * 0.08, cos(uTime * 0.05 + position.x * 7.0) * 0.4);
  vec3 p = fract(position + (drift - uCamPos) / uBox) - 0.5;
  vec3 wp = uCamPos + p * uBox;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float d = -mv.z;
  vFade = smoothstep(0.8, 2.6, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, d)) * step(wp.y, -0.2);
  gl_PointSize = aSize * uScale / max(d, 0.5);
  gl_Position = projectionMatrix * mv;
}
`;

export const SNOW_FRAG = /* glsl */ `
${OCEAN_DECLS}
varying float vFade;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(q)) * vFade;
  if (a < 0.01) discard;
  vec3 col = mix(uWaterTop * 1.6, vec3(0.9, 0.95, 1.0), 0.5) * (0.35 + 0.65 * uLight) + vec3(0.3, 0.9, 1.0) * uGlow * 0.25;
  gl_FragColor = vec4(col, a * 0.55);
  #include <colorspace_fragment>
}
`;
