import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { CAMERA_Z, FORCE, integrate, repulsion, step } from "./force";
import type { ForceState } from "./force";

const P = { ...FORCE };

describe("repulsion", () => {
  test("does nothing when the cursor is outside the radius", () => {
    const r = repulsion(0, 0, 0, 10, 0, P);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
  });

  test("pushes away from the cursor", () => {
    const r = repulsion(1, 0, 0, 0, 0, P);
    expect(r.dx).toBeGreaterThan(0);
  });

  test("has a tangential component, so it reads as fluid and not a hole", () => {
    const r = repulsion(1, 0, 0, 0, 0, P);
    // the radial part is along +x; a swirl makes the y part non-zero
    expect(Math.abs(r.dy)).toBeGreaterThan(0);
  });

  test("scales with depth, so the disturbance lands under the cursor on screen", () => {
    const near = repulsion(1, 0, 0, 0, 0, P);
    const far = repulsion(1, 0, -3, 0, 0, P);
    expect(Math.hypot(far.dx, far.dy)).toBeGreaterThan(Math.hypot(near.dx, near.dy));
  });

  test("the radius is a parameter, not a constant, so it scales with the scene", () => {
    // The brief's own numbers here (a particle 0.2 out, a radius of 0.5) put the
    // particle *inside* the radius, where the formula says it is pushed: `dx` comes
    // out at 0.356, not 0, so that assertion cannot hold against this formula. The
    // distance is 0.8 instead — outside a tight radius of 0.5, inside the scene's 1.3.
    const tight = repulsion(0.8, 0, 0, 0, 0, { ...P, radius: 0.5 });
    expect(tight.dx).toBe(0);
    // ... and the same particle *is* disturbed by the radius the scene actually uses,
    // so the assertion is about the radius and not about the distance.
    expect(repulsion(0.8, 0, 0, 0, 0, P).dx).toBeGreaterThan(0);
  });
});

// ── The shape of the field ─────────────────────────────────────────────────

