// Pure helpers for the character host: which cut-out / face image to show.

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
