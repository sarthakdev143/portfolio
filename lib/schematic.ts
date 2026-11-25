// The shape of a project's architecture (its `diagram` in lib/config): the nodes data
// flows through, in order. The lake lays each one out as lanterns on the water
// (components/world/constellation.ts); describe() is its text alternative.

export type SchematicNode = { label: string; sub?: string };

export type Diagram =
    | { kind: "pipeline"; caption: string; nodes: SchematicNode[] }
    | { kind: "stack"; caption: string; nodes: SchematicNode[] }
    | { kind: "loop"; caption: string; nodes: SchematicNode[] }
    | { kind: "graph"; caption: string; nodes: SchematicNode[] }
    | {
          kind: "fanout";
          caption: string;
          groupLabel?: string;
          source: SchematicNode;
          agents: SchematicNode[];
          sink: SchematicNode;
          out: SchematicNode;
      }
    | { kind: "secure"; caption: string; left: SchematicNode; right: SchematicNode; tunnel: string };

export type DiagramKind = Diagram["kind"];

/** What each kind of drawing is called on the card. */
export const KIND_LABEL: Record<DiagramKind, string> = {
    pipeline: "Pipeline",
    stack: "Layers",
    loop: "Loop",
    graph: "Graph",
    fanout: "Fan-out",
    secure: "Channel",
};

/** Every node in a diagram, in flow order (for its text alternative). */
export function nodesOf(d: Diagram): SchematicNode[] {
    switch (d.kind) {
        case "fanout":
            return [d.source, ...d.agents, d.sink, d.out];
        case "secure":
            return [d.left, { label: d.tunnel }, d.right];
        default:
            return d.nodes;
    }
}

/** A sentence a screen reader can read in place of the drawing. */
export function describe(d: Diagram): string {
    const name = (n: SchematicNode) => (n.sub ? `${n.label} (${n.sub})` : n.label);
    switch (d.kind) {
        case "fanout":
            return `${name(d.source)} fans out to ${d.agents.map(name).join(", ")}, then ${name(d.sink)}, then ${name(d.out)}. ${d.caption}.`;
        case "secure":
            return `${name(d.left)} and ${name(d.right)}, linked by ${d.tunnel}. ${d.caption}.`;
        case "stack":
            return `Layers from the bottom up: ${d.nodes.map(name).join(", ")}. ${d.caption}.`;
        case "loop":
            return `${d.nodes.map(name).join(", then ")}, then back to the start. ${d.caption}.`;
        default:
            return `${d.nodes.map(name).join(", then ")}. ${d.caption}.`;
    }
}
