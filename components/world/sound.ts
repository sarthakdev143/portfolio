// components/world/sound.ts
// The lake's sound, synthesized: a water drop is a sine whose pitch rises as the
// bubble it traps collapses, so each landing is a short upward chirp. Muted until the
// visitor turns it on (no audio context exists before that click). In the Downbeat
// chapter, with sound on, Sarthak's own track plays and the drops land on its beats.
import type { SoundKind } from "./chapters";

type Ctor = typeof AudioContext;

const ctorOf = (): Ctor | null => {
    if (typeof window === "undefined") return null;
    const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
    return w.AudioContext ?? w.webkitAudioContext ?? null;
};

/** Screen x (0–1) to a gentle stereo position. */
export const panFor = (x01: number) => Math.max(-0.8, Math.min(0.8, (x01 * 2 - 1) * 0.8));

/** The beat times of the track, from /public/audio/beyond-the-hours.beats.json. */
export type BeatMap = { bpm: number; beats: number[] };

/** Beats in (from, to], in seconds of the track: which ones to land as drops this frame. */
export function beatsBetween(beats: readonly number[], from: number, to: number): number[] {
    if (to <= from) return [];
    const out: number[] = [];
    for (const b of beats) {
        if (b > to) break;
        if (b > from) out.push(b);
    }
    return out;
}

class LakeSound {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private bed: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
    private enabled = false;
    private listeners = new Set<() => void>();
    private lastPlink = 0;
    private track: HTMLAudioElement | null = null;
    private trackGain: GainNode | null = null;
    private beats: BeatMap | null = null;
    private lastTrackTime = 0;
    private wantTrack = false;

    isEnabled = () => this.enabled;
    subscribe = (fn: () => void) => {
        this.listeners.add(fn);
        return () => {
            this.listeners.delete(fn);
        };
    };

    toggle() {
        this.setEnabled(!this.enabled);
    }

    setEnabled(on: boolean) {
        if (on === this.enabled) return;
        this.enabled = on;
        if (on) {
            const ctx = this.context();
            if (ctx) {
                this.master!.gain.cancelScheduledValues(ctx.currentTime);
                this.master!.gain.setTargetAtTime(1, ctx.currentTime, 0.08);
                this.startBed();
                this.node(0);
            }
        } else if (this.ctx && this.master) {
            this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
            this.track?.pause();
        }
        for (const fn of this.listeners) fn();
    }

    private context(): AudioContext | null {
        if (this.ctx) {
            if (this.ctx.state === "suspended") this.ctx.resume().catch(() => undefined);
            return this.ctx;
        }
        const C = ctorOf();
        if (!C) return null;
        try {
            this.ctx = new C();
        } catch {
            return null;
        }
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        const comp = this.ctx.createDynamicsCompressor();
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        return this.ctx;
    }

    private live(): AudioContext | null {
        if (!this.enabled || !this.ctx || this.ctx.state !== "running" || !this.master) return null;
        return this.ctx;
    }

    private out(ctx: AudioContext, node: AudioNode, pan: number) {
        if (typeof ctx.createStereoPanner === "function") {
            const p = ctx.createStereoPanner();
            p.pan.value = pan;
            node.connect(p);
            p.connect(this.master!);
        } else node.connect(this.master!);
    }

