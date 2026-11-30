// components/v2/holds.ts
// Each beat's hold as a fraction of its section: set by Stage from the page, read by the
// camera's path (poses.ts). On its own, with nothing imported, so that Stage, which is in
// the page's first scripts, doesn't pull three.js in with poses.ts: three arrives with the
// world, after the first paint.

export const HOLDS: number[] = [0.3, 0.5, 0.55, 0.5, 0.5, 0.5, 0.5, 0.45];
