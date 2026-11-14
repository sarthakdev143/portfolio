import {
    Color,
    ExtrudeGeometry,
    Group,
    Mesh,
    MeshBasicMaterial,
    PerspectiveCamera,
    Scene,
    Shape,
    ShapeGeometry,
    Vector3,
    type BufferGeometry,
    type Material,
} from "three";
import type { PrintPipeline, PrintScene } from "../pipeline";
import { inboxLayout, tagReveal } from "./inbox.layout";

// 8x's plate: the support platform Sarthak owned, as one inbox. Conversations fly in
// from both edges as chat bubbles (rounded slabs with a tail, a couple of lines of
// "text" knocked out of each) and settle, one after another, into a single column on
// an inbox tray. Past 70% the tickets are triaged: each gets an orange category pill,
// top to bottom. No real data: every line and tag is a blank shape.
//
// The blue drum prints the bubbles (near solid, the lines knocked out to bare paper) and
// the tray (a light screen); the orange drum is kept for the tags, so the moment they
// land is the moment the plate takes its second ink.
//
// Progress comes from the plate's own passage through the viewport (SceneCanvas's
// `track="plate"`), remapped so the column forms while the plate comes up the screen
// and is tagged by the time it sits mid-screen, then holds while it leaves.
//
// Colours here are ink data for the print pipeline: grey sets the blue dots, warmth the
// orange, white is bare paper. Every material is unlit, so a tone prints exactly as set.
// The camera looks nearly square on, like a press; a bubble in flight rides above the
// tray (a touch larger) and tilts, and settles flat and square into its row.

/** Plate progress at which the first bubble sets off, and at which the story is told. */
const STORY_FROM = 0.12;
const STORY_TO = 0.56;

const FOV = 18;
/** The share of the plate's height kept clear at the top for its printed labels. */
const TOP_ROOM = 0.09;
/** Slab thickness and its rounded edge (seen only as a bubble tilts in flight). */
const DEPTH = 0.05;
const BEVEL = 0.012;
/** How high a bubble flies above the tray at the plate's edge, in bubble heights. */
const LIFT = 1.9;
const TRAY_Z = -0.12;
const TRAY_DEPTH = 0.04;

