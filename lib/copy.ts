// The site's spoken copy, in one place so the words can be checked against the spec.
// Opening (Task 6) lives here; the check-in prompts (Task 7) and chapter copy (Task 8)
// join it.

/** What the host says in the opening. */
export const HOST_LINES = {
    greeting: "Hey, I'm Sarthak. Before the tour: who's visiting?",
    returning: (name: string) => `Welcome back, ${name}.`,
} as const;

/**
 * The opening's headline and proof line, already broken into the lines they're set
 * on (MaskReveal takes its lines as given, so the server HTML is final).
 * The headline reads "I build things that *run themselves*.": the accent is the
 * serif italic in riso blue, and the full stop stays in the display face.
 * No 8x numbers here: the PR count lives in the 8x chapter only.
 */
export const OPENING_COPY = {
    headline: { lines: ["I build", "things that"], accent: "run themselves", end: "." },
    proof: ["Full-stack & AI engineer.", "Four startups in, still shipping."],
} as const;
