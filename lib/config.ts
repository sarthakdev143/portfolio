// lib/config.ts

export const SITE_CONFIG = {
    name: "Sarthak Parulekar",
    title: "Sarthak Parulekar • Full-Stack & AI Engineer",
    description:
        "Full-Stack & AI Engineer. Owned 8x's customer support platform end to end, and builds autonomous AI systems — from in-browser music-video editing to agents that ship open-source fixes.",
    // Single source of truth for metadataBase, sitemap, robots and OG tags.
    url: "https://sarthakdev.vercel.app",
    email: "sarthakdev143.official@gmail.com",
    location: "Indore, M.P., India",
    socials: {
        github: "https://github.com/sarthakdev143-lite",
        linkedin: "https://linkedin.com/in/sarthak-parulekar",
    },
    // Served from /public — the terminal's `resume` command links here.
    resumePath: "/Sarthak_Parulekar_Resume.pdf",
    accent: "var(--color-brand)",
    marqueeText: "FULL STACK & AI ENGINEER // SARTHAK PARULEKAR // ",
} as const;

export const EXPERIENCE_DATA = [
    {
        role: "Software Engineer",
        company: "8x",
        location: "Remote · Contract",
        period: "October 2026 — November 2026",
        techStack: [
            "Next.js 16", "React 19", "TypeScript", "Prisma", "PostgreSQL", "Supabase",
            "Gemini", "MCP", "Resend", "Slack API", "Playwright", "Sentry", "Vercel",
        ],
        highlights: [
            "Hired out of 8x's Playmakers trial on the strength of Downbeat (below), then handed full ownership of the customer support platform behind every 8x play and vertical.",
            "Took it from an email inbox to Intercom-style support: an embeddable chat widget shipped as an installable SDK, signed visitor identity, a public help center, and AI that answers from approved knowledge and hands over to a person.",
            "Built the AI layer: reply drafts grounded in the thread, help articles and the creator's live account data, with an answer-quality eval set, the evidence shown beside every draft, and per-client daily budgets.",
            "Hardened it for production: signed webhooks behind an SSRF guard and a transactional outbox, idempotent mail sends, a nonce-based CSP, data erasure on request, and a read-only MCP server for teammates' AI clients.",
            "Ran delivery as an agentic pipeline: I directed a planner agent that briefed coding agents in isolated worktrees, and every merge passed green CI, an AI code review and a separate AI security audit.",
        ],
        metrics: [
            { value: "273", label: "Merged PRs" },
            { value: "23", label: "Days" },
            { value: "4", label: "Creator languages" },
        ],
    },
    {
        role: "AI Quality Analyst (GenAI)",
        company: "iMerit · Ango Scholars",
        location: "Remote",
        period: "September 2026 — Present",
        techStack: ["GenAI Evaluation", "Rubric Scoring", "Groundedness", "PII & Safety", "Hallucination Detection"],
        highlights: [
            "Evaluating multi-turn GenAI customer-support conversations for a Fortune 5 consumer-electronics client, 10+ hours of production data a week under strict brand guidelines.",
            "Scoring against 10-point rubrics for relevance, groundedness, correctness, coherence, context persistence and tone; flagging PII leaks, temporal hallucinations and guardrail mis-triggers.",
        ],
    },
    {
        role: "Founding Engineer",
        company: "Augment Infotech",
        location: "On-site, Indore",
        period: "April 2026 — September 2026",
        techStack: [
            "Java", "Spring Boot", "Go", "React", "Next.js", "Blazor/.NET",
            "Python", "PostgreSQL", "Redis", "ScyllaDB", "Kubernetes/EKS", "AWS",
        ],
        highlights: [
            "Founding engineer in a zero-process startup — owned delivery end to end, across seven enterprise accounts and four timezones.",
        ],
        // One signature line per account — a caption, not a résumé bullet list.
        clients: [
            {
                name: "DX Kulture",
                role: "Backend",
                signature: "OpenRTB auction engine, targeting, pacing and fraud detection on a Go + Java real-time ad exchange.",
            },
            {
                name: "Samsung SDS",
                role: "Full-Stack",
                signature: "Live Korean ↔ English translation and AI email drafting, embedded inside Outlook.",
            },
            {
                name: "American College of Radiology",
                role: "AI Integration",
                signature: "A Copilot Studio agent automating clinical workflows across their M365 estate.",
            },
            {
                name: "HPE · Zensar · Sutherland · Veltris",
                role: "Backend",
                signature: "Spring Boot API modules with JWT/OAuth2 auth and RBAC, under C2C/C2H engagements.",
            },
        ],
    },
    {
        role: "Frontend Developer Intern",
        company: "RavWolf",
        location: "Remote",
        period: "October 2025 — March 2026",
        techStack: ["React", "Next.js", "Python", "REST APIs", "NLP", "Git"],
        highlights: [
            "Built React UI components and integrated Python backend APIs in an early-stage AI product startup.",
            "Contributed to NLP feature development and REST API integration across the full stack.",
        ],
    },
];

