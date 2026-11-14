"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Role } from "@/lib/roles";
import { loadVisitor, saveVisitor, type Visitor } from "@/lib/checkin/visitor";
import { loadRoleCopy, roleCopyLoaded } from "@/components/chapters/roleCopyStore";

export type RoleContextValue = {
    /** null until the visitor picks one: the server and first client render use explorer order. */
    role: Role | null;
    visitor: Visitor | null;
    /** True once the check-in is done (or a returning visitor was recognised). */
    admitted: boolean;
    setRole(r: Role): void;
    admit(v: Visitor): void;
};

const RoleContext = createContext<RoleContextValue | null>(null);

function browserStorage(): Storage | null {
    try {
        return typeof window !== "undefined" ? window.localStorage : null;
    } catch {
        // Access itself can throw (blocked cookies, sandboxed iframes).
        return null;
    }
}

type State = { role: Role | null; visitor: Visitor | null; admitted: boolean };

/** Runs `apply` once role `r`'s chapter copy is in: at once for the explorer (the
 *  server's) or if it's already loaded, else when it arrives (or fails to: the role
 *  still applies, printing the explorer's words). A role never shows before its words,
 *  so its re-ordered chapters and their copy land in one commit. */
function withRoleCopy(r: Role, apply: () => void) {
    if (r === "explorer" || roleCopyLoaded()) apply();
    else loadRoleCopy().then(apply, apply);
}

/** Calls `fn` once the page has loaded and the browser is idle (or after 3 s at most). */
function whenIdleAfterLoad(fn: () => void): () => void {
    let idle = 0;
    let timer = 0;
    const go = () => {
        if (window.requestIdleCallback) idle = window.requestIdleCallback(fn, { timeout: 3000 });
        else timer = window.setTimeout(fn, 1000);
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    return () => {
        window.removeEventListener("load", go);
        if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
        window.clearTimeout(timer);
    };
}

export default function RoleProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<State>({ role: null, visitor: null, admitted: false });

    // Returning visitors: read storage after hydration, never during render, so the
    // server HTML and the first client render always agree. They're known (and admitted)
    // at once; their role applies as soon as its copy is in (withRoleCopy).
    useEffect(() => {
        const v = loadVisitor(browserStorage());
        if (v) {
            // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot sync from localStorage after hydration
            setState({ role: null, visitor: v, admitted: true });
            withRoleCopy(v.role, () => setState((s) => (s.visitor === v ? { ...s, role: v.role } : s)));
            return;
        }
        // Everyone else: fetch the other roles' copy once the page has loaded and gone
        // quiet, so picking a role later is instant.
        return whenIdleAfterLoad(() => void loadRoleCopy().catch(() => {}));
    }, []);

    // Switching paths keeps the visitor and remembers the new role for next time.
    const setRole = useCallback((r: Role) => {
        withRoleCopy(r, () =>
            setState((s) => (s.visitor ? { ...s, role: r, visitor: { ...s.visitor, role: r } } : { ...s, role: r })),
        );
    }, []);

    useEffect(() => {
        if (state.visitor) saveVisitor(browserStorage(), state.visitor);
    }, [state.visitor]);

    const admit = useCallback((v: Visitor) => {
        setState({ role: null, visitor: v, admitted: true });
        withRoleCopy(v.role, () => setState((s) => (s.visitor === v ? { ...s, role: v.role } : s)));
    }, []);

    const value = useMemo<RoleContextValue>(
        () => ({ ...state, setRole, admit }),
        [state, setRole, admit],
    );

    return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
    const ctx = useContext(RoleContext);
    if (!ctx) throw new Error("useRole() must be used inside <RoleProvider>");
    return ctx;
}