const PAPER = new Color("#ffffff");
const FACE = new Color("#1c1c1c");
const WALL = new Color("#141414");
const TAG = new Color("#ff5b2e");
const TRAY_FACE = new Color("#ececec");
const TRAY_WALL = new Color("#bdbdbd");
const TRAY_HEAD = new Color("#a8a8a8");

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
};
/** Frame-rate independent ease toward a target at `rate` per second. */
const damp = (from: number, to: number, rate: number, dt: number) => lerp(from, to, 1 - Math.exp(-rate * dt));
/** A small overshoot, so a tag is stamped on rather than faded in. */
const easeOutBack = (t: number) => {
    const c = 1.5;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

/** A rounded rectangle centred on the origin; radius h/2 makes a pill. */
function roundedRect(w: number, h: number, r: number): Shape {
    const x0 = -w / 2;
    const x1 = w / 2;
    const y0 = -h / 2;
    const y1 = h / 2;
    const s = new Shape();
    s.moveTo(x0 + r, y1);
    s.lineTo(x1 - r, y1);
    s.quadraticCurveTo(x1, y1, x1, y1 - r);
    s.lineTo(x1, y0 + r);
    s.quadraticCurveTo(x1, y0, x1 - r, y0);
    s.lineTo(x0 + r, y0);
    s.quadraticCurveTo(x0, y0, x0, y0 + r);
    s.lineTo(x0, y1 - r);
    s.quadraticCurveTo(x0, y1, x0 + r, y1);
    return s;
}

/** A chat bubble centred on the origin: a rounded rectangle whose bottom-left corner
 *  sweeps down and out into a tail. */
function bubbleShape(w: number, h: number, r: number): Shape {
    const x0 = -w / 2;
    const x1 = w / 2;
    const y0 = -h / 2;
    const y1 = h / 2;
    const out = h * 0.26;
    const down = h * 0.42;
    const s = new Shape();
    s.moveTo(x0 + r, y1);
    s.lineTo(x1 - r, y1);
    s.quadraticCurveTo(x1, y1, x1, y1 - r);
    s.lineTo(x1, y0 + r);
    s.quadraticCurveTo(x1, y0, x1 - r, y0);
    s.lineTo(x0 + r * 2.2, y0);
    // Along the bottom and down to the tail's tip, then hooked back up the inside to
    // the left edge.
    s.quadraticCurveTo(x0 + r * 0.5, y0 - down * 0.15, x0 - out, y0 - down);
    s.quadraticCurveTo(x0 + r * 0.1, y0 - down * 0.45, x0, y0 + r * 0.3);
    s.lineTo(x0, y1 - r);
    s.quadraticCurveTo(x0, y1, x0 + r, y1);
    return s;
}

type Ticket = {
    group: Group;
    face: MeshBasicMaterial;
    wall: MeshBasicMaterial;
    tag: Mesh;
    tagMat: MeshBasicMaterial;
};

export type InboxOptions = {
    /** How many conversations make the column. */
    tickets?: number;
    /** A bubble's width over its height. With fewer, wider bubbles the column fills a
     *  square phone plate and prints its lines and tags big enough to read through the
     *  screen. */
    bubbleAspect?: number;
};

export function createInboxScene(opts: InboxOptions = {}): PrintScene {
    const count = Math.max(1, Math.round(opts.tickets ?? 5));
    const landed = inboxLayout(1, count);
    const gap = count > 1 ? landed[1].y - landed[0].y : 0.75;
    // A bubble takes about two thirds of its row: the rest is its tail and the air
    // between rows. Everything else is measured from its height.
    const bh = gap * 0.64;
    const bw = bh * (opts.bubbleAspect ?? 4.8);
    const radius = bh * 0.3;
    const pad = bh * 0.28;

    const geometries: BufferGeometry[] = [];
    const materials: Material[] = [];
    const keep = <G extends BufferGeometry>(g: G) => (geometries.push(g), g);
    const own = <M extends Material>(m: M) => (materials.push(m), m);
    const slab = (depth: number) => ({
        depth,
        bevelEnabled: true,
        bevelThickness: BEVEL,
        bevelSize: BEVEL,
        bevelSegments: 2,
        curveSegments: 12,
    });

    const scene = new Scene();
    const paper = own(new MeshBasicMaterial({ color: PAPER }));

    // The inbox tray the column settles on: a pale panel with a toolbar (a search field
    // and two filters, knocked out of a darker band).
    const top = -landed[0].y + bh / 2 + pad * 1.6;
    const bottom = -landed[count - 1].y - bh / 2 - bh * 0.42 - pad * 1.3;
    const header = bh * 0.7;
    const trayW = bw + pad * 3.4;
    const trayH = top - bottom + header;
    const trayY = (top + header + bottom) / 2;
    const trayFront = TRAY_Z + TRAY_DEPTH + BEVEL;
    const tray = new Mesh(keep(new ExtrudeGeometry(roundedRect(trayW, trayH, bh * 0.36), slab(TRAY_DEPTH))), [
        own(new MeshBasicMaterial({ color: TRAY_FACE })),
        own(new MeshBasicMaterial({ color: TRAY_WALL })),
    ]);
    tray.position.set(0, trayY, TRAY_Z);
    scene.add(tray);

    const headY = top + header / 2 - pad * 0.2;
    const head = new Mesh(
        keep(new ShapeGeometry(roundedRect(trayW - pad * 1.2, header * 0.78, header * 0.3))),
        own(new MeshBasicMaterial({ color: TRAY_HEAD })),
    );
    head.position.set(0, headY, trayFront + 0.001);
    scene.add(head);
    const fieldH = header * 0.38;
    const search = new Mesh(keep(new ShapeGeometry(roundedRect(bw * 0.5, fieldH, fieldH / 2))), paper);
    search.position.set(-trayW / 2 + pad * 1.5 + bw * 0.25, headY, trayFront + 0.002);
    scene.add(search);
    const filterGeo = keep(new ShapeGeometry(roundedRect(bw * 0.13, fieldH, fieldH / 2)));
    for (let k = 0; k < 2; k++) {
        const f = new Mesh(filterGeo, paper);
        f.position.set(trayW / 2 - pad * 1.5 - bw * 0.065 - k * bw * 0.17, headY, trayFront + 0.002);
        scene.add(f);
    }

    // The bubbles. One shape for all; each has its own inks, so it can print in.
    const bubbleGeo = keep(new ExtrudeGeometry(bubbleShape(bw, bh, radius), slab(DEPTH)));
    const front = DEPTH + BEVEL + 0.002; // just proud of a bubble's face, in its own space
    const avatarR = bh * 0.2;
    const avatarGeo = keep(new ShapeGeometry(roundedRect(avatarR * 2, avatarR * 2, avatarR), 16));
    const lineH = bh * 0.17;
    const textX = -bw / 2 + pad + avatarR * 2 + pad * 0.7;

    const tickets: Ticket[] = landed.map((_, i) => {
        const group = new Group();
        const face = own(new MeshBasicMaterial({ color: PAPER.clone() }));
        const wall = own(new MeshBasicMaterial({ color: PAPER.clone() }));
        group.add(new Mesh(bubbleGeo, [face, wall]));

        const avatar = new Mesh(avatarGeo, paper);
        avatar.position.set(-bw / 2 + pad + avatarR, 0, front);
        group.add(avatar);

        // Two lines of "message": a subject and a shorter preview, different lengths
        // each time so the column reads as different conversations.
        const lengths = [0.44 + 0.08 * ((i * 5) % 3), 0.26 + 0.07 * ((i * 7) % 4)];
        lengths.forEach((len, k) => {
            const w = bw * len;
            const line = new Mesh(keep(new ShapeGeometry(roundedRect(w, lineH, lineH / 2))), paper);
            line.position.set(textX + w / 2, (k === 0 ? 1 : -1) * bh * 0.18, front);
            group.add(line);
        });

        // The category tag, at the bubble's right end: an orange pill, stamped on later.
        const tagW = bw * (0.17 + 0.05 * ((i * 2) % 3));
        const tagH = bh * 0.36;
        const tagMat = own(new MeshBasicMaterial({ color: FACE.clone() }));
        const tag = new Mesh(keep(new ShapeGeometry(roundedRect(tagW, tagH, tagH / 2))), tagMat);
        tag.position.set(bw / 2 - pad - tagW / 2, 0, front + 0.002);
        tag.visible = false;
        group.add(tag);

        scene.add(group);
        return { group, face, wall, tag, tagMat };
    });

    let pipeline: PrintPipeline | null = null;
    let camera: PerspectiveCamera | null = null;
    const target = new Vector3(0, trayY, 0);

    let last = -1;
    let story = -1;

    // What the camera keeps in frame: the tray and a margin, as half extents.
    const halfW = trayW / 2 + bh * 0.5;
    const halfH = trayH / 2 + bh * 0.4;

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

            const goal = clamp01((scroll - STORY_FROM) / (STORY_TO - STORY_FROM));
            story = story < 0 ? goal : damp(story, goal, 5, dt);

            // Framing: the tray fits the plate's shape under the labels' band, whichever
            // side binds, centred in the space left; the plate's edge (layout x = ±1) is
            // the visible half-width at the column's depth.
            const tanV = Math.tan(((FOV / 2) * Math.PI) / 180);
            const tanH = tanV * camera.aspect;
            const dist = Math.max(halfH / (tanV * (1 - TOP_ROOM)), halfW / tanH) * 1.02;
            const edge = dist * tanH;
            target.y = trayY + dist * tanV * TOP_ROOM;

            const poses = inboxLayout(story, count);
            poses.forEach((pose, i) => {
                const t = tickets[i];
                const away = clamp01(Math.abs(pose.x)); // 1 out at the edge, 0 landed
                const lift = LIFT * bh * smooth(away * 1.4);
                // In flight a bubble bobs a little; it settles flat onto its row.
                const bob = 0.012 * Math.sin(timeSec * 1.3 + i * 1.7) * away;
                t.group.position.set(pose.x * edge, -pose.y + bob, lift);
                t.group.rotation.set(pose.rot * 0.3, -pose.rot * 0.5, pose.rot);
                t.face.color.copy(PAPER).lerp(FACE, pose.opacity);
                t.wall.color.copy(PAPER).lerp(WALL, pose.opacity);

                const tag = tagReveal(story, i, count);
                t.tag.visible = tag > 0.001;
                t.tag.scale.setScalar(0.3 + 0.7 * easeOutBack(tag));
                t.tagMat.color.copy(FACE).lerp(TAG, smooth(tag * 1.8));
            });

            // Nearly square on, drifting a touch as the plate is read.
            const azimuth = lerp(0.07, 0.02, smooth(story));
            const elevation = lerp(-0.06, -0.02, smooth(story));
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
            scene.clear();
            pipeline = null;
            camera = null;
        },
    };
}