export const BIRTH = { year: 2008, month: 5 } as const;

// `diagram` drives a code-drawn schematic (components/ProjectSchematic.tsx) so each
// project SHOWS its architecture instead of only describing it. Copy is deliberately
// written fresh here — it is not the résumé text verbatim.
export const PROJECTS = [
    {
        id: "01",
        slug: "downbeat",
        tier: "flagship" as "flagship" | "index",
        title: "DOWNBEAT",
        tagline: "SONG IN, MUSIC VIDEO OUT",
        hook: "Drop in a song and raw phone footage, and it cuts a music video on the beat — without a byte leaving your browser.",
        desc: "It finds the song's beats, bars and sections, scores every shot for blur, shake and exposure, and a deterministic director cuts to the song's structure. Whisper times the lyrics, BlazeFace follows faces and CLIP tags each shot, all on-device in Web Workers; WebGL2 grades the result and WebCodecs exports a frame-exact MP4. Built solo in 8x's Playmakers trial — it got me hired.",
        tech: ["Next.js", "TypeScript", "WebGL2", "WebCodecs", "Web Workers", "ONNX/WASM", "Whisper", "CLIP"],
        link: "https://sarthakdev-downbeat.vercel.app",
        accent: "var(--color-brand)",
        diagram: {
            kind: "fanout",
            caption: "3 on-device models · nothing uploaded",
            groupLabel: "on-device",
            source: { label: "SONG + FOOTAGE", sub: "stays local" },
            agents: [
                { label: "WHISPER", sub: "lyrics" },
                { label: "BLAZEFACE", sub: "faces" },
                { label: "CLIP", sub: "shot tags" },
            ],
            sink: { label: "DIRECTOR", sub: "beat-locked" },
            out: { label: "MP4", sub: "WebCodecs" },
        },
    },
    {
        id: "02",
        slug: "doomscroller",
        tier: "flagship" as "flagship" | "index",
        title: "DOOMSCROLLER",
        tagline: "A SHORTS STUDIO THAT RUNS ITSELF",
        hook: "Turns long videos into captioned Shorts and runs several YouTube channels on its own, learning what to post from its own analytics.",
        desc: "AI picks the best moments in a long video, tightens the pauses and burns in word-by-word captions, Hindi included. A growth loop then posts across several channels and keeps testing posting window, title style, length and format, with a Bayesian model fed by YouTube Analytics. Quota guards, takedown-aware pauses, 1,100+ tests, and a phone-installable control panel.",
        tech: ["Python", "FastAPI", "APScheduler", "FFmpeg", "Deepgram", "YouTube APIs", "SQLite", "PWA"],
        link: "https://github.com/sarthakdev143-lite/doomscroller",
        accent: "var(--color-brand)",
        diagram: {
            kind: "loop",
            caption: "multi-channel · learns from analytics",
            nodes: [
                { label: "CLIP", sub: "AI moments" },
                { label: "CAPTION" },
                { label: "APPROVE", sub: "or auto" },
                { label: "POST" },
                { label: "LEARN", sub: "A/B" },
            ],
        },
    },
    {
        id: "03",
        slug: "oss-scout",
        tier: "flagship" as "flagship" | "index",
        title: "OSS-SCOUT",
        tagline: "OPEN SOURCE, ON AUTOPILOT",
        hook: "Finds open-source issues worth fixing, writes a failing test and the fix in a sandbox, opens the PR, and keeps re-proving the fix.",
        desc: "It screens repos for maintainer activity, merge rate and AI policy, picks unclaimed issues, then writes a failing test and a minimal fix inside a Docker sandbox. A verification gate and a separate critic model must both pass it. By default every PR waits for my approval; on autopilot it runs daily on GitHub Actions, and a nightly audit re-runs each claim — the fix must pass and reverting it must fail — closing any PR that doesn't reproduce. Its PRs have gone to OWASP, Wagtail, Rocket.Chat and djangoproject.com, and the first is merged at OWASP.",
        tech: ["TypeScript", "Bun", "opencode", "Docker", "GitHub API", "GitHub Actions"],
        link: "https://github.com/sarthakdev143-lite/oss-scout",
        accent: "var(--color-brand)",
        diagram: {
            kind: "pipeline",
            caption: "failing test first · claims re-verified",
            nodes: [
                { label: "SCREEN", sub: "repo health" },
                { label: "PICK", sub: "issue" },
                { label: "FIX", sub: "sandbox" },
                { label: "VERIFY" },
                { label: "CRITIC", sub: "2nd model" },
                { label: "PR", sub: "re-verified" },
            ],
        },
    },
    {
        id: "04",
        slug: "wingman",
        tier: "index" as "flagship" | "index",
        title: "WINGMAN",
        tagline: "IT ANSWERS BEFORE YOU DO",
        hook: "It hears the interview through your own system audio and has the answer forming before the question ends.",
        desc: "It listens to the interview through your own system audio and has a reply forming before the question finishes. A voice-activity gate wakes Whisper, Whisper feeds the model, and the answer streams into a floating overlay your screen-share can't see.",
        tech: ["Electron", "React 18", "TypeScript", "Python", "Flask", "SQLite", "Groq Whisper", "WASAPI"],
        link: "https://github.com/sarthakdev143-lite/interview-hacker",
        accent: "var(--color-brand)",
        diagram: {
            kind: "pipeline",
            caption: "~800ms to first token",
            nodes: [
                { label: "SYSTEM AUDIO", sub: "WASAPI" },
                { label: "VAD", sub: "gate" },
                { label: "WHISPER", sub: "STT" },
                { label: "LLM", sub: "answer" },
                { label: "OVERLAY", sub: "streamed" },
            ],
        },
    },
    {
        id: "05",
        slug: "shadow",
        tier: "index" as "flagship" | "index",
        title: "SHADOW",
        tagline: "A LANGUAGE MODEL, NOTHING BORROWED",
        hook: "A 2.2M-parameter language model, architected and trained from scratch — no HuggingFace anywhere.",
        desc: "2.2 million parameters, all hand-written. Multi-head self-attention, causal masking, pre-norm blocks and tied embeddings — built in raw PyTorch with no HuggingFace anywhere, then trained on a 3.7M-character corpus on nothing but a CPU.",
        tech: ["Python", "PyTorch", "Transformer", "CPU-trained"],
        link: "https://github.com/sarthakdev143-lite/shadow-poem-generator",
        accent: "var(--color-brand)",
        diagram: {
            kind: "stack",
            caption: "2.2M params · from scratch",
            nodes: [
                { label: "TOKEN + POS EMBED" },
                { label: "MULTI-HEAD ATTENTION", sub: "causal" },
                { label: "PRE-NORM · GELU FFN" },
                { label: "TIED OUTPUT HEAD" },
            ],
        },
    },
    {
        id: "06",
        slug: "toofan-express",
        tier: "index" as "flagship" | "index",
        title: "TOOFAN EXPRESS",
        tagline: "A NEWSROOM THAT NEVER SLEEPS",
        hook: "A crew of AI agents runs an entire newspaper end to end, and reflows the page live as stories change.",
        desc: "A crew of AI agents runs an entire newspaper on its own — one gathers the news, one writes it, one edits, and a constraint solver lays out the page. A finished edition falls out the other end and reflows live as stories change.",
        tech: ["Python", "FastAPI", "CrewAI", "Next.js", "PostgreSQL", "OR-Tools"],
        link: "https://github.com/sarthakdev143-lite/toofan-express",
        accent: "var(--color-brand)",
        diagram: {
            kind: "fanout",
            caption: "multi-agent · live reflow",
            source: { label: "NEWS FEEDS" },
            agents: [
                { label: "AGGREGATE" },
                { label: "WRITE" },
                { label: "COPY-EDIT" },
            ],
            sink: { label: "OR-TOOLS LAYOUT" },
            out: { label: "EDITION" },
        },
    },
    {
        id: "07",
        slug: "seekcode",
        tier: "index" as "flagship" | "index",
        title: "SEEKCODE",
        tagline: "A CHAT LLM, GIVEN HANDS",
        hook: "Turns an ordinary chat model into a coding agent that parses the repo, plans, refactors, tests and commits.",
        desc: "It turns an ordinary chat model into a coding agent that actually touches the repo. It parses the tree, walks the dependency graph, plans a change, renames safely, runs the tests, and commits — driving a web UI as its zero-cost backend.",
        tech: ["Node.js", "TypeScript", "Playwright", "tree-sitter", "Redis"],
        link: "https://github.com/sarthakdev143-lite/seekcode",
        accent: "var(--color-brand)",
        diagram: {
            kind: "graph",
            caption: "AST → plan → commit",
            nodes: [
                { label: "PARSE", sub: "tree-sitter" },
                { label: "DEP GRAPH" },
                { label: "PLAN" },
                { label: "REFACTOR" },
                { label: "TEST" },
                { label: "COMMIT" },
            ],
        },
    },
    {
        id: "08",
        slug: "sentinel-c2",
        tier: "index" as "flagship" | "index",
        title: "SENTINEL C2",
        tagline: "WINDOWS, STUDIED FROM THE INSIDE",
        hook: "A red-team implant that treats Windows as its subject, phoning home over an encrypted channel.",
        desc: "A red-team implant for authorised testing that treats the OS as its subject. It resolves WinHTTP at runtime, XORs its own strings at compile time, wraps every session in AES-256-GCM with HMAC, and phones home over a channel that needs no server of its own.",
        tech: ["Nim", "WinHTTP", "AES-256-GCM", "HMAC-SHA256", "Win32"],
        link: "https://github.com/sarthakdev143-lite/sentinel",
        accent: "var(--color-brand)",
        diagram: {
            kind: "secure",
            caption: "AES-256-GCM · HMAC-SHA256",
            left: { label: "IMPLANT", sub: "target host" },
            right: { label: "OPERATOR", sub: "async channel" },
            tunnel: "ENCRYPTED SESSION",
        },
    },
    {
        id: "09",
        slug: "yt-automation-factory",
        tier: "index" as "flagship" | "index",
        title: "YT AUTOMATION FACTORY",
        tagline: "SEVEN PLATFORMS IN, CHANNELS OUT",
        hook: "Pulls short-form video from seven platforms, edits it, and schedules uploads to several channels from a web UI or Telegram.",
        desc: "Multi-platform pipeline ingesting short-form video from 7 platforms via yt-dlp; FFmpeg editing with TikTok watermark removal, Groq-optimized metadata, faster-whisper subtitles, and batch upload/scheduling to multiple channels from a Next.js web UI and Telegram bot.",
        tech: ["Next.js 16", "FastAPI", "yt-dlp", "FFmpeg", "faster-whisper", "Groq", "SQLite"],
        link: "https://github.com/sarthakdev143-lite/ultimate-youtube-automation",
        accent: "var(--color-brand)",
        diagram: {
            kind: "pipeline",
            caption: "7 platforms · batch upload",
            nodes: [
                { label: "INGEST", sub: "yt-dlp" },
                { label: "EDIT", sub: "FFmpeg" },
                { label: "SUBTITLE", sub: "faster-whisper" },
                { label: "METADATA", sub: "Groq" },
                { label: "SCHEDULE", sub: "multi-channel" },
            ],
        },
    },
    {
        id: "10",
        slug: "pdf-encryption-research",
        tier: "index" as "flagship" | "index",
        title: "PDF ENCRYPTION RESEARCH",
        tagline: "SIX PDF ENGINES, ONE BUG",
        hook: "A fuzzing harness that found a ReportLab AES-256 bug where the correct password stops working in other readers.",
        desc: "A harness running about 7,000 no-password, authentication and fuzzing probes across 6 PDF engines (pdf.js, PDFium, MuPDF, qpdf, pypdf, pdfminer). It found 3 bugs. The headline is a medium-severity (self-assessed) ReportLab AES-256 bug: it writes non-conforming /UE, /OE and /Perms entries, so the correct password fails in MuPDF, pypdf and pdfminer. A fix PR is open upstream.",
        tech: ["Python", "pdf.js", "PDFium", "MuPDF", "qpdf", "fuzzing"],
        link: "https://github.com/sarthakdev143-lite/pdf-encryption-research",
        accent: "var(--color-brand)",
        diagram: {
            kind: "fanout",
            caption: "~7,000 probes · 6 engines · 3 bugs",
            source: { label: "PROBE HARNESS", sub: "fuzz + auth" },
            agents: [
                { label: "PDF.JS" },
                { label: "PDFIUM" },
                { label: "MUPDF" },
            ],
            sink: { label: "DIFFERENTIAL" },
            out: { label: "REPORTLAB BUG", sub: "fix PR open" },
        },
    },
];

