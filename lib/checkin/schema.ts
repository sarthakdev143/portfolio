import { ROLES, type Role } from "@/lib/roles";

export type CheckinInput = {
  name: string;
  email: string;
  linkedin: string | null;
  role: Role;
  reason: string;
  source: string;
  honeypot: string;
  elapsedMs: number;
  /** Where the visitor came from: the page's `document.referrer`, sent by the check-in.
   *  "" is a direct visit (or one the browser didn't say); null means the client didn't
   *  send the field at all, so the route may fall back to the request's Referer. */
  referrer: string | null;
};

export type CheckinField = "name" | "email" | "linkedin" | "role" | "reason" | "source";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_RE = /^[A-Za-z0-9\-_%.]+$/;

export function normalizeLinkedIn(input: string): { url: string | null } | { error: string } {
  const raw = input.trim();
  if (!raw) return { url: null };
  const bad = { error: "That doesn't look like a LinkedIn profile." };

  let handle: string | null = null;
  if (/^https?:\/\//i.test(raw) || /^(www\.)?linkedin\.com/i.test(raw)) {
    let u: URL;
    try {
      u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      return bad;
    }
    const host = u.hostname.toLowerCase();
    if (host !== "linkedin.com" && host !== "www.linkedin.com") return bad;
    const m = u.pathname.match(/^\/in\/([^/]+)\/?$/);
    handle = m ? m[1] : null;
  } else {
    const m = raw.match(/^(?:@|\/?in\/)?([^/?#\s]+)\/?$/i);
    handle = m ? m[1] : null;
  }
  if (!handle || !HANDLE_RE.test(handle)) return bad;
  const url = `https://www.linkedin.com/in/${handle}`;
  // The URL must survive its own parse: "." / ".." (or "%2e") would be read as a path
  // segment and erased, and the server, re-checking the stored URL, would turn it down.
  if (new URL(url).pathname.replace(/\/$/, "") !== `/in/${handle}`) return bad;
  return { url };
}

export function validateField(
  field: CheckinField,
  value: string,
): { value: string | null } | { error: string } {
  const v = typeof value === "string" ? value.trim() : "";
  switch (field) {
    case "name":
      if (!v) return { error: "Please enter your name." };
      return { value: v.slice(0, 80) };
    case "email":
      if (v.length > 254 || !EMAIL_RE.test(v)) return { error: "That email doesn't look right." };
      return { value: v };
    case "linkedin": {
      const r = normalizeLinkedIn(v);
      return "error" in r ? r : { value: r.url };
    }
    case "role":
      if (!ROLES.some((r) => r.id === v)) return { error: "Please pick a role." };
      return { value: v };
    case "reason":
      if (!v) return { error: "Please tell me why you're here." };
      if (v.length > 200) return { error: "Keep it under 200 characters." };
      return { value: v };
    case "source":
      if (!v) return { error: "Please tell me how you found this." };
      if (v.length > 120) return { error: "Keep it under 120 characters." };
      return { value: v };
  }
}

/** The longest referrer kept. Longer ones are cut, never refused. */
export const REFERRER_MAX = 500;

/**
 * The referrer as stored: an http(s) URL, cut to REFERRER_MAX, or "" for a direct visit.
 * The visitor can't fix a bad one, so it never fails the check-in: anything that isn't
 * an http(s) URL is stored empty. Null only when the field wasn't sent at all.
 */
export function normalizeReferrer(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") return "";
  const v = raw.trim();
  // A real referrer fits well inside this; anything longer isn't worth parsing.
  if (!v || v.length > 4096) return "";
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return "";
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "";
  return u.href.slice(0, REFERRER_MAX);
}

const FIELDS: CheckinField[] = ["name", "email", "linkedin", "role", "reason", "source"];

export function validateCheckin(
  raw: unknown,
): { ok: true; value: CheckinInput } | { ok: false; errors: Partial<Record<keyof CheckinInput, string>> } {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, errors: { name: "Invalid request." } };
  }
  const o = raw as Record<string, unknown>;
  const errors: Partial<Record<keyof CheckinInput, string>> = {};
  const out: Record<string, string | null> = {};
  for (const f of FIELDS) {
    const input = typeof o[f] === "string" ? (o[f] as string) : "";
    const r = validateField(f, input);
    if ("error" in r) errors[f] = r.error;
    else out[f] = r.value;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name: out.name as string,
      email: out.email as string,
      linkedin: out.linkedin,
      role: out.role as Role,
      reason: out.reason as string,
      source: out.source as string,
      honeypot: typeof o.honeypot === "string" ? o.honeypot : "",
      elapsedMs: typeof o.elapsedMs === "number" && Number.isFinite(o.elapsedMs) ? o.elapsedMs : 0,
      referrer: normalizeReferrer(o.referrer),
    },
  };
}

export function isLikelyBot(v: CheckinInput): boolean {
  return v.honeypot.length > 0 || v.elapsedMs < 2500;
}