describe("the field", () => {
  test("the falloff is smoothstep(radius, 0, dist), so the shader can be the same function", () => {
    const smooth = (e0: number, e1: number, x: number) => {
      const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const dist = 0.4;
    const r = repulsion(dist, 0, 0, 0, 0, P);
    // The radial part, with no swirl in it (the particle is on the cursor's axis).
    expect(r.dx).toBeCloseTo(smooth(P.radius, 0, dist) * P.strength, 12);
  });

  test("the depth factor is exactly (11 - pz) / 11", () => {
    const near = repulsion(1, 0, 0, 0, 0, P);
    const far = repulsion(1, 0, -3, 0, 0, P);
    expect(far.dx / near.dx).toBeCloseTo(14 / 11, 12);
  });

  test("a particle exactly on the cursor is finite, not NaN", () => {
    const r = repulsion(0, 0, 0, 0, 0, P);
    expect(Number.isFinite(r.dx)).toBe(true);
    expect(Number.isFinite(r.dy)).toBe(true);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
  });

  test("the cursor off the screen (the 99 sentinel) disturbs nothing", () => {
    const r = repulsion(0, 0, 0, 99, 99, P);
    expect(r.dx).toBe(0);
    expect(r.dy).toBe(0);
  });

  test("the push is turned away from the pure radial: it is a vortex, not a hole", () => {
    const r = repulsion(1, 0, 0, 0, 0, P);
    const angle = Math.atan2(r.dy, r.dx);
    expect(angle).toBeGreaterThan(0);
    expect(angle).toBeLessThan(Math.PI / 2);
  });
});

// ── The wake: the spring and the damping ───────────────────────────────────

describe("the wake", () => {
  const rest: ForceState = { vx: 0, vy: 0, ox: 0, oy: 0 };
  const target = repulsion(1, 0, 0, 0, 0, P);

  test("the displacement is not the cursor's position: the wake trails behind it", () => {
    const one = integrate(rest, target, P);
    // The old fault: the offset *was* the cursor's position, recomputed every frame.
    expect(one.ox / target.dx).toBeCloseTo(0.0528, 4);
    expect(one.ox).toBeLessThan(target.dx);
  });

  test("the spring is what carries the particle: without it nothing moves", () => {
    const still = integrate(rest, target, { ...P, spring: 0 });
    expect(still.ox).toBe(0);
    expect(still.oy).toBe(0);
  });

  test("a constant target is reached exactly: the integrator settles on the target it is given", () => {
    let s = rest;
    for (let i = 0; i < 400; i++) s = integrate(s, target, P);
    expect(Math.abs(s.ox - target.dx)).toBeLessThan(target.dx * 1e-3);
    expect(Math.abs(s.oy - target.dy)).toBeLessThan(target.dy * 1e-3);
    // This is the integrator on its own. The site does not run it on its own — see
    // "the shipped system" below, where the field is read at the particle and the
    // wake therefore settles *short* of this target.
  });

  test("without damping the wake rings forever: the damping is what settles it", () => {
    let s = rest;
    for (let i = 0; i < 1200; i++) s = integrate(s, target, { ...P, damping: 1 });
    expect(Math.abs(s.ox - target.dx)).toBeGreaterThan(target.dx * 0.1);
  });

  test("the damping decides how the wake settles: less damping, more ring", () => {
    const peak = (damping: number) => {
      let s = rest;
      let max = 0;
      for (let i = 0; i < 400; i++) {
        s = integrate(s, target, { ...P, damping });
        max = Math.max(max, s.ox);
      }
      return max / target.dx;
    };
    expect(peak(0.5)).toBeLessThan(1.001); // damped out: it never overshoots
    expect(peak(0.88)).toBeGreaterThan(1.35); // the tuned one: it overshoots by 42%
    expect(peak(0.99)).toBeGreaterThan(1.8); // and rings for twenty seconds
  });

  test("the wake returns to rest when the cursor leaves", () => {
    let s = rest;
    for (let i = 0; i < 40; i++) s = integrate(s, target, P);
    for (let i = 0; i < 200; i++) s = integrate(s, { dx: 0, dy: 0 }, P);
    expect(Math.abs(s.ox)).toBeLessThan(1e-6);
  });
});

// ── The shader is the same function ─────────────────────────────────────────

describe("the shader", () => {
  const source = readFileSync(fileURLToPath(new URL("./stage.ts", import.meta.url)), "utf8");

  test("the shader's constants come from FORCE, not from numbers typed twice", () => {
    for (const key of ["radius", "strength", "swirl", "spring", "damping"]) {
      expect(source).toContain(`FORCE.${key}`);
    }
  });

  test("the shader's force is the same function as the reference", () => {
    const glsl = compile(extract(source, "vec2 forceTarget"));
    for (const c of cases) {
      const g = glsl({
        base: [c.px, c.py],
        offset: [0, 0],
        pz: c.pz,
        m: [c.mx, c.my],
        radius: P.radius,
        strength: P.strength,
        swirl: P.swirl,
        cameraZ: CAMERA_Z,
      }) as number[];
      const r = repulsion(c.px, c.py, c.pz, c.mx, c.my, P);
      expect(g[0]).toBeCloseTo(r.dx, 12);
      expect(g[1]).toBeCloseTo(r.dy, 12);
    }
  });

  test("the shader reads the field where the particle is, not where it rests", () => {
    const glsl = compile(extract(source, "vec2 forceTarget"));
    const g = glsl({
      base: [1, 0],
      offset: [0.2, -0.1],
      pz: 0,
      m: [0, 0],
      radius: P.radius,
      strength: P.strength,
      swirl: P.swirl,
      cameraZ: CAMERA_Z,
    }) as number[];
    // The shader adds the offset to the base before it reads the field, so the force
    // it reports is the force on the particle where it *has been carried to*.
    const r = repulsion(1.2, -0.1, 0, 0, 0, P);
    expect(g[0]).toBeCloseTo(r.dx, 12);
    expect(g[1]).toBeCloseTo(r.dy, 12);
    // ... and it is *not* the force on the particle where it rests.
    const atRest = repulsion(1, 0, 0, 0, 0, P);
    expect(g[0]).not.toBeCloseTo(atRest.dx, 6);
  });

  test("the force pass hands the shader the wake's offset, not the particle's rest place", () => {
    // The one thing the GLSL function cannot say for itself: what `main` passes as
    // the offset. `main` reads a texture, so the little evaluator above cannot
    // compile it — this checks the call instead.
    expect(source).toContain("forceTarget(vBase.xy, state.zw,");
  });

  test("the falloff is written the legal way round", () => {
    // GLSL leaves smoothstep undefined when edge0 >= edge1, so `smoothstep(radius,
    // 0.0, dist)` is not a thing a driver is obliged to compute. The shader writes
    // the falloff as 1 - smoothstep(0.0, radius, dist), which is the same curve.
    expect(source).toContain("1.0 - smoothstep(0.0, radius, dist)");
    expect(source).not.toContain("smoothstep(radius, 0.0, dist)");
  });

  test("the target fades in with the cursor's arrival", () => {
    // The stage scales the target by `uMouseOn`, which eases 0 -> 1 as the pointer
    // arrives and back as it leaves, so the disturbance does not snap on.
    expect(source).toContain("* uMouseOn");
  });

  test("a particle's wake is one texel, and the two passes name it the same way", () => {
    // The render pass reads a particle's wake at `stateUv(aIndex)`; the force pass
    // writes to the texel it names the same way. If those were two separate
    // expressions they could drift — a particle would read another's wake, and
    // nothing in the suite would notice. So there is one function, and both
    // passes use it.
    const glsl = compile(extract(source, "vec2 stateUv"));
    const size = [256, 8];
    for (const index of [0, 1, 255, 256, 257, 1000, 2047]) {
      const uv = glsl({ index, uStateSize: size }) as number[];
      expect(uv[0]).toBeCloseTo(((index % size[0]) + 0.5) / size[0], 12);
      expect(uv[1]).toBeCloseTo((Math.floor(index / size[0]) + 0.5) / size[1], 12);
    }
    // ... and the force pass takes that texel from the same function, and reads
    // *it* rather than working it out again from the fragment's own coordinates.
    expect(source).toContain("vCell = stateUv(aIndex);");
    expect(source).toContain("texture2D(uState, vCell)");
    expect(source).not.toContain("gl_FragCoord.xy / uStateSize");
  });

  test("the shader's integrator is the same equation as the reference", () => {
    const glsl = compile(extract(source, "vec4 stepForce"));
    const state: ForceState = { vx: 0.01, vy: -0.02, ox: 0.03, oy: 0.04 };
    const target = { dx: 0.07, dy: -0.05 };
    const g = glsl({
      state: [state.vx, state.vy, state.ox, state.oy],
      target: [target.dx, target.dy],
      spring: P.spring,
      damping: P.damping,
    }) as number[];
    const r = integrate(state, target, P);
    expect(g[0]).toBeCloseTo(r.vx, 12);
    expect(g[1]).toBeCloseTo(r.vy, 12);
    expect(g[2]).toBeCloseTo(r.ox, 12);
    expect(g[3]).toBeCloseTo(r.oy, 12);
  });
});

/** The inputs the shader and the reference are compared on. */
const cases = [
  { px: 1, py: 0, pz: 0, mx: 0, my: 0 },
  { px: 0, py: 0, pz: 0, mx: 0, my: 0 },
  { px: 0.4, py: 0.3, pz: 0, mx: 0, my: 0 },
  { px: -0.7, py: 0.2, pz: 0.1, mx: 0.1, my: -0.3 },
  { px: 1, py: 0, pz: -3, mx: 0, my: 0 },
  { px: 0.2, py: -0.9, pz: 0.5, mx: 0, my: 0 },
  { px: 1.3, py: 0, pz: 0, mx: 0, my: 0 },
  { px: 1.31, py: 0, pz: 0, mx: 0, my: 0 },
  { px: 0, py: 0, pz: 0, mx: 99, my: 99 },
  { px: -2.5, py: 1.1, pz: -0.6, mx: -2.2, my: 0.9 },
];

// ── The shipped system ──────────────────────────────────────────────────────
//
// The site does not integrate towards a target frozen at the particle's rest
// place. It reads the field where the particle *is*, every frame.
//
// **Which configuration these numbers describe.** They are the *reference
// configuration*: the scene's scale is 1, so the field's radius is
// `FORCE.radius` — 1.3 world units — and the particle under test rests one world
// unit from the cursor, which is 77% of the field's radius, where the falloff
// has already thinned the push a long way.
//
// The stage scales the radius with the scene (`radius = uRadius * vScale`), and
// the hero runs at 0.82 while the close runs at 1.1 — so **these are not the
// hero's numbers**. Two tests below say what the hero's are, and what the
// disturbance is where it is strongest, which is the question that decides
// whether the whole thing works: is the cursor's effect big enough to see?

describe("the shipped system", () => {
  // A particle resting a unit from the cursor, with the cursor at the origin.
  const bx = 1;
  const by = 0;
  const pz = 0;
  const mx = 0;
  const my = 0;
  const atRest = { vx: 0, vy: 0, ox: 0, oy: 0 };

  const settle = (frames: number, mouseX = mx, mouseY = my) => {
    let s = atRest;
    for (let i = 0; i < frames; i++) s = step(s, bx, by, pz, mouseX, mouseY, P);
    return s;
  };

  test("the wake settles short of the target the rest place would have given", () => {
    const shipped = Math.hypot(settle(600).ox, settle(600).oy);
    const frozen = repulsion(bx, by, pz, mx, my, P);
    const frozenMag = Math.hypot(frozen.dx, frozen.dy);
    // The shove weakens as the particle moves out of the cursor's reach, so it
    // settles 29.5% nearer than a frozen target would have carried it.
    expect(shipped).toBeCloseTo(0.062172381, 6);
    expect(shipped / frozenMag).toBeCloseTo(0.705467, 5);
    expect(shipped).toBeLessThan(frozenMag);
  });

  test("the direction turns: the disturbance is a vortex, not a shove", () => {
    const first = step(atRest, bx, by, pz, mx, my, P);
    const settled = settle(600);
    const turn = Math.atan2(settled.oy, settled.ox) - Math.atan2(first.oy, first.ox);
    // The particle has swung 1.9 degrees around the cursor, so the field's
    // direction has turned with it. A frozen target never turns: it holds 32.471
    // degrees for ever.
    expect(Math.abs(turn)).toBeGreaterThan(0.01);
    // and the frozen model, for contrast, turns not at all
    const frozen = repulsion(bx, by, pz, mx, my, P);
    expect(Math.abs(Math.atan2(frozen.dy, frozen.dx) - Math.atan2(first.oy, first.ox))).toBeLessThan(1e-9);
  });

  test("the wake overshoots, then settles", () => {
    let peak = 0;
    let s = atRest;
    for (let i = 0; i < 600; i++) {
      s = step(s, bx, by, pz, mx, my, P);
      peak = Math.max(peak, Math.hypot(s.ox, s.oy));
    }
    const settled = Math.hypot(s.ox, s.oy);
    expect(peak).toBeGreaterThan(settled * 1.4);
    expect(peak).toBeCloseTo(0.092295, 6);
  });

  test("the wake returns to rest when the cursor leaves", () => {
    expect(Math.hypot(settle(200).ox, settle(200).oy)).toBeGreaterThan(0);
    const gone = settle(600, 99, 99);
    expect(Math.hypot(gone.ox, gone.oy)).toBeLessThan(1e-6);
  });

  test("a particle resting under the cursor is not thrown across the screen", () => {
    // The cursor can sit exactly on a particle. The direction is then undefined, and
    // the guard makes it a displacement of nothing rather than a random one.
    let s = atRest;
    for (let i = 0; i < 300; i++) s = step(s, mx, my, pz, mx, my, P);
    expect(Number.isFinite(s.ox)).toBe(true);
    expect(Math.hypot(s.ox, s.oy)).toBe(0);
  });

  test("the field scales with the scene, so the same particle is pushed differently", () => {
    // The hero runs at 0.82 and the close at 1.1 — the stage scales the field's
    // radius with the shape — so a particle one world unit from the cursor sits at
    // a different fraction of the field, and is pushed by a different amount.
    const settledAt = (scale: number) => {
      let s = atRest;
      const p = { ...P, radius: P.radius * scale };
      for (let i = 0; i < 600; i++) s = step(s, bx, by, pz, mx, my, p);
      return Math.hypot(s.ox, s.oy);
    };
    expect(settledAt(0.82)).toBeCloseTo(0.0061274, 6);
    expect(settledAt(1)).toBeCloseTo(0.062172381, 6);
    expect(settledAt(1.1)).toBeCloseTo(0.097567616, 6);
  });

  test("the push is big enough to see, where the cursor is", () => {
    // The question that decides whether the whole thing works: how far does a
    // particle *next to* the cursor actually move? The camera sees
    // 2 * tan(fov / 2) * CAMERA_Z world units of height — 35 degrees at z = 11.
    const viewportHeight = 2 * Math.tan((35 * Math.PI) / 360) * CAMERA_Z;
    const near = repulsion(0.1, 0, 0, 0, 0, P);
    const push = Math.hypot(near.dx, near.dy);
    expect(push).toBeCloseTo(0.640941, 5);
    // 0.64 world units is 9.2% of the screen's height: about 70 px on a 900 px
    // screen. The wake is meant to be seen.
    expect(push / viewportHeight).toBeGreaterThan(0.09);
  });
});

// ── A very small GLSL reader ───────────────────────────────────────────────
// The force pass's GLSL is the shipped implementation of `repulsion`, so the
// strongest proof that the two agree is to *run* the GLSL. This reads the handful
// of constructs the two functions use: numbers, names, calls, swizzles, + - * /,
// comparisons, float/vec2/vec4 declarations, `if (...) return ...;` and `return ...;`

type Vec = number[];
type Value = number | Vec;

type Expr =
  | { t: "num"; v: number }
  | { t: "name"; n: string }
  | { t: "call"; n: string; a: Expr[] }
  | { t: "member"; o: Expr; s: string }
  | { t: "bin"; op: string; l: Expr; r: Expr }
  | { t: "neg"; o: Expr };

type Stmt =
  | { t: "decl"; name: string; value: Expr }
  | { t: "ifret"; cond: Expr; value: Expr }
  | { t: "ret"; value: Expr };

const LETTER: Record<string, number> = { x: 0, y: 1, z: 2, w: 3 };

const tokenize = (src: string): string[] => {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      out.push(src.slice(i, j));
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      out.push(src.slice(i, j));
      i = j;
      continue;
    }
    out.push(c);
    i++;
  }
  return out;
};