export const SKILLS = [
    { category: "Languages", items: ["Java", "Go", "Python", "TypeScript", "JavaScript", "Node.js", "Nim"] },
    {
        category: "Backend",
        items: [
            "Spring Boot", "Spring Security", "Spring Data JPA", "Hibernate", "Maven",
            "REST API Design", "JWT", "OAuth2", "RBAC", "Microservices", "FastAPI", "Flask", "Prisma", "Webhooks",
        ],
    },
    {
        category: "Frontend",
        items: [
            "React 18/19", "Next.js (App Router)", "TypeScript", "Blazor", ".NET", "Tailwind CSS",
            "Electron", "Vite", "WebGL2", "WebCodecs", "Web Workers",
        ],
    },
    {
        category: "AI / ML",
        items: [
            "LLM Integration", "Agentic Coding Pipelines", "MCP Servers", "LLM Evals & Grounding",
            "Multi-Agent Systems (CrewAI)", "RAG", "Gemini", "Groq API", "Whisper STT",
            "On-device ML (ONNX/WASM)", "PyTorch", "Transformers (from scratch)", "AWS Bedrock", "Copilot Studio",
        ],
    },
    {
        category: "Databases",
        items: ["PostgreSQL", "MySQL", "MongoDB", "Redis", "ScyllaDB", "SQLite", "Supabase", "Schema Design", "Query Optimisation"],
    },
    {
        category: "Cloud & DevOps",
        items: [
            "AWS (EKS · Kinesis · SQS · S3 · Aurora)", "Kubernetes", "Docker", "Vercel",
            "GitHub Actions", "CI/CD", "Playwright E2E", "Sentry", "PostHog", "Prometheus", "Grafana", "Linux",
        ],
    },
    {
        category: "Security",
        items: ["AES-256-GCM", "HMAC-SHA256", "SSRF Defence", "Content Security Policy", "Windows Internals", "Penetration Testing"],
    },
];

