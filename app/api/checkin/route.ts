import { validateCheckin, isLikelyBot } from "@/lib/checkin/schema";
import { buildSheetRow, forwardToSheet } from "@/lib/checkin/sheet";
import { allow, clientAddress } from "@/lib/checkin/limit";

/**
 * Whether the post came from this site's own page. A browser says so in Sec-Fetch-Site
 * ("same-origin", or "none" for something the visitor did themselves); one too old for
 * that still sends an Origin, which must name the host this request was sent to (on
 * Vercel that's the production or the preview domain alike). Anything else, a missing
 * or "null" Origin included, is another site's page posting here.
 */
function fromThisSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let from: string;
  try {
    from = new URL(origin).host.toLowerCase();
  } catch {
    return false; // "null", or not a URL at all
  }
  if (!from) return false;
  const hosts = [request.headers.get("x-forwarded-host"), request.headers.get("host"), new URL(request.url).host];
  return hosts.some((h) => h?.split(",")[0].trim().toLowerCase() === from);
}

export async function POST(request: Request) {
  // 403, not 400: the check-in lets a visitor in on anything but a 400.
  if (!fromThisSite(request)) return Response.json({ ok: false }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, errors: { name: "Invalid request." } }, { status: 400 });
  }

  const result = validateCheckin(body);
  if (!result.ok) return Response.json({ ok: false, errors: result.errors }, { status: 400 });

  if (isLikelyBot(result.value)) return Response.json({ ok: true });
  // Too many from one address: the visitor is still let in, the row isn't saved.
  if (!allow(clientAddress(request.headers))) return Response.json({ ok: true });

  const row = buildSheetRow(result.value, {
    at: new Date(),
    country: request.headers.get("x-vercel-ip-country"),
    // Where the visitor came from, as the page saw it (document.referrer, normalised).
    referrer: result.value.referrer,
    userAgent: request.headers.get("user-agent"),
  });
  // The visitor is let in whatever happens here; the log is the only place a lost
  // check-in shows up. The cause is the Sheet's reply, never the row.
  const sent = await forwardToSheet(row, process.env.CHECKIN_SHEET_URL);
  if (sent.outcome === "skipped") console.warn("checkin: CHECKIN_SHEET_URL is not set, so this check-in wasn't saved");
  else if (sent.outcome === "failed") console.error(`checkin: the Sheet didn't save this check-in (${sent.cause})`);
  return Response.json({ ok: true });
}
