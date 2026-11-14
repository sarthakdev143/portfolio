import { describe, expect, it } from "vitest";
import { magneticPull } from "./MagneticButton";

const box = { left: 100, top: 200, width: 200, height: 60 }; // centre (200, 230)

describe("magneticPull", () => {
    it("does not move when the pointer is at the centre", () => {
        const p = magneticPull(200, 230, box, 0.3, 12);
        expect(p.x).toBeCloseTo(0);
        expect(p.y).toBeCloseTo(0);
    });

    it("follows the pointer by the given fraction", () => {
        expect(magneticPull(220, 230, box, 0.3, 12)).toEqual({ x: 6, y: 0 });
        const up = magneticPull(200, 220, box, 0.3, 12);
        expect(up.x).toBeCloseTo(0);
        expect(up.y).toBeCloseTo(-3);
    });

    it("caps the pull at `max` without changing its direction", () => {
        const p = magneticPull(300, 260, box, 0.3, 12); // raw (30, 9)
        expect(Math.hypot(p.x, p.y)).toBeCloseTo(12);
        expect(p.y / p.x).toBeCloseTo(9 / 30);
    });

    it("pulls towards the left and top edges too", () => {
        const p = magneticPull(100, 200, box, 0.3, 100); // raw (-30, -9)
        expect(p.x).toBeCloseTo(-30);
        expect(p.y).toBeCloseTo(-9);
    });
});
