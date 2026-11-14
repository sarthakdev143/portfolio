import {
    AmbientLight,
    BoxGeometry,
    Color,
    CylinderGeometry,
    DirectionalLight,
    Group,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshBasicMaterial,
    MeshLambertMaterial,
    PerspectiveCamera,
    PlaneGeometry,
    Quaternion,
    RingGeometry,
    Scene,
    Vector3,
    type BufferGeometry,
    type Material,
} from "three";
import type { PrintPipeline, PrintScene } from "../pipeline";
import {
    beatEnvelope,
    gridEnvelope,
    ringProfile,
    rippleDelay,
    sectionEnergyAt,
    songLength,
    type BeatMap,
} from "./waveform.layout";

// Downbeat's plate: "Beyond the Hours" pressed into a record on a turntable. The record
// prints in the blue drum, its label in orange; round it, past a band of bare paper,
// the song's waveform prints in orange: the song runs once round the ring, a bar per
// slice, each as long as that stretch of the song is loud. The tonearm's head marks the
// bar that's playing. Every beat sends a ripple round the ring from the needle.
//
// Silent (the default) it idles on a steady 128 BPM clock: small pulses, the record
// turning slowly, and a faint overprint at the needle on each bar's downbeat. Once the
// visitor plays the song, the record swings round to cue, then turns with the song (one
// turn per play), pulsing on the real beat map at the energy of the section playing;
// the bars under the needle overprint in both inks, and every downbeat flashes the cut
// round the whole ring.
//
// Scroll drives the camera: the record is seen from high above as the chapter arrives
// (nearly a flat print), and tilts and dollies in as it's read, to stand the bars up.
//
// Colours here are ink data for the print pipeline: grey sets the blue dots, warmth the
// orange, white is bare paper; a dark warm colour takes both inks (overprint).

export type Deck = {
    /** Whether the song is playing (timeSec is then its position). */
    playing(): boolean;
};

const TAU = Math.PI * 2;
const DISC_R = 1.42;
const RING_R = 1.72; // where the bars start, past a band of bare paper
const BAR_REACH = 0.8; // longest bar
/** Where the needle sits, as an angle round the table (0 = right, counter-clockwise from above). */
const NEEDLE = -0.2;
/** Where the tonearm pivots (back right), and how high it rides over the bars. */
const ARM_PIVOT = 0.55;
const ARM_Y = 0.72;
const FOV = 26;

