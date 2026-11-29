// app/llms.txt/route.ts → /llms.txt
// The site in plain Markdown for AI assistants and answer engines (the llms.txt
// convention): who Sarthak is, what he's built, where he's worked, how to reach him.
// Built from the same data as the page, so it can't say anything the page doesn't.
import { EDUCATION, SITE_CONFIG } from "@/lib/config";
import { ABOUT, FEATURED, HERO, JOBS, MERGED, MORE_WORK, SKILLS } from "@/lib/dive";
import { CASE_STUDIES, caseStudyPath } from "@/lib/caseStudies";

export const dynamic = "force-static";

const abs = (href: string) => (href.startsWith("http") ? href : `${SITE_CONFIG.url}${href}`);

export function GET() {
    const lines = [
        `# ${HERO.name}`,
        "",
        `> ${HERO.role} in Indore, India. ${HERO.line}`,
        "",
        ...ABOUT.lines,
        "",
        "## Featured projects",
        "",
        ...FEATURED.flatMap((p) => [
            `### ${p.name} (${p.kind})`,
            "",
            p.what,
            "",
            `Why it matters: ${p.problem}`,
            "",
            `Results: ${p.proof.join("; ")}.`,
            "",
            ...p.links.map((l) => `- [${l.label}](${abs(l.href)})`),
            "",
        ]),
        "## Case studies",
        "",
        ...CASE_STUDIES.map((c) => `- [${c.name}](${abs(caseStudyPath(c.slug))}): ${c.description}`),
        "",
        "## More work",
        "",
        ...MORE_WORK.map((m) => `- [${m.name}](${abs(m.href)}): ${m.what}`),
        "",
        "## Open-source pull requests merged by maintainers",
        "",
        ...MERGED.map((m) => `- [${m.repo}](${m.href}) (${m.merged}): ${m.title}`),
        "",
        "## Experience",
        "",
        ...JOBS.map((j) => `- ${j.role}, ${j.company} (${j.period}): ${j.line}`),
        "",
        "## Education",
        "",
        ...EDUCATION.map((e) => `- ${e.degree}, ${e.institution} (${e.period}${e.note ? `, ${e.note.toLowerCase()}` : ""})`),
        "",
        "## Skills",
        "",
        ...SKILLS.map((s) => `- ${s.group}: ${s.items.join(", ")}`),
        "",
        "## Contact",
        "",
        `- Email: ${SITE_CONFIG.email}`,
        `- GitHub: ${SITE_CONFIG.socials.github}`,
        `- LinkedIn: ${SITE_CONFIG.socials.linkedin}`,
        `- Résumé: ${abs(SITE_CONFIG.resumePath)}`,
        "",
    ];
    return new Response(lines.join("\n"), { headers: { "Content-Type": "text/markdown; charset=utf-8" } });
}