    /** A drop landing: an upward chirp, a few ms long. */
    plink(pan = 0, size = 1) {
        const ctx = this.live();
        if (!ctx) return;
        const t = ctx.currentTime;
        if (t - this.lastPlink < 0.035) return;
        this.lastPlink = t;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const f0 = (520 + Math.random() * 380) / Math.max(0.6, size);
        o.type = "sine";
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f0 * (2.1 + Math.random() * 0.6), t + 0.045);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.06 * Math.min(1.4, size), t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(g);
        this.out(ctx, g, pan);
        o.start(t);
        o.stop(t + 0.1);
    }

    /** The hero's drop meeting the lake: a low body under a bigger plink. */
    splash(pan = 0) {
        const ctx = this.live();
        if (!ctx) return;
        const t = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * 0.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        const n = ctx.createBufferSource();
        n.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 900;
        bp.Q.value = 0.7;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        n.connect(bp);
        bp.connect(g);
        this.out(ctx, g, pan);
        n.start(t);
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.frequency.setValueAtTime(140, t);
        o.frequency.exponentialRampToValueAtTime(60, t + 0.2);
        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(0.08, t + 0.01);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        o.connect(og);
        this.out(ctx, og, pan);
        o.start(t);
        o.stop(t + 0.3);
        this.lastPlink = 0;
        this.plink(pan, 1.4);
    }

    /** A lantern lighting: a soft two-partial bell. */
    node(pan = 0) {
        const ctx = this.live();
        if (!ctx) return;
        const t = ctx.currentTime;
        [
            [880, 0.03],
            [1318.5, 0.014],
        ].forEach(([f, peak]) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = "sine";
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(peak, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
            o.connect(g);
            this.out(ctx, g, pan);
            o.start(t);
            o.stop(t + 0.95);
        });
    }

    /** A detent on the scrubber. */
    tick(pan = 0, pitch = 1) {
        const ctx = this.live();
        if (!ctx) return;
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const f = 2400 * Math.max(0.7, Math.min(1.4, pitch));
        o.type = "triangle";
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.014);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.025, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.016);
        o.connect(g);
        this.out(ctx, g, pan);
        o.start(t);
        o.stop(t + 0.02);
    }

    play(kind: SoundKind, pan: number) {
        if (kind === "splash") this.splash(pan);
        else if (kind === "node") this.node(pan);
        else this.plink(pan, 0.9 + Math.random() * 0.3);
    }

    /** Air over still water: brown noise, low-passed, barely there. */
    private startBed() {
        const ctx = this.ctx;
        if (!ctx || this.bed) return;
        const len = ctx.sampleRate * 4;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
            last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
            d[i] = last * 3.2;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.value = 0.05;
        src.connect(lp);
        lp.connect(gain);
        gain.connect(this.master!);
        src.start();
        this.bed = { src, gain };
    }

    /**
     * Downbeat's chapter wants the track (with sound on). Returns the beats that fell
     * since the last call, so the caller can land a drop on each.
     */
    trackFrame(want: boolean): number[] {
        const next = want && this.enabled;
        const changed = next !== this.wantTrack;
        this.wantTrack = next;
        const ctx = this.ctx;
        if (!next) {
            if (changed && this.track && this.trackGain && ctx) {
                this.trackGain.gain.cancelScheduledValues(ctx.currentTime);
                this.trackGain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
                const el = this.track;
                window.setTimeout(() => {
                    if (!this.wantTrack) el.pause();
                }, 1200);
            }
            return [];
        }
        if (!ctx || !this.master) return [];
        if (!this.track) {
            this.track = new Audio("/audio/beyond-the-hours.mp3");
            this.track.preload = "auto";
            this.track.loop = true;
            this.track.crossOrigin = "anonymous";
            const src = ctx.createMediaElementSource(this.track);
            this.trackGain = ctx.createGain();
            this.trackGain.gain.value = 0;
            src.connect(this.trackGain);
            this.trackGain.connect(this.master);
            fetch("/audio/beyond-the-hours.beats.json")
                .then((r) => (r.ok ? r.json() : null))
                .then((j: BeatMap | null) => {
                    if (j && Array.isArray(j.beats)) this.beats = j;
                })
                .catch(() => undefined);
        }
        if (changed) {
            if (this.track.paused) this.track.play().catch(() => undefined);
            this.lastTrackTime = this.track.currentTime;
            this.trackGain!.gain.cancelScheduledValues(ctx.currentTime);
            this.trackGain!.gain.setTargetAtTime(0.55, ctx.currentTime, 0.4);
        }
        const now = this.track.currentTime;
        const prev = this.lastTrackTime;
        this.lastTrackTime = now;
        if (!this.beats) return [];
        // A loop back to the top: nothing to land this frame.
        if (now < prev) return [];
        return beatsBetween(this.beats.beats, prev, now);
    }
}

export const lakeSound = new LakeSound();
