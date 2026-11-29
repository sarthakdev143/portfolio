// lib/seo.ts
// Structured data (JSON-LD) for search engines and AI answer engines: who this site is
// about and where else he is on the web (every page), that the home page is his
// profile, and that each case study is an article of his. Built from
// lib/config so it can't drift from what the page says. No birth date: the site keeps
// age low-key, and search results shouldn't surface it either.
import { EDUCATION, EXPERIENCE_DATA, SITE_CONFIG } from "./config";
import { caseStudyPath, type CaseStudy } from "./caseStudies";
import { FEATURED, MERGED, MORE_WORK } from "./dive";

export const PERSON_ID = `${SITE_CONFIG.url}/#person`;
export const WEBSITE_ID = `${SITE_CONFIG.url}/#website`;

/** What he's known for, as search engines and answer engines should file him. */
const KNOWS_ABOUT = [
    "Full-stack development",
    "AI engineering",
    "LLM agents",
    "TypeScript",
    "Next.js",
    "React",
    "Python",
    "Go",
    "Java",
    "WebGL",
    "Web application security",
    "Open-source software",
    "AI agents",
    "MCP security",
    "three.js",
    "Browser game development",
    "Automation pipelines",
];

/** The current employer(s): roles whose period runs to the present. */
function currentEmployers() {
    // (The current role's company is confidential: it isn't named.)
    return EXPERIENCE_DATA.filter((job) => /present$/i.test(job.period) && job.company !== "Confidential").map((job) => ({
        "@type": "Organization",
        // "iMerit · Ango Scholars" → "iMerit": the programme isn't the organisation.
        name: job.company.split(" · ")[0],
    }));
}

/** Schools by city-free name ("Little Wonders Convent School, Indore" → "Little Wonders Convent School"). */
function school(institution: string) {
    return { "@type": "EducationalOrganization", name: institution.replace(/,\s*[^,]+$/, "") };
}

export function siteJsonLd() {
    const [firstName, ...rest] = SITE_CONFIG.name.split(" ");
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Person",
                "@id": PERSON_ID,
                name: SITE_CONFIG.name,
                givenName: firstName,
                familyName: rest.join(" "),
                url: SITE_CONFIG.url,
                jobTitle: "Full-Stack & AI Engineer",
                description: SITE_CONFIG.description,
                address: {
                    "@type": "PostalAddress",
                    addressLocality: "Indore",
                    addressRegion: "Madhya Pradesh",
                    addressCountry: "IN",
                },
                email: `mailto:${SITE_CONFIG.email}`,
                sameAs: [SITE_CONFIG.socials.github, SITE_CONFIG.socials.linkedin],
                worksFor: currentEmployers(),
                // A school he finished is alma mater; the degree he's still on is an affiliation.
                alumniOf: EDUCATION.filter((e) => e.note !== "Pursuing").map((e) => school(e.institution)),
                affiliation: EDUCATION.filter((e) => e.note === "Pursuing").map((e) => school(e.institution)),
                knowsAbout: KNOWS_ABOUT,
            },
            {
                "@type": "WebSite",
                "@id": WEBSITE_ID,
                url: SITE_CONFIG.url,
                name: SITE_CONFIG.name,
                inLanguage: "en",
                author: { "@id": PERSON_ID },
            },
        ],
    };
}

const absolute = (href: string) => (href.startsWith("http") ? href : `${SITE_CONFIG.url}${href}`);

/** A featured project as schema.org files it: the game a VideoGame, the rest software. */
function projectNode(p: (typeof FEATURED)[number]) {
    const source = p.links.find((l) => l.href.includes("github.com"))?.href;
    const page = p.links.find((l) => !l.href.includes("github.com"))?.href;
    const base = {
        name: p.name,
        description: `${p.what} ${p.problem}`,
        author: { "@id": PERSON_ID },
        ...(page ? { url: absolute(page) } : source ? { url: source } : {}),
    };
    if (p.id === "unkneel") return { "@type": "VideoGame", ...base, gamePlatform: "Web browser", playMode: "MultiPlayer", applicationCategory: "Game" };
    if (p.id === "doomscroller") return { "@type": "WebApplication", ...base, applicationCategory: "MultimediaApplication", operatingSystem: "Web browser" };
    return { "@type": "SoftwareSourceCode", ...base, ...(source ? { codeRepository: source } : {}), programmingLanguage: p.tech[0] };
}

