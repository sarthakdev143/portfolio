import type { Role } from "@/lib/roles";
import type { CheckinInput } from "./schema";

export type SheetRow = {
  timestamp: string;
  name: string;
  email: string;
  linkedin: string;
  role: Role;
  reason: string;
  source: string;
  country: string;
  referrer: string;
  userAgent: string;
};

export function buildSheetRow(
  v: CheckinInput,
  meta: { at: Date; country: string | null; referrer: string | null; userAgent: string | null },
): SheetRow {
  return {
    timestamp: meta.at.toISOString(),
    name: v.name,
    email: v.email,
    linkedin: v.linkedin ?? "",
    role: v.role,
    reason: v.reason,
    source: v.source,
    country: meta.country ?? "",
    referrer: meta.referrer ?? "",
    userAgent: meta.userAgent ?? "",
  };
}

/**
 * What became of a row. `failed` carries why, for the server log: the HTTP status and
 * a short piece of what came back, never the row itself.
 */
export type SheetResult = { outcome: "sent" } | { outcome: "skipped" } | { outcome: "failed"; cause: string };

/** The most of a reply's body kept in a cause. */
const CAUSE_BODY_MAX = 120;

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > CAUSE_BODY_MAX ? `${flat.slice(0, CAUSE_BODY_MAX)}…` : flat;
}

/**
 * Sends a row to the Apps Script web app (scripts/checkin-sheet.gs). It counts as sent
 * only when the script says so: a JSON `{ "ok": true }`. Anything else is a failure:
 * an error status, the script's own `{ "ok": false }`, or a page that isn't JSON at all
 * (Google's sign-in page, when the web app isn't deployed for "Anyone"). The timeout
 * covers the reply's body as well as its headers.
 */
export async function forwardToSheet(
  row: SheetRow,
  url: string | undefined,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4000,
): Promise<SheetResult> {
  if (!url) return { outcome: "skipped" };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  const exchange = async (): Promise<SheetResult> => {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(row),
      redirect: "follow",
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) return { outcome: "failed", cause: `HTTP ${res.status}: ${snippet(text)}` };
    let reply: unknown;
    try {
      reply = JSON.parse(text);
    } catch {
      return { outcome: "failed", cause: `HTTP ${res.status}, not JSON: ${snippet(text)}` };
    }
    if (typeof reply === "object" && reply !== null && (reply as { ok?: unknown }).ok === true) return { outcome: "sent" };
    return { outcome: "failed", cause: `HTTP ${res.status}, not saved: ${snippet(text)}` };
  };
  try {
    return await Promise.race([exchange(), timeout]);
  } catch (e) {
    return { outcome: "failed", cause: snippet(e instanceof Error ? `${e.name}: ${e.message}` : String(e)) };
  } finally {
    clearTimeout(timer);
  }
}
