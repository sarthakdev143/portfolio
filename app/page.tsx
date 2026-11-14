import RoleProvider from "@/components/role/RoleProvider";
import SiteHeader from "@/components/SiteHeader";
import OpeningFlow from "@/components/opening/OpeningFlow";
import Path from "@/components/chapters/Path";
import Seam from "@/components/print/Seam";
import Ending from "@/components/ending/Ending";
import SiteFooter from "@/components/SiteFooter";
import TerminalHost from "@/components/terminal/TerminalHost";

// One page, server-rendered with every chapter in it. The opening is the same for
// everyone; the client re-orders the path once a visitor picks a role, and crawlers
// and link previews see the explorer's order.

export default function Home() {
    return (
        <RoleProvider>
            <SiteHeader />
            {/* Focusable (not in the tab order) so focus lands here when the check-in
                closes, not on <body> (components/checkin/scrollLock settleFocus). */}
            <main tabIndex={-1}>
                <OpeningFlow />
                <Seam />
                <Path />
                <Seam />
                <Ending />
            </main>
            <SiteFooter />
            {/* The terminal easter egg: nothing on the page until ` or the footer's link. */}
            <TerminalHost />
        </RoleProvider>
    );
}
