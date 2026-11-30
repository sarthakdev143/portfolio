// components/v2/beats/proof.worker.ts
// Bakes the Proof rock's textures off the main thread (proof-bake.ts), drawing the names on
// an OffscreenCanvas, and hands the arrays back without copying them. Where a worker can't
// draw text (no OffscreenCanvas 2D), it says so and the page bakes it instead.
import { bakeProof } from "./proof-bake";

type Scope = { onmessage: ((e: MessageEvent<{ names: string[] }>) => void) | null; postMessage(message: unknown, transfer?: Transferable[]): void };
const scope = self as unknown as Scope;

scope.onmessage = (e) => {
    if (typeof OffscreenCanvas === "undefined") {
        scope.postMessage({ fail: true });
        return;
    }
    try {
        const b = bakeProof(e.data.names, (w, h) => new OffscreenCanvas(w, h));
        scope.postMessage(b, [b.data.buffer, b.color.buffer]);
    } catch {
        scope.postMessage({ fail: true });
    }
};
