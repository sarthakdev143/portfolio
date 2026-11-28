// components/v2/surface.ts
// The water's surface seen from below. Only a cone straight up is bright (Snell's window:
// beyond ~48.6° from vertical the surface mirrors the dark water), so the bright part
// has a soft round edge wherever the camera is. Inside it, moving ripples and the sun's
// hot spot; it's HDR so the bloom catches it. Opaque: whatever pokes above y = 0 (the
// prong tips) vanishes into the light.
import * as THREE from "three";

const VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uStrength;
uniform vec3 uSky;
uniform vec3 uDeep;
uniform vec3 uBody;
uniform vec2 uSun;
varying vec3 vWorld;

// Light through a rippling surface: a bright moving web (the tileable caustic iteration).
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

float ripples(vec2 p, float t) {
  float a = sin(p.x * 0.9 + t * 0.7) * sin(p.y * 0.7 - t * 0.5);
  a += 0.5 * sin(p.x * 2.3 - p.y * 1.7 + t * 1.3);
  a += 0.25 * sin(p.x * 4.1 + p.y * 3.3 - t * 1.9);
  return a;
}

void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  // Snell's window: bright only within ~48.6° of straight up.
  float r = ripples(vWorld.xz * 0.35, uTime);
  // The window's edge wobbles with the waves, and it dims toward its rim.
  // (Wider than the physical ~48.6° so the bright ceiling reaches into the frame.)
  float win = smoothstep(0.4, 0.62, d.y + 0.025 * r);
  float web = caustic(vWorld.xz * 0.16, uTime * 0.4) + 0.5 * caustic(vWorld.xz * 0.37 + 3.1, uTime * 0.55);
  float glint = pow(max(0.0, 1.0 - abs(r - 0.6)), 6.0);
  vec3 c = uSky * (0.07 + 0.75 * min(web, 1.6) + 0.2 * glint) * mix(0.25, 1.0, smoothstep(0.5, 0.92, d.y));
  // The sun's hot spot near the zenith.
  float sun = pow(max(0.0, dot(normalize(vec3(uSun.x, 1.0, uSun.y)), d)), 90.0);
  c += uSky * sun * 6.0;
  c *= win * uStrength;
  // Outside the window the surface mirrors the deep: almost black, a faint ripple.
  // Toward the horizon it melts into the water itself, so its far edge never shows.
  vec3 mirror = mix(uBody, uDeep * (0.8 + 0.2 * r), smoothstep(0.0, 0.3, d.y));
  c += mirror * (1.0 - win);
  // Outside the window it fades into the water with distance, so its far edge never
  // draws a line across a deep shot.
  float far = exp(-length(vWorld - cameraPosition) * 0.06);
  gl_FragColor = vec4(c, max(win, far));
}`;

export function createSurface() {
    const mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.DoubleSide,
        fog: false,
        transparent: true,
        uniforms: {
            uTime: { value: 0 },
            uStrength: { value: 1 },
            uSky: { value: new THREE.Color("#c9f1ec").multiplyScalar(2.6) },
            uDeep: { value: new THREE.Color("#061a20") },
            // The water's horizon colour (scene-linear, as the backdrop draws it).
            uBody: { value: new THREE.Color(0.00992, 0.0313, 0.04415) },
            uSun: { value: new THREE.Vector2(-0.25, 0.18) },
        },
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000, 1, 1).rotateX(-Math.PI / 2), mat);
    mesh.renderOrder = -1;
    return {
        mesh,
        update(time: number, strength: number, pointerX: number, cameraY: number) {
            // Deep down the surface is far out of sight: don't draw it at all.
            mesh.visible = cameraY > -12;
            mat.uniforms.uTime.value = time;
            mat.uniforms.uStrength.value = strength;
            // The sun's glint shifts a little with the pointer.
            mat.uniforms.uSun.value.x = -0.25 + 0.14 * pointerX;
        },
        dispose() {
            mesh.geometry.dispose();
            mat.dispose();
        },
    };
}
