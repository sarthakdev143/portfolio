// components/ocean/post.ts
// The finishing pass a film camera would add: a bloom on bright light (built at a
// quarter of the resolution, so it costs little), a touch of chromatic fringing toward
// the edges, the lens's falloff, and fine grain. The scene renders into a target; this
// draws it to the screen.
import * as THREE from "three";

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  // Four taps (a 2x2 box) while downsampling, then keep only what's bright.
  vec3 c = texture2D(uSrc, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture2D(uSrc, vUv + uTexel * vec2(0.5, -0.5)).rgb
         + texture2D(uSrc, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture2D(uSrc, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(c * smoothstep(0.55, 0.95, l), 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uSrc, vUv).rgb * 0.227;
  c += (texture2D(uSrc, vUv + uDir * 1.385).rgb + texture2D(uSrc, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture2D(uSrc, vUv + uDir * 3.231).rgb + texture2D(uSrc, vUv - uDir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D uSrc;
uniform sampler2D uBloom;
uniform float uTime;
uniform float uBloomAmt;
uniform float uFringe;
uniform vec2 uRes;
varying vec2 vUv;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 d = vUv - 0.5;
  float r2 = dot(d, d);
  // Fringing grows toward the edges, as in a real lens.
  vec2 off = d * r2 * uFringe;
  vec3 c;
  c.r = texture2D(uSrc, vUv + off).r;
  c.g = texture2D(uSrc, vUv).g;
  c.b = texture2D(uSrc, vUv - off).b;
  c += texture2D(uBloom, vUv).rgb * uBloomAmt;
  c *= 0.86 + 0.14 * pow(16.0 * vUv.x * vUv.y * (1.0 - vUv.x) * (1.0 - vUv.y), 0.3);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (h21(gl_FragCoord.xy + fract(uTime) * 517.0) - 0.5) * 0.03;
}
`;

export class Post {
    private scene: THREE.WebGLRenderTarget;
    private a: THREE.WebGLRenderTarget;
    private b: THREE.WebGLRenderTarget;
    private quad: THREE.Mesh;
    private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    private bright: THREE.ShaderMaterial;
    private blur: THREE.ShaderMaterial;
    private final: THREE.ShaderMaterial;
    private holder = new THREE.Scene();

    constructor(private renderer: THREE.WebGLRenderer) {
        const opts = { depthBuffer: false, type: THREE.UnsignedByteType } as const;
        this.scene = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, samples: 0 });
        this.scene.texture.colorSpace = THREE.SRGBColorSpace;
        this.a = new THREE.WebGLRenderTarget(1, 1, opts);
        this.b = new THREE.WebGLRenderTarget(1, 1, opts);
        this.bright = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, vertexShader: QUAD_VERT, fragmentShader: BRIGHT_FRAG, depthTest: false, depthWrite: false });
        this.blur = new THREE.ShaderMaterial({ uniforms: { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false });
        this.final = new THREE.ShaderMaterial({
            uniforms: {
                uSrc: { value: null },
                uBloom: { value: null },
                uTime: { value: 0 },
                uBloomAmt: { value: 0.9 },
                uFringe: { value: 0.012 },
                uRes: { value: new THREE.Vector2() },
            },
            vertexShader: QUAD_VERT,
            fragmentShader: FINAL_FRAG,
            depthTest: false,
            depthWrite: false,
        });
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
        this.quad.frustumCulled = false;
        this.holder.add(this.quad);
    }

    setSize(w: number, h: number) {
        this.scene.setSize(w, h);
        const qw = Math.max(1, Math.round(w / 4)), qh = Math.max(1, Math.round(h / 4));
        this.a.setSize(qw, qh);
        this.b.setSize(qw, qh);
        this.final.uniforms.uRes.value.set(w, h);
    }

    /** Draws the scene through the finishing pass. */
    render(scene: THREE.Scene, camera: THREE.Camera, time: number) {
        const r = this.renderer;
        r.setRenderTarget(this.scene);
        r.render(scene, camera);
        const s = this.scene;
        // Bright parts, a quarter size, blurred twice (horizontal, vertical).
        this.quad.material = this.bright;
        this.bright.uniforms.uSrc.value = s.texture;
        this.bright.uniforms.uTexel.value.set(1 / s.width, 1 / s.height);
        r.setRenderTarget(this.a);
        r.render(this.holder, this.cam);
        this.quad.material = this.blur;
        this.blur.uniforms.uSrc.value = this.a.texture;
        this.blur.uniforms.uDir.value.set(1 / this.a.width, 0);
        r.setRenderTarget(this.b);
        r.render(this.holder, this.cam);
        this.blur.uniforms.uSrc.value = this.b.texture;
        this.blur.uniforms.uDir.value.set(0, 1 / this.a.height);
        r.setRenderTarget(this.a);
        r.render(this.holder, this.cam);
        // Everything, to the screen.
        this.quad.material = this.final;
        this.final.uniforms.uSrc.value = s.texture;
        this.final.uniforms.uBloom.value = this.a.texture;
        this.final.uniforms.uTime.value = time;
        r.setRenderTarget(null);
        r.render(this.holder, this.cam);
    }

    dispose() {
        this.scene.dispose();
        this.a.dispose();
        this.b.dispose();
        this.bright.dispose();
        this.blur.dispose();
        this.final.dispose();
        this.quad.geometry.dispose();
    }
}
