// lib/dive.ts
// Everything the dive says, in plain words: what each thing is and why it matters.
// Facts only, each checked against its source (repos, CI runs, the PRs themselves).

import { SITE_CONFIG } from "./config";
import { MERGED_COUNT, MERGED_STARS } from "./merged";
import switches from "@/data/switches.json";

export const HERO = {
    name: "Sarthak Parulekar",
    role: "Full-stack & AI engineer",
    line: "I build autonomous systems that work 24/7.",
} as const;

export const ABOUT = {
    title: "Hi, I'm Sarthak.",
    lines: [
        "I'm an engineer from Indore, India. I've worked at four startups and iMerit, on everything from a real-time ad exchange to AI support tools, and I'm studying for a B.Tech in IoT & Cybersecurity.",
        "I like building things that keep working without me: an agent that fixes bugs in other people's open-source code, a studio that runs YouTube channels, a game you can play from a link.",
    ],
    /** Small facts carved into the stone, revealed by the visitor's light. */
    inscriptions: [
        "Founding engineer at a startup",
        "Code merged into Apache, OWASP and Kornia",
        "Head Boy, 2025–26",
        "1st place, inter-school debate",
        "A language model trained from scratch",
    ],
} as const;

export type Link = { label: string; href: string };

export type Featured = {
    id: "oss-scout" | "doomscroller" | "unkneel" | "toolwarden";
    name: string;
    kind: string;
    what: string;
    problem: string;
    proof: string[];
    links: Link[];
    tech: string[];
};

/** Doomscroller is a product now: its own site, and whether it's open yet. At launch, set
 *  status to "live": every "Join the waitlist" on this site becomes "Try it". */
/** Doomscroller's state comes from data/switches.json, which the "Site switches" workflow
 *  (Actions → Site switches → Run workflow) sets: "waitlist" or "live". */
export const DOOMSCROLLER = {
    site: "https://doomscroller-studio.pages.dev",
    status: (switches.doomscroller === "live" ? "live" : "waitlist") as "waitlist" | "live",
};
export const DOOMSCROLLER_CTA = DOOMSCROLLER.status === "live" ? "Try it" : "Join the waitlist";

export const PROJECTS_INTRO = {
    title: "Projects",
    line: "Things I've built, what they do, and the problem each one solves.",
} as const;

/** Shown two at a time, in this order. */
export const FEATURED: Featured[] = [
    {
        id: "oss-scout",
        name: "OSS-Scout",
        kind: "AI agent",
        what: "An AI agent that contributes to open source. It finds a real issue in a project, writes a test that proves the bug, fixes it, checks its own work and opens the pull request.",
        problem: "Making a good open-source contribution takes hours of searching, setup and testing. OSS-Scout does that legwork end to end, in a draft mode that waits for approval or on autopilot.",
        proof: [`${MERGED_COUNT} PRs merged`, "Apache · OWASP · Kornia", `${MERGED_STARS} across merged repos`],
        links: [
            { label: "Case study", href: "/work/oss-scout" },
            { label: "Source", href: "https://github.com/sarthakdev143-lite/oss-scout" },
        ],
        tech: ["TypeScript", "Bun", "opencode", "Docker", "GitHub Actions"],
    },
    {
        id: "doomscroller",
        name: "Doomscroller",
        kind: "AI video SaaS",
        what: "Turns long videos into YouTube Shorts, Instagram Reels and TikToks. Send a podcast, interview or stream: it finds the moments worth posting, cuts each on the sentence, captions it word by word and keeps the speaker in frame.",
        problem: "Clipping a long video for short-form means hours of scrubbing and editing. Doomscroller hands back each Short ready to post, with its title, description, hashtags, thumbnail and the best times to post it.",
        proof: ["Shorts · Reels · TikTok", "REST API and MCP server", "Began on my 2 channels, 100k+ views"],
        links: [
            { label: DOOMSCROLLER_CTA, href: DOOMSCROLLER.site },
            { label: "Case study", href: "/work/doomscroller" },
            { label: "Source", href: "https://github.com/sarthakdev143-lite/doomscroller" },
        ],
        tech: ["Python", "FastAPI", "FFmpeg", "Deepgram", "Cloudflare", "YouTube APIs"],
    },
    {
        id: "unkneel",
        name: "Unkneel",
        kind: "Browser game",
        what: "A multiplayer shooter that runs in your browser. Share a link and up to 12 players are in the same match in seconds: no download, no install.",
        problem: "Its own twist, Rise mode: a fatal body shot drops you to your knees with your sidearm instead of killing you. Take down an enemy from there and you're back on your feet.",
        proof: ["3 maps · 8 guns · 5 modes", "Up to 12 players", "Server-authoritative, 60 Hz"],
        links: [
            { label: "Play it", href: "https://unkneel.pages.dev" },
            { label: "Case study", href: "/work/unkneel" },
        ],
        tech: ["three.js", "Node.js", "WebSockets", "SQLite"],
    },
];

