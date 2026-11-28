// components/v2/ui/PageLink.tsx
// A link to another page of the site as a plain, full page load (not a client-side
// next/link): the browser then plays its cross-document view transition between the two
// pages (ui/crossing.ts), the dive always boots as itself (its scroll, its opening, its hash
// landing), and Back/Forward animate the same way. Prefetch (ui/Prefetch) keeps it quick.
import type { AnchorHTMLAttributes } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string };

export function PageLink({ href, ...rest }: Props) {
    return <a href={href} {...rest} />;
}
