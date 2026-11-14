"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Role } from "@/lib/roles";
import { loadVisitor, saveVisitor, type Visitor } from "@/lib/checkin/visitor";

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

export default function RoleProvider({ children }: { children: ReactNode }) {
    const [state, setState] = useState<State>({ role: null, visitor: null, admitted: false });

    // Returning visitors: read storage after hydration, never during render, so the
    // server HTML and the first client render always agree.
    useEffect(() => {
        const v = loadVisitor(browserStorage());
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot sync from localStorage after hydration
        if (v) setState({ role: v.role, visitor: v, admitted: true });
    }, []);

    // Switching paths keeps the visitor and remembers the new role for next time.
    const setRole = useCallback((r: Role) => {
        setState((s) => (s.visitor ? { ...s, role: r, visitor: { ...s.visitor, role: r } } : { ...s, role: r }));
    }, []);

    useEffect(() => {
        if (state.visitor) saveVisitor(browserStorage(), state.visitor);
    }, [state.visitor]);

    const admit = useCallback((v: Visitor) => {
        setState({ role: v.role, visitor: v, admitted: true });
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
