"use client";

import type React from "react";

export type CheckInShellProps = {
    titleId: string;
    onClose: () => void;
    children: React.ReactNode;
};

/**
 * The non-modal card frame for the check-in: a floating riso-printed corner card that
 * stays out of the visitor's way while the page remains free to scroll and tab through.
 */
export default function CheckInShell({ titleId, onClose, children }: CheckInShellProps): React.ReactElement {
    return (
        <aside className="checkin-card" aria-labelledby={titleId}>
            <button
                type="button"
                className="checkin-close"
                onClick={onClose}
                aria-label="Dismiss check-in"
                title="Dismiss (Esc)"
            >
                <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12">
                    <path
                        d="M1.5 1.5l9 9M10.5 1.5l-9 9"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="square"
                    />
                </svg>
            </button>
            <div className="checkin-scroll" data-lenis-prevent>
                {children}
            </div>
        </aside>
    );
}
