// components/v2/ui/Prefetch.tsx
// The site's pages are full loads (ui/PageLink), so the browser fetches the next page's
// HTML when a link to it is hovered or pressed (speculation rules, "moderate"): by the click
// it's usually here, and the transition starts at once. Browsers without speculation rules
// ignore the script.
const RULES = JSON.stringify({
    prefetch: [
        {
            source: "document",
            where: {
                and: [
                    { or: [{ href_matches: "/" }, { href_matches: "/#*" }, { href_matches: "/about" }, { href_matches: "/work/*" }] },
                    // Not new tabs, and not the dive's own chapters (#oss-scout: the same page).
                    { not: { selector_matches: "[target=_blank], [href^='#']" } },
                ],
            },
            eagerness: "moderate",
        },
    ],
});

export function Prefetch() {
    return <script type="speculationrules" dangerouslySetInnerHTML={{ __html: RULES }} />;
}
