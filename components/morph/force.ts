// components/morph/force.ts
// The cursor is a force on a running system, not a push on a decoration.
//
// A particle near the cursor is not "moved away from the cursor" — it is pushed by a
// field. The field has a radial part (the shove) and a tangential part (the swirl, so
// the disturbance reads as a vortex and not as a hole punched in the shape), it falls
// off smoothly with distance, and its size is scaled by the particle's depth so the
// same disturbance covers the same distance *on screen* at every depth.
//
// What the field returns is a *target* displacement — where the particle wants to be,
// not where it is. A spring-damper carries it there, so the wake trails the cursor
// and settles behind it instead of snapping to it every frame.
//
// **The field is read where the particle is, not where it rests.** That is what makes
// it a field: the shove weakens as the particle moves out of the cursor's reach, and
// the direction turns with it, so the disturbance reads as a vortex and not as a hole
// punched in the shape. A target frozen at the rest position would be a shove — it
// would carry the particle 29.5% further out and never turn at all. `step` is the
// frame the site actually runs; `integrate` alone is not.
//
// The module is pure: no DOM, no WebGL, no clock, no randomness. `stage.ts` runs the
// same function on the GPU; the numbers here are the shader's constants.

/** How the field behaves. */
export type ForceParams = {
    radius: number;    // world units, relative to the scene's scale
    strength: number;  // how hard the flow is pushed
    swirl: number;     // the tangential share of the push
    damping: number;   // 0..1, how fast the wake settles
    spring: number;    // how hard the particle returns to rest
};

/** The tuned constants. The shader's uniforms are fed from these. */
export const FORCE: ForceParams = {
    radius: 1.3,
    strength: 0.55,
    swirl: 0.35,
    damping: 0.88,
    spring: 0.06,
};

/** Where the camera sits, looking at the origin. The depth factor is relative to it. */
export const CAMERA_Z = 11;

/** A displacement, in world units. */
export type ForceOffset = { dx: number; dy: number };

/** A particle's wake: its velocity, and its offset from the shape it belongs to. */
export type ForceState = { vx: number; vy: number; ox: number; oy: number };

/** GLSL's smoothstep, to the letter: t = clamp((x - e0) / (e1 - e0), 0, 1); t * t * (3 - 2t).
 *
 *  GLSL leaves smoothstep *undefined* when edge0 >= edge1, so the falloff below is
 *  written the legal way round — 1 - smoothstep(0, radius, dist) — which is the same
 *  curve to the last bit, because smoothstep's cubic is symmetric about its
 *  midpoint: f(1 - u) == 1 - f(u). */
function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

/**
 * The force the cursor exerts on a particle at (px, py, pz), with the cursor at
 * (mx, my) on the z = 0 plane.
 *
 * The result is the *target* displacement. The spring and the damping carry the
 * particle there; see `integrate`.
 *
 * `p.radius` is the field's radius **in the scene it is in**: the stage passes
 * `uRadius * vScale`, so the field covers the same part of the screen whatever
 * the shape's size. That makes the *shape* of the field scale-invariant — a
 * particle at half the radius is pushed the same amount whatever the scene's
 * scale — but it does not make the disturbance's absolute size invariant: the
 * push itself is in world units and does not scale.
 *
 * The stage also fades the target in and out with the cursor's arrival
 * (`uMouseOn`), which this module does not model: **the numbers below assume the
 * cursor is fully present.**
 */
export function repulsion(
    px: number,
    py: number,
    pz: number,
    mx: number,
    my: number,
    p: ForceParams,
): ForceOffset {
    const dx = px - mx;
    const dy = py - my;
    // The cursor can sit exactly on a particle; the guard keeps the direction finite.
    const dist = Math.max(Math.sqrt(dx * dx + dy * dy), 1e-4);
    if (dist > p.radius) return { dx: 0, dy: 0 };
    const fall = 1 - smoothstep(0, p.radius, dist);
    // A particle further from the camera needs a bigger *world* push to move the same
    // number of pixels: a push of d at distance D covers f * d / D on screen.
    const depth = (CAMERA_Z - pz) / CAMERA_Z;
    const radial = fall * p.strength * depth;
    const swirl = fall * p.swirl * depth;
    return {
        dx: (dx / dist) * radial - (dy / dist) * swirl,
        dy: (dy / dist) * radial + (dx / dist) * swirl,
    };
}

/**
 * One frame of the spring-damper that carries a particle to its target.
 *
 *     velocity = (velocity + (target - offset) * spring) * damping
 *     offset  += velocity
 *
 * The spring appears exactly once, here: the field above returns the target alone.
 */
export function integrate(state: ForceState, target: ForceOffset, p: ForceParams): ForceState {
    const vx = (state.vx + (target.dx - state.ox) * p.spring) * p.damping;
    const vy = (state.vy + (target.dy - state.oy) * p.spring) * p.damping;
    return { vx, vy, ox: state.ox + vx, oy: state.oy + vy };
}

/**
 * One frame of the system the site runs: the field is read where the particle *is*.
 *
 * `baseX`/`baseY` are the particle's place in its shape; `state.ox`/`state.oy` are
 * how far the wake has already carried it, so the field is sampled at
 * `base + offset` — the position on screen, not the position on the drawing.
 *
 * This is the GPU's loop, in order: sample the field at the particle's current
 * position, then let the spring-damper carry it. (The shader does the same in
 * `stage.ts`, where the force pass reads the wake's own offset out of the state
 * texture.)
 */
export function step(
    state: ForceState,
    baseX: number,
    baseY: number,
    pz: number,
    mx: number,
    my: number,
    p: ForceParams,
): ForceState {
    const target = repulsion(baseX + state.ox, baseY + state.oy, pz, mx, my, p);
    return integrate(state, target, p);
}
