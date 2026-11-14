// Direct messages to Sarthak's inbox, through Formspree. One module for both ways in:
// the form at the end of the page (components/ending/DmForm) and the terminal's `dm`
// command. The rules are the terminal's, lifted unchanged: a honeypot Formspree reads
// (`_gotcha`), the same limits and the same email check.

export const DM_ENDPOINT = "https://formspree.io/f/maeyabko";

export const DM_LIMITS = {
    name: 80,
    email: 254,
    messageMin: 2,
    messageMax: 2000,
} as const;

/** How long a send may hang before the visitor is told it didn't go through. */
export const DM_TIMEOUT_MS = 15_000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type DmInput = {
    name: string;
    email: string;
    message: string;
    /** The honeypot: empty for people. Formspree drops a submission that fills it. */
    honeypot?: string;
};

export type DmField = "name" | "email" | "message";

/** Where a message was written, so the inbox can tell the two apart. */
export type DmSource = "site" | "terminal";

export type DmValidation =
    | { ok: true; value: { name: string; email: string; message: string } }
    | { ok: false; field: DmField; error: string };

/** Checks a message before it's sent; the first problem wins, in the order the fields are filled. */
export function validateDm(input: DmInput): DmValidation {
    const name = (input.name ?? "").trim();
    const email = (input.email ?? "").trim();
    const message = (input.message ?? "").trim();

    if (!name) return { ok: false, field: "name", error: "Please add your name." };
    if (name.length > DM_LIMITS.name)
        return { ok: false, field: "name", error: `Keep your name under ${DM_LIMITS.name} characters.` };
    if (!email) return { ok: false, field: "email", error: "Please add your email, so I can write back." };
    if (email.length > DM_LIMITS.email || !EMAIL_RE.test(email))
        return { ok: false, field: "email", error: "That email doesn't look right." };
    if (message.length < DM_LIMITS.messageMin)
        return { ok: false, field: "message", error: "Write a few words first." };
    if (message.length > DM_LIMITS.messageMax)
        return { ok: false, field: "message", error: `Keep it under ${DM_LIMITS.messageMax} characters.` };
    return { ok: true, value: { name, email, message } };
}

/** The JSON Formspree receives. */
export function buildDmPayload(value: { name: string; email: string; message: string }, honeypot: string, source: DmSource) {
    return {
        name: value.name,
        email: value.email,
        message: value.message,
        _subject: `${source === "terminal" ? "Terminal DM" : "Site message"} from ${value.name}`,
        _gotcha: honeypot,
    };
}

export type DmResult =
    | { ok: true }
    | { ok: false; field?: DmField; reason: "invalid" | "rate" | "rejected" | "network"; error: string };

const RATE_ERROR = "Too many messages from here just now. Give it a few minutes.";
const REJECTED_ERROR = "That didn't go through. Try again in a moment.";
const NETWORK_ERROR = "Couldn't reach the mail service. Check your connection and try again.";

type SendOptions = {
    source: DmSource;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
};

/**
 * Validates and sends a message. Never throws: every outcome comes back as a result
 * the form (or the terminal) can say in plain words.
 */
export async function sendDm(input: DmInput, { source, fetchImpl = fetch, timeoutMs = DM_TIMEOUT_MS }: SendOptions): Promise<DmResult> {
    const checked = validateDm(input);
    if (!checked.ok) return { ok: false, reason: "invalid", field: checked.field, error: checked.error };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetchImpl(DM_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(buildDmPayload(checked.value, input.honeypot ?? "", source)),
            signal: controller.signal,
        });
        if (res.ok) return { ok: true };
        if (res.status === 429) return { ok: false, reason: "rate", error: RATE_ERROR };
        return { ok: false, reason: "rejected", error: await formspreeError(res) };
    } catch {
        return { ok: false, reason: "network", error: NETWORK_ERROR };
    } finally {
        clearTimeout(timer);
    }
}

type FormspreeError = { field?: unknown; message?: unknown };

/** Formspree explains a refusal as `{ errors: [{ field, message }] }` (or `{ error }`); say that if it did. */
async function formspreeError(res: Response): Promise<string> {
    try {
        const data = (await res.json()) as { errors?: FormspreeError[]; error?: unknown } | null;
        const said = [
            ...(Array.isArray(data?.errors) ? data.errors.map(withField) : []),
            data?.error,
        ]
            .filter((m): m is string => typeof m === "string" && m.trim() !== "")
            .map(sentence)
            .join(" ");
        if (said) return said;
    } catch {
        /* not JSON: fall through */
    }
    return REJECTED_ERROR;
}

/** { field: "email", message: "should be an email" } → "email should be an email". */
function withField(e: FormspreeError | null | undefined): unknown {
    if (typeof e?.message !== "string") return undefined;
    const field = typeof e.field === "string" && !e.field.startsWith("_") ? e.field : "";
    return field && !e.message.toLowerCase().startsWith(field.toLowerCase()) ? `${field} ${e.message}` : e.message;
}

/** "email should be an email" → "Email should be an email." */
function sentence(s: string): string {
    const t = s.trim();
    const capped = t.charAt(0).toUpperCase() + t.slice(1);
    return /[.?!]$/.test(capped) ? capped : `${capped}.`;
}
