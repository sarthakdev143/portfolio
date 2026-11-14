import { ROLES, type Role } from "@/lib/roles";

export type Visitor = { name: string; role: Role; at: string };
export const VISITOR_KEY = "sp.visitor.v1";

export function loadVisitor(storage: Pick<Storage, "getItem"> | null): Visitor | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(VISITOR_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Visitor> | null;
    if (!p || typeof p.name !== "string" || typeof p.at !== "string") return null;
    if (!ROLES.some((r) => r.id === p.role)) return null;
    return { name: p.name, role: p.role as Role, at: p.at };
  } catch {
    return null;
  }
}

export function saveVisitor(storage: Pick<Storage, "setItem"> | null, v: Visitor): void {
  if (!storage) return;
  try {
    storage.setItem(VISITOR_KEY, JSON.stringify(v));
  } catch {
    /* storage unavailable or full: ignore */
  }
}