/** The home page is his profile, listing his work and the open-source code merged under his name. */
export function profilePageJsonLd() {
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "ProfilePage",
                "@id": `${SITE_CONFIG.url}/#profile`,
                url: SITE_CONFIG.url,
                name: SITE_CONFIG.title,
                isPartOf: { "@id": WEBSITE_ID },
                mainEntity: { "@id": PERSON_ID },
                hasPart: { "@id": `${SITE_CONFIG.url}/#projects` },
            },
            {
                "@type": "ItemList",
                "@id": `${SITE_CONFIG.url}/#projects`,
                name: `Projects by ${SITE_CONFIG.name}`,
                itemListElement: [
                    ...FEATURED.map((p, i) => ({ "@type": "ListItem", position: i + 1, item: projectNode(p) })),
                    ...MORE_WORK.map((m, i) => ({
                        "@type": "ListItem",
                        position: FEATURED.length + i + 1,
                        item: { "@type": "CreativeWork", name: m.name, description: m.what, url: absolute(m.href), author: { "@id": PERSON_ID } },
                    })),
                ],
            },
            {
                "@type": "ItemList",
                "@id": `${SITE_CONFIG.url}/#merged`,
                name: `Open-source pull requests by ${SITE_CONFIG.name}, merged by maintainers`,
                itemListElement: MERGED.map((m, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    item: { "@type": "SoftwareSourceCode", name: m.title, url: m.href, codeRepository: `https://github.com/${m.repo}`, author: { "@id": PERSON_ID }, dateModified: m.merged },
                })),
            },
        ],
    };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so no string can close the tag. */
export function serializeJsonLd(data: unknown): string {
    return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** What a case study is about, as schema.org sees it: 8x the company, Downbeat a web
 *  app, and the open-source projects their repositories. */
function aboutOf(c: CaseStudy) {
    if (c.slug === "8x") return { "@type": "Organization", name: "8x" };
    if (c.slug === "unkneel") {
        return { "@type": "VideoGame", name: c.name, url: c.links[0]?.href, gamePlatform: "Web browser", playMode: "MultiPlayer" };
    }
    const link = c.links[0]?.href;
    if (link && !link.includes("github.com")) {
        return { "@type": "WebApplication", name: c.name, url: link, applicationCategory: "MultimediaApplication", operatingSystem: "Web browser" };
    }
    return { "@type": "SoftwareSourceCode", name: c.name, ...(link ? { codeRepository: link } : {}) };
}

/** A case study page: an article by him, about the project, one step below home. */
export function caseStudyJsonLd(c: CaseStudy) {
    const url = `${SITE_CONFIG.url}${caseStudyPath(c.slug)}`;
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Article",
                "@id": `${url}#article`,
                headline: c.seoTitle,
                description: c.description,
                url,
                mainEntityOfPage: url,
                image: `${SITE_CONFIG.url}${caseStudyPath(c.slug)}/opengraph-image`,
                inLanguage: "en",
                author: { "@id": PERSON_ID },
                publisher: { "@id": PERSON_ID },
                isPartOf: { "@id": WEBSITE_ID },
                about: aboutOf(c),
                keywords: c.stack.join(", "),
            },
            {
                "@type": "BreadcrumbList",
                itemListElement: [
                    { "@type": "ListItem", position: 1, name: SITE_CONFIG.name, item: SITE_CONFIG.url },
                    { "@type": "ListItem", position: 2, name: c.name, item: url },
                ],
            },
        ],
    };
}
