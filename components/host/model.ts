// Pure helpers for the character host: which cut-out / face image to show, and the
// bubble's typing state. (Named model.ts, not host.ts: on a case-insensitive disk
// "./Host" would otherwise resolve to it.)

export type HostPose = "idle" | "wave" | "talk" | "think" | "celebrate" | "laptop" | "point";

export type HostFace =
    | "neutral"
    | "smile"
    | "laugh"
    | "surprised"
    | "wink"
    | "talking"
    | "blink"
    | "curious"
    | "determined";

/** Face order matches the f-<index>.webp files. */
export const FACE_ORDER: readonly HostFace[] = [
    "neutral",
    "smile",
    "laugh",
    "surprised",
    "wink",
    "talking",
    "blink",
    "curious",
    "determined",
];

/**
 * Each expression's real pixel size and where its face sits in it (the centroid of the
 * skin, measured from the cut-outs). The heads are drawn at one scale but placed a
 * little differently in each image, so the chip has to re-centre per face or it jumps
 * every time the mouth swaps while typing.
 */
export const FACE_ART: Record<HostFace, { width: number; height: number; cx: number; cy: number }> = {
    neutral: { width: 364, height: 381, cx: 186, cy: 177 },
    smile: { width: 340, height: 380, cx: 192, cy: 178 },
    laugh: { width: 343, height: 380, cx: 193, cy: 175 },
    surprised: { width: 355, height: 397, cx: 195, cy: 187 },
    wink: { width: 354, height: 399, cx: 200, cy: 188 },
    talking: { width: 352, height: 402, cx: 204, cy: 188 },
    blink: { width: 356, height: 399, cx: 195, cy: 191 },
    curious: { width: 361, height: 402, cx: 203, cy: 193 },
    determined: { width: 354, height: 400, cx: 199, cy: 191 },
};

/** Image px → chip px. About a head and its hair across a chip. */
const FACE_SCALE = 0.235 / 48;

/**
 * Where to draw a face inside a round chip `chip` px across (its inside, within the
 * border): the face centred across, a touch below the middle so the hair has room.
 */
export function faceCrop(f: HostFace, chip: number) {
    const { width, height, cx, cy } = FACE_ART[f];
    const scale = FACE_SCALE * chip;
    return {
        scale,
        width: width * scale,
        height: height * scale,
        left: chip / 2 - cx * scale,
        top: chip * 0.56 - cy * scale,
    };
}

/** Real pixel sizes of the cut-outs, so next/image reserves the right box. */
export const POSE_SIZE: Record<HostPose, { width: number; height: number }> = {
    idle: { width: 346, height: 1083 },
    wave: { width: 535, height: 1193 },
    talk: { width: 542, height: 1194 },
    think: { width: 418, height: 1194 },
    celebrate: { width: 542, height: 1201 },
    laptop: { width: 771, height: 1059 },
    point: { width: 577, height: 1195 },
};

export function poseSrc(p: HostPose): string {
    return `/character/g-${p}.webp`;
}

export function faceSrc(f: HostFace): string {
    return `/character/f-${FACE_ORDER.indexOf(f)}.webp`;
}

export type TypedState = { text: string; count: number };

/**
 * Visible characters and completion for `text`. Progress is keyed to the text it
 * was made for, so a stale count from a previous line can never reveal a new one.
 */
export function typedState(state: TypedState, text: string, reduced: boolean) {
    const count = reduced ? text.length : state.text === text ? Math.min(state.count, text.length) : 0;
    return { count, done: count >= text.length };
}
