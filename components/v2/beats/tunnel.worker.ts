// components/v2/beats/tunnel.worker.ts
// Builds the Experience tunnel's rock off the main thread (tunnel-shape.ts) and hands the
// arrays back without copying them.
import { buildTunnelArrays, type Axis } from "./tunnel-shape";

const scope = self as unknown as { onmessage: ((e: MessageEvent<Axis>) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };

scope.onmessage = (e) => {
    const a = buildTunnelArrays(e.data);
    scope.postMessage(a, [a.pos.buffer, a.nrm.buffer, a.rec.buffer, a.idx.buffer]);
};
