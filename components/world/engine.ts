// components/world/engine.ts
// Draws the lake: one full-screen triangle, one program, a handful of uniforms.
// Raw WebGL2 rather than three.js, because there is nothing here but a fragment
// shader. Time comes from performance.now() (no THREE.Clock anywhere).
import { nextScale } from "./adapt";
import { FRAGMENT, MAX_LIGHTS, MAX_RIPPLES, UPSCALE, VERTEX } from "./shader";
import { cameraBasis, hexToRgb, toLinear, type Basis, type Monument, type WorldState } from "./state";

type WordTex = { tex: WebGLTexture; aspect: number; born: number };

const UNIFORMS = [
    "uRes", "uTime", "uCamPos", "uCamF", "uCamR", "uCamU", "uTanHalf",
    "uMonTex0", "uMonTex1", "uMon0", "uMon1", "uMonAsp0", "uMonAsp1", "uMonOn0", "uMonOn1",
    "uRip", "uRipN", "uDrop", "uLights", "uLightN", "uLampCol",
    "uSkyTop", "uSkyHor", "uFog", "uSunDir", "uSunCol", "uDeep", "uInk",
    "uFogA", "uFogD", "uStars", "uExposure", "uMist", "uDropWob",
] as const;
type UniformName = (typeof UNIFORMS)[number];

export type EngineOptions = {
    /** Font-family list for the standing words (the display face). */
    fontFamily: string;
    /** Lowest and highest render scale, in device pixels per CSS pixel. */
    minScale?: number;
    maxScale?: number;
};

export class LakeEngine {
    private gl: WebGL2RenderingContext;
    private program: WebGLProgram | null = null;
    private upProgram: WebGLProgram | null = null;
    private up = { src: null as WebGLUniformLocation | null, srcRes: null as WebGLUniformLocation | null, outRes: null as WebGLUniformLocation | null, time: null as WebGLUniformLocation | null };
    private fbo: WebGLFramebuffer | null = null;
    private sceneTex: WebGLTexture | null = null;
    private sceneW = 1;
    private sceneH = 1;
    private u = {} as Record<UniformName, WebGLUniformLocation | null>;
    private words = new Map<string, WordTex>();
    private blank: WebGLTexture | null = null;
    private ripples = new Float32Array(MAX_RIPPLES * 4);
    private rippleCount = 0;
    private rippleHead = 0;
    private lightBuf = new Float32Array(MAX_LIGHTS * 4);
    private t0 = performance.now();
    private state: WorldState | null = null;
    private lost = false;
    private fontsReady = false;
    private opts: Required<EngineOptions>;
    /** Render scale (device px per CSS px); adapts to keep the frame rate. */
    scale: number;
    private frameTimes: number[] = [];
    private vsync = Infinity;
    private lastFrame = 0;
    private lastAdapt = 0;
    private ceiling = Infinity;
    private ceilingUntil = 0;
    width = 1;
    height = 1;
    basis: Basis = cameraBasis([0, 1, 6], [0, 1, -20]);

    private constructor(private canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, opts: EngineOptions) {
        this.gl = gl;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.opts = { minScale: 0.5, maxScale: Math.min(dpr, 1.25), ...opts };
        this.scale = Math.min(this.opts.maxScale, window.innerWidth < 760 ? 0.7 : 0.85);
        canvas.addEventListener("webglcontextlost", this.onLost, false);
        canvas.addEventListener("webglcontextrestored", this.onRestored, false);
        this.setup();
    }