const TONE_BAR = new Color("#ffad8a");
const TONE_HOT = new Color("#8f2a12");

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent ease toward a target at `rate` per second. */
const damp = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-rate * dt));
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createWaveformScene(map: BeatMap, deck: Deck, opts: { bars?: number } = {}): PrintScene {
    const count = opts.bars ?? 128;
    const length = songLength(map.sections) || 1;
    const profile = ringProfile(count, map.sections);
    const energies = map.sections.map((s) => s.energy);
    const lo = Math.min(...energies);
    const hi = Math.max(...energies);
    const energyOf = (e: number) => (hi > lo ? 0.3 + (0.7 * (e - lo)) / (hi - lo) : 0.65);

    const geometries: BufferGeometry[] = [];
    const materials: Material[] = [];
    const keep = <G extends BufferGeometry>(g: G) => (geometries.push(g), g);
    const own = <M extends Material>(m: M) => (materials.push(m), m);

    const scene = new Scene();
    scene.add(new AmbientLight(0xffffff, 1.25));
    const key = new DirectionalLight(0xffffff, 2.6);
    key.position.set(-3, 6, 2.2);
    scene.add(key);

    // The record turns; the needle and the table don't.
    const record = new Group();
    scene.add(record);

    const disc = new Mesh(keep(new CylinderGeometry(DISC_R, DISC_R, 0.07, 96)), own(new MeshLambertMaterial({ color: "#474747" })));
    disc.position.y = 0.035;
    record.add(disc);

    // Two lighter bands (the gaps between tracks), so the disc reads as vinyl, not a puck.
    const grooveMat = own(new MeshBasicMaterial({ color: "#c4c4c4" }));
    for (const [r0, r1] of [
        [0.84, 0.92],
        [1.14, 1.2],
    ]) {
        const groove = new Mesh(keep(new RingGeometry(r0, r1, 96)), grooveMat);
        groove.rotation.x = -Math.PI / 2;
        groove.position.y = 0.0705;
        record.add(groove);
    }

    const label = new Mesh(keep(new CylinderGeometry(0.56, 0.56, 0.08, 64)), own(new MeshLambertMaterial({ color: "#ff5b2e" })));
    label.position.y = 0.04;
    record.add(label);

    // A pale strip printed on the label, so you can see the record turn.
    const strip = new Mesh(keep(new PlaneGeometry(0.5, 0.08)), own(new MeshBasicMaterial({ color: "#ffffff" })));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.0815, 0.25);
    record.add(strip);

    const spindle = new Mesh(keep(new CylinderGeometry(0.05, 0.05, 0.16, 16)), own(new MeshLambertMaterial({ color: "#2a2a2a" })));
    spindle.position.y = 0.08;
    record.add(spindle);

    // The bars: one box, instanced round the ring. Its base sits at the origin and it
    // grows outward along +x, so a bar's matrix is just turn, place, scale.
    const barGeo = keep(new BoxGeometry(1, 1, 1));
    barGeo.translate(0.5, 0.5, 0);
    const bars = new InstancedMesh(barGeo, own(new MeshLambertMaterial({ color: "#ffffff" })), count);
    record.add(bars);
    const slot = (TAU * RING_R) / count;
    const barWidth = slot * 0.7;
    const angles = Float32Array.from({ length: count }, (_, i) => (TAU * i) / count);
    const turns = Array.from(angles, (a) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a));
    const m = new Matrix4();
    const pos = new Vector3();
    const scl = new Vector3();
    const tint = new Color();
    for (let i = 0; i < count; i++) bars.setColorAt(i, TONE_BAR);

    // The tonearm, from a pivot off the back right of the ring to the record's lead-in,
    // its head over the bar that's playing. It doesn't turn with the record.
    const armInk = own(new MeshLambertMaterial({ color: "#333333" }));
    const at = (angle: number, r: number, y: number) => new Vector3(Math.cos(angle) * r, y, -Math.sin(angle) * r);
    const pivot = at(ARM_PIVOT, RING_R + BAR_REACH + 0.62, 0);
    const tip = at(NEEDLE, DISC_R + 0.12, 0);
    const reach = Math.hypot(tip.x - pivot.x, tip.z - pivot.z);
    const heading = Math.atan2(-(tip.z - pivot.z), tip.x - pivot.x);

    const arm = new Group();
    arm.position.copy(pivot);
    arm.rotation.y = heading;
    scene.add(arm);
    const plinth = new Mesh(keep(new CylinderGeometry(0.24, 0.27, 0.08, 32)), own(new MeshLambertMaterial({ color: "#8a8a8a" })));
    plinth.position.y = 0.04;
    arm.add(plinth);
    const post = new Mesh(keep(new CylinderGeometry(0.05, 0.05, ARM_Y, 12)), armInk);
    post.position.y = ARM_Y / 2;
    arm.add(post);
    const weight = new Mesh(keep(new CylinderGeometry(0.11, 0.11, 0.2, 24)), armInk);
    weight.rotation.z = Math.PI / 2;
    weight.position.set(-0.26, ARM_Y, 0);
    arm.add(weight);
    const tubeGeo = keep(new BoxGeometry(1, 1, 1));
    tubeGeo.translate(0.5, 0, 0);
    const tube = new Mesh(tubeGeo, armInk);
    tube.scale.set(reach - 0.12, 0.07, 0.07);
    tube.position.y = ARM_Y;
    arm.add(tube);
    const head = new Mesh(keep(new BoxGeometry(0.3, 0.07, 0.17)), own(new MeshLambertMaterial({ color: "#ff5b2e" })));
    head.position.set(reach - 0.05, ARM_Y - 0.02, 0);
    arm.add(head);
    const stylus = new Mesh(keep(new BoxGeometry(0.04, ARM_Y - 0.08, 0.04)), armInk);
    stylus.position.set(reach, (ARM_Y - 0.08) / 2 + 0.06, 0);
    arm.add(stylus);

    let pipeline: PrintPipeline | null = null;
    let camera: PerspectiveCamera | null = null;
    const target = new Vector3(0, 0.06, 0);

    // Eased state.
    let last = -1;
    let progress = -1;
    let liveMix = 0;
    let energy = 0.5;
    let turn = NEEDLE + 0.9; // the record's angle

    const fitRadius = RING_R + BAR_REACH + 0.32;

    return {
        mount(p, size) {
            pipeline = p;
            camera = new PerspectiveCamera(FOV, size.w / Math.max(1, size.h), 0.1, 100);
        },

        update(scroll, timeSec) {
            if (!pipeline || !camera) return;
            const now = performance.now();
            const dt = last < 0 ? 1 / 60 : Math.min(0.1, (now - last) / 1000);
            last = now;

            const live = deck.playing();
            liveMix = damp(liveMix, live ? 1 : 0, 2.5, dt);
            progress = progress < 0 ? scroll : damp(progress, scroll, 5, dt);
            energy = damp(energy, live ? energyOf(sectionEnergyAt(timeSec, map.sections) || lo) : 0.5, 1.5, dt);

            // Silent, the record idles round; playing, it turns so the bar for this
            // moment of the song sits under the needle (swinging there first, to cue).
            if (live) {
                const cue = NEEDLE - (TAU * (timeSec % length)) / length;
                turn += wrapAngle(cue - turn) * (1 - Math.exp(-3 * dt));
            } else {
                turn -= dt * 0.07;
            }
            turn = wrapAngle(turn);
            record.rotation.y = turn;

            const under = Math.round((wrapAngle(NEEDLE - turn) / TAU) * count + count) % count;
            const depth = lerp(0.1, 0.32, liveMix);

            for (let i = 0; i < count; i++) {
                const t = timeSec - rippleDelay(i, under, count, 0.3);
                const beat = lerp(gridEnvelope(t, map.bpm, 0.16), beatEnvelope(t, map.beats, 0.16), liveMix);
                const cut = lerp(gridEnvelope(t, map.bpm, 0.12, 4), beatEnvelope(t, map.downbeats, 0.12), liveMix);

                const h = Math.min(1.15, profile[i] * (0.62 + 0.45 * energy) * (1 + depth * beat));
                pos.set(Math.cos(angles[i]) * RING_R, 0, -Math.sin(angles[i]) * RING_R);
                scl.set(0.12 + BAR_REACH * h, 0.05 + 0.48 * h, barWidth);
                bars.setMatrixAt(i, m.compose(pos, turns[i], scl));

                // Overprint where the song is: the bars under the needle while it plays,
                // and a flash round the ring on each downbeat (only at the needle, and
                // faint, while silent).
                const d = Math.min(Math.abs(i - under), count - Math.abs(i - under));
                const nearNeedle = Math.exp(-(d * d) / (2 * 3.2 * 3.2));
                const hot =
                    liveMix * (nearNeedle * (0.78 + 0.22 * beat) + 0.22 * cut) + (1 - liveMix) * 0.4 * cut * nearNeedle;
                bars.setColorAt(i, tint.copy(TONE_BAR).lerp(TONE_HOT, clamp01(hot)));
            }
            bars.instanceMatrix.needsUpdate = true;
            if (bars.instanceColor) bars.instanceColor.needsUpdate = true;

            // The camera: high above as the chapter arrives, tilting down and closing in as
            // it's read, orbiting about 35° so the bars turn through the light. Framed to
            // the plate's shape: the ring's width, or its foreshortened depth, whichever
            // binds.
            const p = progress;
            const elevation = lerp(1.25, 0.55, smooth((p - 0.05) / 0.7));
            const azimuth = lerp(-0.38, 0.24, smooth(p));
            const dolly = lerp(1.14, 0.97, smooth((p - 0.1) / 0.75));
            const tanV = Math.tan(((FOV / 2) * Math.PI) / 180);
            const tanH = tanV * camera.aspect;
            const span = Math.max(fitRadius / tanH, (fitRadius * Math.sin(elevation) + 0.55) / tanV);
            const dist = span * dolly;
            camera.position.set(
                target.x + dist * Math.cos(elevation) * Math.sin(azimuth),
                target.y + dist * Math.sin(elevation),
                target.z + dist * Math.cos(elevation) * Math.cos(azimuth),
            );
            camera.lookAt(target);

            pipeline.render(scene, camera);
        },

        dispose() {
            for (const g of geometries) g.dispose();
            for (const mat of materials) mat.dispose();
            bars.dispose();
            scene.clear();
            pipeline = null;
            camera = null;
        },
    };
}
