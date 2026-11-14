import { validateCheckin, isLikelyBot } from "@/lib/checkin/schema";
import { buildSheetRow, forwardToSheet } from "@/lib/checkin/sheet";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, errors: { name: "Invalid request." } }, { status: 400 });
  }

  const result = validateCheckin(body);
  if (!result.ok) return Response.json({ ok: false, errors: result.errors }, { status: 400 });

  if (isLikelyBot(result.value)) return Response.json({ ok: true });

  const row = buildSheetRow(result.value, {
    at: new Date(),
    country: request.headers.get("x-vercel-ip-country"),
    // Where the visitor came from, as the page saw it (document.referrer). This
    // request's own Referer is this site's address, so it's only a fallback for a
    // client that didn't send the field.
    referrer: result.value.referrer ?? request.headers.get("referer"),
    userAgent: request.headers.get("user-agent"),
  });
  const status = await forwardToSheet(row, process.env.CHECKIN_SHEET_URL);
  if (status === "failed") console.error("checkin: failed to forward to sheet");
  return Response.json({ ok: true });
}