export const EDUCATION = [
    {
        degree: "B.Tech — IoT & Cybersecurity",
        institution: "Patel College of Science and Technology, Indore",
        period: "2026 — 2030",
        note: "Pursuing",
    },
    {
        degree: "Class XII — ISC Board",
        institution: "Little Wonders Convent School, Indore",
        period: "2026",
        note: "84%",
    },
];

export const ACHIEVEMENTS = [
    "Head Boy, Little Wonders Convent School (2025–26) — elected by peers and faculty to lead the student council, manage school events and assemblies, and represent the student body, while concurrently running a software engineering internship and shipping production side projects.",
    "1st Place — Debate & Extempore (inter-school, multiple occasions).",
    "1st Place — Mono-acting, Singing, and Dancing at school-level creative competitions.",
];

export const HERO_PANELS = {
    panel1: {
        tag: "[ CORE ]",
        meta: "01 // STACK",
        title: "FULL STACK & AI ENGINEER",
        desc: "I engineer experiences from API contracts to pixel-perfect motion, shipped to production and built to last.",
        stack: [
            "TypeScript", "Next.js", "Java", "Spring Boot", "Go", "Python",
            "FastAPI", "PostgreSQL", "Prisma", "LLMs", "AWS", "Docker",
        ],
    },
    panel2: {
        tag: "[ SHIPPED ]",
        meta: "02 // 8X",
        headline: "273 PRs,\n23 days",
        subtext: "Owned 8x's customer support platform end to end, shipped through a pipeline of coding agents I directed.",
    },
    panel3: {
        tag: "[ CURRENT STATUS ]",
        title: "SHIPPING_\nIN PROD",
        desc: "Evaluating GenAI at iMerit and building autonomous AI tools, from Indore, India.",
    },
    panel4: {
        tag: "[ OPEN TO COLLABORATE ]",
        cta: "PING ME_",
    },
} as const;
