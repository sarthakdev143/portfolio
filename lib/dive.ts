// lib/dive.ts
// Everything the dive says, in plain words: what each thing is and why it matters.
// Facts only, each checked against its source (repos, CI runs, the PRs themselves).

import { SITE_CONFIG } from "./config";

export const HERO = {
    name: "Sarthak Parulekar",
    role: "Full-stack & AI engineer",
    line: "I build AI agents and web products that do real work on their own.",
} as const;

export const ABOUT = {
    title: "Hi, I'm Sarthak.",
    lines: [
        "I'm an engineer from Indore, India. I've worked at five startups, on everything from a real-time ad exchange to AI support tools, and I'm studying for a B.Tech in IoT & Cybersecurity.",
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
        proof: ["6 PRs merged", "Apache · OWASP · Kornia", "105k★ across merged repos"],
        links: [
            { label: "Case study", href: "/work/oss-scout" },
            { label: "Source", href: "https://github.com/sarthakdev143-lite/oss-scout" },
        ],
        tech: ["TypeScript", "Bun", "opencode", "Docker", "GitHub Actions"],
    },
    {
        id: "doomscroller",
        name: "Doomscroller",
        kind: "Automation pipeline",
        what: "A YouTube Shorts studio that runs itself. It finds clips, cuts them to vertical with captions, writes the titles and publishes on a schedule. I only approve.",
        problem: "Running a Shorts channel means hours of editing every day. Doomscroller turns that into a few taps on a phone, and learns what to post from its own analytics.",
        proof: ["Runs 2 channels", "100k+ views", "1,700+ tests"],
        links: [
            { label: "Case study", href: "/work/doomscroller" },
            { label: "Source", href: "https://github.com/sarthakdev143-lite/doomscroller" },
        ],
        tech: ["Python", "FastAPI", "FFmpeg", "Deepgram", "YouTube APIs"],
    },
    {
        id: "unkneel",
        name: "Unkneel",
        kind: "Browser game",
        what: "A multiplayer shooter that runs in your browser. Share a link and up to 12 players are in the same match in seconds: no download, no install.",
        problem: "Its own twist, Rise mode: a fatal hit drops you to your knees with a sidearm instead of killing you. Win that duel and you're back on your feet.",
        proof: ["4 maps · 8 guns · 5 modes", "Up to 12 players", "Server-authoritative, 60 Hz"],
        links: [{ label: "Play it", href: "https://unkneel.pages.dev" }],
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

export type MergedPR = {
    org: string;
    logo: string;
    repo: string;
    stars: string;
    title: string;
    href: string;
    merged: string;
    /** The maintainer who merged it. */
    mergedBy: string;
    quote?: { text: string; by: string };
};

export const PROOF_INTRO = {
    title: "Code merged into",
    line: "Pull requests accepted by the maintainers of these open-source projects.",
} as const;

export const MERGED: MergedPR[] = [
    {
        org: "career-ops",
        logo: "/orgs/career-ops-hq.png",
        repo: "career-ops-hq/career-ops",
        stars: "84.8k",
        title: "Fix the filter audit so each company is checked against its own title filter",
        href: "https://github.com/career-ops-hq/career-ops/pull/7607",
        merged: "2026-11-23",
        mergedBy: "santifer",
    },
    {
        org: "Kornia",
        logo: "/orgs/kornia.png",
        repo: "kornia/kornia",
        stars: "12.4k",
        title: "Fix the default histogram bandwidth when explicit centers are given",
        href: "https://github.com/kornia/kornia/pull/6809",
        merged: "2026-11-25",
        mergedBy: "ducha-aiki",
        quote: { text: "Thanks, both points are addressed.", by: "ducha-aiki, approving the PR" },
    },
    {
        org: "Tabularis",
        logo: "/orgs/tabularisdb.png",
        repo: "TabularisDB/tabularis",
        stars: "5.5k",
        title: "Resolve native Windows ARM64 plugin downloads",
        href: "https://github.com/TabularisDB/tabularis/pull/1597",
        merged: "2026-11-17",
        mergedBy: "debba",
        quote: { text: "That's a nice touch for something none of us can easily run natively.", by: "debba, maintainer" },
    },
    {
        org: "Apache",
        logo: "/orgs/apache.png",
        repo: "apache/amoro",
        stars: "1.2k",
        title: "Preserve projection and watermark when a Flink log source is copied",
        href: "https://github.com/apache/amoro/pull/4507",
        merged: "2026-11-24",
        mergedBy: "czy006",
        quote: { text: "LGTM", by: "czy006, maintainer" },
    },
    {
        org: "OWASP",
        logo: "/orgs/owasp.png",
        repo: "OWASP/cve-lite-cli",
        stars: "805",
        title: "Reject a flag-like value passed to --ca-cert",
        href: "https://github.com/OWASP/cve-lite-cli/pull/1534",
        merged: "2026-11-06",
        mergedBy: "sonukapoor",
        quote: { text: "Checked it on the built CLI and every bad input exits with the error. Approved.", by: "sonukapoor, maintainer" },
    },
    {
        org: "OWASP",
        logo: "/orgs/owasp.png",
        repo: "OWASP/OWASP-Hunting",
        stars: "44",
        title: "Index payloads that start with #",
        href: "https://github.com/OWASP/OWASP-Hunting/pull/98",
        merged: "2026-11-13",
        mergedBy: "0x5t4l1n",
        quote: { text: "LGTM", by: "0x5t4l1n, maintainer" },
    },
];

export const CONTACT = {
    title: "Let's work together.",
    line: "Hiring, a project, or just a hello: my inbox is open.",
    email: SITE_CONFIG.email,
} as const;