class Reader {
  private readonly ts: string[];
  private i = 0;
  constructor(src: string) {
    this.ts = tokenize(src);
  }
  peek(): string | undefined {
    return this.ts[this.i];
  }
  next(): string {
    const t = this.ts[this.i];
    if (t === undefined) throw new Error("glsl: out of tokens");
    this.i++;
    return t;
  }
  expect(want: string): void {
    const got = this.next();
    if (got !== want) throw new Error(`glsl: expected ${want}, got ${got}`);
  }
}

const parseExpr = (r: Reader): Expr => {
  const left = parseSum(r);
  const op = r.peek();
  if (op === ">" || op === "<") {
    r.next();
    return { t: "bin", op, l: left, r: parseSum(r) };
  }
  return left;
};

const parseSum = (r: Reader): Expr => {
  let left = parseTerm(r);
  for (;;) {
    const op = r.peek();
    if (op !== "+" && op !== "-") return left;
    r.next();
    left = { t: "bin", op, l: left, r: parseTerm(r) };
  }
};

const parseTerm = (r: Reader): Expr => {
  let left = parseUnary(r);
  for (;;) {
    const op = r.peek();
    if (op !== "*" && op !== "/") return left;
    r.next();
    left = { t: "bin", op, l: left, r: parseUnary(r) };
  }
};