    /** Null when WebGL2 isn't there or the shader won't build: the page falls back to CSS. */
    static create(canvas: HTMLCanvasElement, opts: EngineOptions): LakeEngine | null {
        const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false });
        if (!gl) return null;
        const engine = new LakeEngine(canvas, gl, opts);
        if (!engine.program) {
            engine.dispose();
            return null;
        }
        return engine;
    }

    private setup() {
        const gl = this.gl;
        const compile = (type: number, src: string) => {
            const s = gl.createShader(type);
            if (!s) return null;
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
                gl.deleteShader(s);
                return null;
            }
            return s;
        };
        const link = (fsrc: string) => {
            const vs = compile(gl.VERTEX_SHADER, VERTEX);
            const fs = compile(gl.FRAGMENT_SHADER, fsrc);
            if (!vs || !fs) return null;
            const p = gl.createProgram();
            if (!p) return null;
            gl.attachShader(p, vs);
            gl.attachShader(p, fs);
            gl.bindAttribLocation(p, 0, "aPos");
            gl.linkProgram(p);
            gl.deleteShader(vs);
            gl.deleteShader(fs);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
                gl.deleteProgram(p);
                return null;
            }
            return p;
        };
        const prog = link(FRAGMENT);
        const upProg = link(UPSCALE);
        if (!prog || !upProg) return;
        this.upProgram = upProg;
        gl.useProgram(upProg);
        this.up = {
            src: gl.getUniformLocation(upProg, "uSrc"),
            srcRes: gl.getUniformLocation(upProg, "uSrcRes"),
            outRes: gl.getUniformLocation(upProg, "uOutRes"),
            time: gl.getUniformLocation(upProg, "uTime"),
        };
        gl.uniform1i(this.up.src, 3);
        this.program = prog;
        gl.useProgram(prog);
        for (const name of UNIFORMS) this.u[name] = gl.getUniformLocation(prog, name);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        this.blank = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.blank);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
        gl.uniform1i(this.u.uMonTex0, 0);
        gl.uniform1i(this.u.uMonTex1, 1);
        this.sceneTex = gl.createTexture();
        this.fbo = gl.createFramebuffer();
        this.words.clear();
        this.resize();
    }

    private onLost = (e: Event) => {
        e.preventDefault();
        this.lost = true;
    };
    private onRestored = () => {
        this.lost = false;
        this.setup();
    };

    /** Seconds on the lake's clock (offset so ripples seeded at load have an age). */
    now() {
        return (performance.now() - this.t0) / 1000 + 30;
    }

    markFontsReady() {
        this.fontsReady = true;
    }

    /** A standing word's width in world units, once its texture exists. */
    wordWidth(m: Monument): number | null {
        const w = this.words.get(`${m.word}|${m.tracking.toFixed(3)}`);
        return w ? (m.height / 0.94) * w.aspect : null;
    }

    /** Draw and upload a word ahead of time (in idle time), so its first rise doesn't hitch. */
    prewarm(m: Monument): boolean {
        if (!this.fontsReady || this.lost || !this.program) return false;
        return this.word(m) !== null;
    }

    resize() {
        const gl = this.gl;
        const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
        this.width = w;
        this.height = h;
        // The screen gets its own pixels (to 1.5x); the scene is drawn at the adaptive scale.
        const out = Math.min(window.devicePixelRatio || 1, 1.5);
        const cw = Math.round(w * out), ch = Math.round(h * out);
        if (this.canvas.width !== cw || this.canvas.height !== ch) {
            this.canvas.width = cw;
            this.canvas.height = ch;
        }
        this.sceneW = Math.max(1, Math.round(w * this.scale));
        this.sceneH = Math.max(1, Math.round(h * this.scale));
        if (this.sceneTex && this.fbo) {
            gl.activeTexture(gl.TEXTURE3);
            gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.sceneW, this.sceneH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneTex, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        if (this.program) {
            gl.useProgram(this.program);
            gl.uniform2f(this.u.uRes, this.sceneW, this.sceneH);
        }
        // For anyone measuring: the scale the lake settled on (it adapts to the GPU).
        this.canvas.dataset.scale = this.scale.toFixed(2);
    }

    addRipple(x: number, z: number, amp: number) {
        const i = this.rippleHead % MAX_RIPPLES;
        this.ripples[i * 4] = x;
        this.ripples[i * 4 + 1] = z;
        this.ripples[i * 4 + 2] = this.now();
        this.ripples[i * 4 + 3] = amp;
        this.rippleHead++;
        this.rippleCount = Math.min(MAX_RIPPLES, this.rippleCount + 1);
    }

    setState(s: WorldState) {
        this.state = s;
        this.basis = cameraBasis(s.camPos, s.camLook);
    }

    /** A canvas-drawn word, white on black, uploaded as a one-channel texture. */
    private word(m: Monument): WordTex | null {
        if (!this.fontsReady) return null;
        const key = `${m.word}|${m.tracking.toFixed(3)}`;
        const hit = this.words.get(key);
        if (hit) return hit;
        const gl = this.gl;
        const H = 512, PAD = 0.06;
        const c = document.createElement("canvas");
        const ctx = c.getContext("2d");
        if (!ctx) return null;
        const fontAt = (size: number) => `extra-condensed 800 ${size}px ${this.opts.fontFamily}`;
        ctx.font = fontAt(100);
        const cap = ctx.measureText("H").actualBoundingBoxAscent || 72;
        let size = (100 * H * 0.94) / cap;
        const chars = [...m.word];
        const advance = (s: number) => {
            ctx.font = fontAt(s);
            return chars.map((ch) => ctx.measureText(ch).width);
        };
        let widths = advance(size);
        let total = widths.reduce((a, b) => a + b, 0) + m.tracking * size * (chars.length - 1);
        const maxW = 4096 * (1 - PAD * 2);
        if (total > maxW) {
            size *= maxW / total;
            widths = advance(size);
            total = widths.reduce((a, b) => a + b, 0) + m.tracking * size * (chars.length - 1);
        }
        c.width = Math.ceil(total + H * PAD * 2);
        c.height = H;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#fff";
        ctx.font = fontAt(size);
        ctx.textBaseline = "alphabetic";
        let x = H * PAD;
        chars.forEach((ch, i) => {
            ctx.fillText(ch, x, H - 6);
            x += widths[i] + m.tracking * size;
        });
        const tex = gl.createTexture();
        if (!tex) return null;
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        // Height/width of the word's cap height vs. the texture: the shader takes M.x as the
        // texture's full height, so scale the cap height up to the texture.
        const entry = { tex, aspect: c.width / c.height, born: performance.now() };
        this.words.set(key, entry);
        return entry;
    }

    render() {
        const s = this.state;
        const gl = this.gl;
        if (!s || !this.program || this.lost) return;
        const now = performance.now();
        if (this.lastFrame) this.adapt(now - this.lastFrame, now);
        this.lastFrame = now;

        const u = this.u;
        const p = s.palette;
        gl.useProgram(this.program);
        const lin = (hex: string) => toLinear(hexToRgb(hex));
        gl.uniform1f(u.uTime, this.now());
        gl.uniform3fv(u.uCamPos, s.camPos);
        gl.uniform3fv(u.uCamF, this.basis.f);
        gl.uniform3fv(u.uCamR, this.basis.r);
        gl.uniform3fv(u.uCamU, this.basis.u);
        gl.uniform1f(u.uTanHalf, Math.tan((s.fov * Math.PI) / 360));
        gl.uniform3fv(u.uSkyTop, lin(p.skyTop));
        gl.uniform3fv(u.uSkyHor, lin(p.skyHor));
        gl.uniform3fv(u.uFog, lin(p.fog));
        gl.uniform3fv(u.uSunCol, lin(p.sun));
        const sd = p.sunDir, l = Math.hypot(sd[0], sd[1], sd[2]) || 1;
        gl.uniform3f(u.uSunDir, sd[0] / l, sd[1] / l, sd[2] / l);
        gl.uniform3fv(u.uDeep, lin(p.deep));
        gl.uniform3fv(u.uInk, lin(p.ink));
        gl.uniform3fv(u.uLampCol, lin(p.lamp));
        gl.uniform1f(u.uFogA, p.fogA);
        gl.uniform1f(u.uFogD, p.fogD);
        gl.uniform1f(u.uStars, p.stars);
        gl.uniform1f(u.uExposure, p.exposure);
        gl.uniform1f(u.uMist, p.mist);

        for (let i = 0; i < 2; i++) {
            const m = s.monuments[i];
            const wt = m ? this.word(m) : null;
            gl.activeTexture(i === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, wt ? wt.tex : this.blank);
            // The texture is 512 px tall with the cap height at 94% of it.
            const texHeight = m ? m.height / 0.94 : 0;
            gl.uniform4f(i === 0 ? u.uMon0 : u.uMon1, texHeight, m?.z ?? 100, m?.x ?? 0, m?.sink ?? 1);
            gl.uniform1f(i === 0 ? u.uMonAsp0 : u.uMonAsp1, wt?.aspect ?? 1);
            // A word that has just been drawn fades up through the fog instead of popping in.
            const fadeIn = wt ? Math.min(1, (now - wt.born) / 1400) : 0;
            const above = m ? Math.pow(1 - Math.min(1, m.sink), 1.7) : 0;
            gl.uniform1f(i === 0 ? u.uMonOn0 : u.uMonOn1, wt && m && m.sink < 0.999 ? fadeIn * fadeIn * (3 - 2 * fadeIn) * above : 0);
        }

        gl.uniform4f(u.uDrop, s.drop.pos[0], s.drop.pos[1], s.drop.pos[2], s.drop.pos[1] < -s.drop.r ? 0 : s.drop.r);
        gl.uniform1f(u.uDropWob, s.drop.wobble ?? 1);
        const t = this.now();
        let n = 0;
        for (let i = 0; i < s.lights.length && n < MAX_LIGHTS; i++) {
            const L = s.lights[i];
            if (L.intensity <= 0.002) continue;
            // A flame, not a bulb: each lantern breathes on its own rhythm.
            const fl = 0.86 + 0.14 * Math.sin(t * 9 + i * 2.3) * Math.sin(t * 3.7 + i);
            this.lightBuf.set([L.pos[0], L.pos[1], L.pos[2], L.intensity * fl], n * 4);
            n++;
        }
        gl.uniform4fv(u.uLights, this.lightBuf);
        gl.uniform1i(u.uLightN, n);
        gl.uniform4fv(u.uRip, this.ripples);
        gl.uniform1i(u.uRipN, this.rippleCount);
        // The scene, small, into its target; then up to the screen.
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
        gl.viewport(0, 0, this.sceneW, this.sceneH);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.useProgram(this.upProgram);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
        gl.uniform2f(this.up.srcRes, this.sceneW, this.sceneH);
        gl.uniform2f(this.up.outRes, this.canvas.width, this.canvas.height);
        gl.uniform1f(this.up.time, this.now());
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /** Keep up with the screen: drop resolution when frames run long, win it back when they don't. */
    private adapt(dt: number, now: number) {
        if (dt > 250) return; // a stall (tab switch), not a slow frame
        this.frameTimes.push(dt);
        const k = this.frameTimes.length;
        // Badly behind: decide after a few frames, not a second and a half.
        const behind = k >= 15 && this.frameTimes.reduce((a, b) => a + b, 0) / k > 40;
        if (behind ? now - this.lastAdapt < 500 : k < 45 || now - this.lastAdapt < 1500) return;
        // Slow means slower than this screen (a 40 Hz panel at 25 ms is keeping up), and the
        // screen's interval is the fastest the page has run this session (lib: adapt.ts).
        const ceiling = now < this.ceilingUntil ? this.ceiling : Infinity;
        const { scale: next, vsync } = nextScale({ scale: this.scale, minScale: this.opts.minScale, maxScale: this.opts.maxScale, frames: this.frameTimes, vsync: this.vsync, ceiling });
        this.vsync = vsync;
        this.frameTimes = [];
        this.lastAdapt = now;
        if (next < this.scale) {
            // Don't climb straight back to where it was too slow: hold near here a while.
            this.ceiling = next + 0.04;
            this.ceilingUntil = now + 20000;
        }
        if (next !== this.scale) {
            this.scale = next;
            this.resize();
        }
    }

    dispose() {
        this.canvas.removeEventListener("webglcontextlost", this.onLost);
        this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
        const gl = this.gl;
        for (const w of this.words.values()) gl.deleteTexture(w.tex);
        this.words.clear();
        if (this.blank) gl.deleteTexture(this.blank);
        if (this.sceneTex) gl.deleteTexture(this.sceneTex);
        if (this.fbo) gl.deleteFramebuffer(this.fbo);
        if (this.upProgram) gl.deleteProgram(this.upProgram);
        if (this.program) gl.deleteProgram(this.program);
        this.program = null;
    }
}
