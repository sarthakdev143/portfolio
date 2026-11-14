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

export async function forwardToSheet(
  row: SheetRow,
  url: string | undefined,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4000,
): Promise<"sent" | "skipped" | "failed"> {
  if (!url) return "skipped";
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("timeout"));
    }, timeoutMs);
  });
  try {
    const res = await Promise.race([
      fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(row),
        redirect: "follow",
        signal: controller.signal,
      }),
      timeout,
    ]);
    return res.ok ? "sent" : "failed";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