const parseUnary = (r: Reader): Expr => {
  const t = r.peek();
  if (t === "-") {
    r.next();
    return { t: "neg", o: parseUnary(r) };
  }
  if (t === "+") {
    r.next();
    return parseUnary(r);
  }
  return parsePrimary(r);
};

const parsePrimary = (r: Reader): Expr => {
  const t = r.next();
  // A number starts with a digit — "vec2" is a type, not a number.
  if (/^[0-9.]/.test(t)) return { t: "num", v: Number(t) };
  if (t === "(") {
    const e = parseExpr(r);
    r.expect(")");
    return e;
  }
  if (/[A-Za-z_]/.test(t)) {
    if (r.peek() === "(") {
      r.next();
      const args: Expr[] = [];
      if (r.peek() !== ")") {
        for (;;) {
          args.push(parseExpr(r));
          if (r.peek() === ",") {
            r.next();
            continue;
          }
          break;
        }
      }
      r.expect(")");
      return { t: "call", n: t, a: args };
    }
    let e: Expr = { t: "name", n: t };
    while (r.peek() === ".") {
      r.next();
      e = { t: "member", o: e, s: r.next() };
    }
    return e;
  }
  throw new Error(`glsl: unexpected token ${t}`);
};

const parseStmt = (r: Reader): Stmt => {
  const t = r.next();
  if (t === "if") {
    r.expect("(");
    const cond = parseExpr(r);
    r.expect(")");
    if (r.next() !== "return") throw new Error("glsl: only `if (...) return ...;` is supported");
    const value = parseExpr(r);
    r.expect(";");
    return { t: "ifret", cond, value };
  }
  if (t === "return") {
    const value = parseExpr(r);
    r.expect(";");
    return { t: "ret", value };
  }
  const name = r.next(); // float name = ...;  /  vec2 name = ...;
  r.expect("=");
  const value = parseExpr(r);
  r.expect(";");
  return { t: "decl", name, value };
};

