// lib/seo.ts
// Structured data (JSON-LD) for search engines and AI answer engines: who this site is
// about, where else he is on the web, and that the page is his profile. Built from
// lib/config so it can't drift from what the page says. No birth date: the site keeps
// age low-key, and search results shouldn't surface it either.
import { EDUCATION, EXPERIENCE_DATA, SITE_CONFIG } from "./config";

const PERSON_ID = `${SITE_CONFIG.url}/#person`;
const WEBSITE_ID = `${SITE_CONFIG.url}/#website`;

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
];

/** The current employer(s): roles whose period runs to the present. */
function currentEmployers() {
    return EXPERIENCE_DATA.filter((job) => /present$/i.test(job.period)).map((job) => ({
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
            {
                "@type": "ProfilePage",
                "@id": `${SITE_CONFIG.url}/#profile`,
                url: SITE_CONFIG.url,
                name: SITE_CONFIG.title,
                isPartOf: { "@id": WEBSITE_ID },
                mainEntity: { "@id": PERSON_ID },
            },
        ],
    };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so no string can close the tag. */
export function serializeJsonLd(data: unknown): string {
    return JSON.stringify(data).replace(/</g, "\\u003c");
}
