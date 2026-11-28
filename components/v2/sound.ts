// components/v2/sound.ts
// The dive's sound, made in the browser (no files): the water itself (brown noise, its
// muffle deepening with depth, slowly swelling), a low drone under it, a soft bell when a
// beat's change begins, bubbles while the camera travels, and a deep thump when the
// trident is planted in the sand. Off by default; it starts only after the visitor turns
// it on (browsers require a gesture), and fades out while the tab is hidden.

type Voice = { ctx: AudioContext; master: GainNode; filter: BiquadFilterNode; swell: GainNode };

let voice: Voice | null = null;
let enabled = false;
let lastBubble = 0;

const KEY = "v2-sound";

export function soundPreferred(): boolean {
    try {
        return localStorage.getItem(KEY) === "on";
    } catch {
        return false;
    }
}

function build(): Voice {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    // The water: brown noise (integrated white noise), muffled.
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.4;
    const swell = ctx.createGain();
    swell.gain.value = 0.55;
    noise.connect(filter).connect(swell).connect(master);
    noise.start();
    // A slow swell, like water moving past.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 0.18;
    lfo.connect(lfoAmt).connect(swell.gain);
    lfo.start();

    // The drone: two low tones, a little apart, very quiet.
    for (const [f, g] of [
        [55, 0.05],
        [82.4, 0.03],
    ] as const) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = f;
        o.detune.value = Math.random() * 6 - 3;
        const og = ctx.createGain();
        og.gain.value = g;
        o.connect(og).connect(filter);
        o.start();
    }
    return { ctx, master, filter, swell };
}

/** Turn the sound on or off (call from a click: browsers only start audio on a gesture). */
export function setSound(on: boolean) {
    enabled = on;
    try {
        localStorage.setItem(KEY, on ? "on" : "off");
    } catch {}
    if (on && !voice) voice = build();
    if (!voice) return;
    const { ctx, master } = voice;
    if (on) void ctx.resume();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(on ? 0.6 : 0, ctx.currentTime, on ? 0.4 : 0.15);
}

/** How deep we are (0 at the surface → 1 at the seabed): the water muffles as we go down. */
export function soundDepth(depth01: number, speed01: number) {
    if (!voice || !enabled) return;
    const { ctx, filter, swell } = voice;
    const f = 1400 * Math.pow(0.22, depth01) + 160;
    filter.frequency.setTargetAtTime(f, ctx.currentTime, 0.3);
    swell.gain.setTargetAtTime(0.5 + 0.35 * speed01, ctx.currentTime, 0.25);
    // Bubbles now and then while moving.
    if (speed01 > 0.25 && ctx.currentTime - lastBubble > 0.35 + Math.random() * 0.6) {
        lastBubble = ctx.currentTime;
        bubble(0.5 + speed01 * 0.5);
    }
}

function bubble(level: number) {
    if (!voice) return;
    const { ctx, master } = voice;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sine";
    const f0 = 380 + Math.random() * 500;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 2.2, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05 * level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.14);
}

/** A soft bell: a beat's change begins. */
export function soundChime(pitch = 0) {
    if (!voice || !enabled) return;
    const { ctx, master } = voice;
    const t = ctx.currentTime;
    const base = 392 * Math.pow(2, pitch / 12);
    for (const [ratio, amp, dec] of [
        [1, 0.07, 2.6],
        [2.01, 0.03, 1.6],
        [3.98, 0.012, 0.9],
    ] as const) {
        const o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.value = base * ratio;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
        o.connect(g).connect(master);
        o.start(t);
        o.stop(t + dec + 0.05);
    }
}

/** The trident planted in the sand: a deep, soft thump with a shimmer after it. */
export function soundStrike() {
    if (!voice || !enabled) return;
    const { ctx, master } = voice;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 1.5);
    window.setTimeout(() => soundChime(7), 260);
}

/** Fade out while the tab is hidden; back when it returns. */
export function soundVisible(visible: boolean) {
    if (!voice || !enabled) return;
    const { ctx, master } = voice;
    master.gain.setTargetAtTime(visible ? 0.6 : 0, ctx.currentTime, 0.2);
}