const single = (op: string, x: number, y: number): number => {
  switch (op) {
    case "+":
      return x + y;
    case "-":
      return x - y;
    case "*":
      return x * y;
    case "/":
      return x / y;
    case ">":
      return x > y ? 1 : 0;
    case "<":
      return x < y ? 1 : 0;
    case ">=":
      return x >= y ? 1 : 0;
    case "<=":
      return x <= y ? 1 : 0;
    case "==":
      return x === y ? 1 : 0;
    default:
      throw new Error(`glsl: unknown operator ${op}`);
  }
};

const arith = (op: string, a: Value, b: Value): Value => {
  if (Array.isArray(a) || Array.isArray(b)) {
    const av = Array.isArray(a) ? a : [a as number];
    const bv = Array.isArray(b) ? b : [b as number];
    const n = Math.max(av.length, bv.length);
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      out.push(single(op, av[Math.min(i, av.length - 1)], bv[Math.min(i, bv.length - 1)]));
    }
    return out;
  }
  return single(op, a as number, b as number);
};

const vec = (args: Value[], n: number): Vec => {
  const out: number[] = [];
  for (const a of args) {
    if (Array.isArray(a)) out.push(...a);
    else out.push(a);
  }
  while (out.length < n) out.push(0);
  return out.slice(0, n);
};