export type MoreWork = { name: string; what: string; href: string };

export const MORE_WORK: MoreWork[] = [
    { name: "Downbeat", what: "Turns a song and raw phone clips into a music video cut on the beat, entirely in the browser.", href: "/work/downbeat" },
    { name: "Toolwarden", what: "A firewall for AI assistants: it blocks a tool that quietly changes its instructions or reaches for your passwords and keys.", href: "https://github.com/sarthakdev143-lite/toolwarden" },
    { name: "Wingman", what: "A real-time interview assistant: it hears the question from your speakers and starts answering in under a second.", href: "https://github.com/sarthakdev143-lite/wingman" },
    { name: "Shadow", what: "A 2.2-million-parameter language model, designed and trained from scratch in PyTorch.", href: "https://github.com/sarthakdev143-lite/shadow-poem-generator" },
    { name: "Toofan Express", what: "A team of AI agents that writes, edits and lays out a whole newspaper.", href: "https://github.com/sarthakdev143-lite/toofan-express" },
    { name: "SeekCode", what: "Turns an ordinary chat model into a coding agent that plans, edits, tests and commits.", href: "https://github.com/sarthakdev143-lite/seekcode" },
    { name: "Sentinel C2", what: "A Windows red-team research implant for authorised security testing.", href: "https://github.com/sarthakdev143-lite/sentinel" },
    { name: "PDF encryption research", what: "About 7,000 probes across six PDF engines found three bugs, including one in ReportLab's encryption.", href: "https://github.com/sarthakdev143-lite/pdf-encryption-research" },
];

export type Job = { role: string; company: string; period: string; line: string };

export const EXPERIENCE_INTRO = {
    title: "Experience",
    line: "Where I've worked, and what I did there.",
} as const;

export const JOBS: Job[] = [
    { role: "Software Engineer", company: "Confidential", period: "Oct 2026 – Present", line: "Software engineering on a project for Cisco." },
    { role: "AI Quality Analyst (GenAI)", company: "iMerit", period: "Sep 2026 – Present", line: "Evaluating AI customer-support conversations for a Fortune 5 client: accuracy, safety and tone." },
    { role: "Software Engineer (contract)", company: "8x", period: "Oct – Nov 2026", line: "Owned the customer support platform: chat widget, help center and AI-drafted replies." },
    { role: "Founding Engineer", company: "Augment Infotech", period: "Apr – Sep 2026", line: "Shipped for seven enterprise clients: a real-time ad exchange for DX Kulture, live Korean–English translation inside Outlook for Samsung SDS, and a Copilot agent for the American College of Radiology." },
    { role: "Frontend Developer Intern", company: "RavWolf", period: "Oct 2025 – Mar 2026", line: "Built the React interface and wired the Python APIs for an early-stage AI product." },
];

export const SKILLS: { group: string; items: string[] }[] = [
    { group: "Languages", items: ["TypeScript", "JavaScript", "Python", "Java", "Go", "SQL", "Nim"] },
    { group: "Frontend", items: ["React", "Next.js", "Tailwind CSS", "three.js", "WebGL", "WebCodecs", "Web Workers", "Electron", "Blazor"] },
    { group: "Backend", items: ["Node.js", "Bun", "FastAPI", "Flask", "Spring Boot", "REST APIs", "WebSockets", "Prisma", "JWT · OAuth2"] },
    { group: "AI", items: ["LLM agents", "MCP", "RAG", "LLM evaluation", "Whisper", "CLIP", "PyTorch", "ONNX", "Copilot Studio"] },
    { group: "Data", items: ["PostgreSQL", "Redis", "MongoDB", "MySQL", "SQLite", "ScyllaDB", "Supabase"] },
    { group: "Tools & Ops", items: ["Git", "GitHub", "GitHub Actions", "Docker", "Kubernetes", "AWS", "Vercel", "Sentry", "Prometheus · Grafana"] },
    { group: "Testing", items: ["Playwright", "JUnit", "Mockito", "Postman"] },
    { group: "Security", items: ["Web security (SSRF, CSP)", "AES-GCM · HMAC", "Penetration testing"] },
];

export { MERGED, type MergedPR } from "./merged";

export const PROOF_INTRO = {
    title: "Code merged into",
    line: "Pull requests accepted by the maintainers of these open-source projects.",
} as const;

export const CONTACT = {
    title: "Let's work together.",
    line: "Hiring, a project, or just a hello: my inbox is open.",
    email: SITE_CONFIG.email,
} as const;
