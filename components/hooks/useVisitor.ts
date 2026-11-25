"use client";
// components/hooks/useVisitor.ts
// Who signed the visitor log on this browser (lib/checkin/visitor), read straight from
// localStorage. No provider: the terminal can open on any page, /work/* included.
import { useSyncExternalStore } from "react";
import { VISITOR_KEY, loadVisitor, type Visitor } from "@/lib/checkin/visitor";

export const VISITOR_EVENT = "sp:visitor";

let cacheRaw: string | null | undefined;
let cacheValue: Visitor | null = null;

function snapshot(): Visitor | null {
    let raw: string | null = null;
    try {
        raw = window.localStorage.getItem(VISITOR_KEY);
    } catch {
        raw = null;
    }
    if (raw !== cacheRaw) {
        cacheRaw = raw;
        cacheValue = loadVisitor({ getItem: () => raw });
    }
    return cacheValue;
}

function subscribe(fn: () => void) {
    window.addEventListener("storage", fn);
    window.addEventListener(VISITOR_EVENT, fn);
    return () => {
        window.removeEventListener("storage", fn);
        window.removeEventListener(VISITOR_EVENT, fn);
    };
}

export function useVisitor(): Visitor | null {
    return useSyncExternalStore(subscribe, snapshot, () => null);
}