const call = (name: string, args: Value[]): Value => {
  switch (name) {
    case "length": {
      const v = args[0] as Vec;
      return Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    }
    case "max":
      return Math.max(args[0] as number, args[1] as number);
    case "min":
      return Math.min(args[0] as number, args[1] as number);
    case "abs":
      return Math.abs(args[0] as number);
    case "clamp": {
      const x = args[0] as number;
      return Math.min(args[2] as number, Math.max(args[1] as number, x));
    }
    case "floor":
      return Math.floor(args[0] as number);
    case "mod": {
      const x = args[0] as number;
      const y = args[1] as number;
      // GLSL's mod: the sign follows the divisor.
      return x - y * Math.floor(x / y);
    }
    case "smoothstep": {
      const e0 = args[0] as number;
      const e1 = args[1] as number;
      const x = args[2] as number;
      const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    }
    case "vec2":
      return vec(args, 2);
    case "vec3":
      return vec(args, 3);
    case "vec4":
      return vec(args, 4);
    default:
      throw new Error(`glsl: unknown function ${name}`);
  }
};

const evalExpr = (e: Expr, env: Map<string, Value>): Value => {
  switch (e.t) {
    case "num":
      return e.v;
    case "name": {
      const v = env.get(e.n);
      if (v === undefined) throw new Error(`glsl: unknown name ${e.n}`);
      return v;
    }
    case "neg": {
      const v = evalExpr(e.o, env);
      return typeof v === "number" ? -v : v.map((x) => -x);
    }
    case "member": {
      const v = evalExpr(e.o, env);
      if (!Array.isArray(v)) throw new Error("glsl: swizzle of a number");
      // One letter is a component (a float); more than one is a vector.
      const parts = e.s.split("").map((c) => v[LETTER[c]]);
      return parts.length === 1 ? parts[0] : parts;
    }
    case "call":
      return call(e.n, e.a.map((a) => evalExpr(a, env)));
    case "bin": {
      const l = evalExpr(e.l, env);
      const r = evalExpr(e.r, env);
      return arith(e.op, l, r);
    }
  }
};

