"use client";

import { openTerminal } from "@/lib/terminal";

/** The footer's small way into the terminal easter egg (the other is the ` key). */
export default function TerminalLink() {
    return (
        <button type="button" className="foot-terminal t-label" onClick={openTerminal} aria-haspopup="dialog">
            <span className="foot-terminal-ps1" aria-hidden="true">
                &gt;_
            </span>
            <span className="foot-terminal-word">Terminal</span>
            <kbd className="foot-terminal-kbd" aria-hidden="true" title="or press `">
                `
            </kbd>
        </button>
    );
}