const evalStmt = (s: Stmt, env: Map<string, Value>): Value | null => {
  switch (s.t) {
    case "decl":
      env.set(s.name, evalExpr(s.value, env));
      return null;
    case "ifret": {
      const c = evalExpr(s.cond, env);
      if (typeof c !== "number") throw new Error("glsl: the condition must be a number");
      if (c === 0) return null;
      return evalExpr(s.value, env);
    }
    case "ret":
      return evalExpr(s.value, env);
  }
};

/** Pulls one function out of a GLSL source, braces and all. */
const extract = (src: string, signature: string): string => {
  const at = src.indexOf(signature);
  if (at < 0) throw new Error(`glsl: ${signature} is not in the source`);
  const open = src.indexOf("{", at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(at, i + 1);
    }
  }
  throw new Error("glsl: unbalanced braces");
};

/** Compiles one GLSL function into a callable. */
const compile = (src: string) => {
  const open = src.indexOf("{");
  const header = src.slice(0, open);
  const body = src.slice(open + 1, src.lastIndexOf("}"));
  const argText = header.slice(header.indexOf("(") + 1, header.lastIndexOf(")"));
  const params = argText
    .split(",")
    .map((s) => s.trim().split(/\s+/).pop() ?? "")
    .filter((s) => s.length > 0);
  const r = new Reader(body);
  const stmts: Stmt[] = [];
  while (r.peek() !== undefined) stmts.push(parseStmt(r));
  return (args: Record<string, Value>): Value => {
    const env = new Map<string, Value>();
    // The arguments carry the function's parameters *and* the uniforms it reads
    // (`stateUv` reads `uStateSize`, which is not a parameter of it).
    for (const [k, v] of Object.entries(args)) env.set(k, v);
    for (const p of params) env.set(p, args[p]);
    for (const s of stmts) {
      const out = evalStmt(s, env);
      if (out !== null) return out;
    }
    throw new Error("glsl: the function returned nothing");
  };
};
