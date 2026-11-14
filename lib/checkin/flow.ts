import { validateField, type CheckinInput, type CheckinField } from "./schema";

export type Step = "name" | "email" | "linkedin" | "role" | "reason" | "source" | "submitting" | "done";
export type CheckinState = { step: Step; answers: Partial<CheckinInput>; error: string | null };
export type CheckinAction =
  | { type: "answer"; value: string }
  | { type: "skip" }
  | { type: "back" }
  | { type: "submitted" }
  /** A submit turned down; back to `field`'s question if the server named one, else the last. */
  | { type: "failed"; message: string; field?: CheckinField };

export const initialCheckin: CheckinState = { step: "name", answers: {}, error: null };

const ORDER: CheckinField[] = ["name", "email", "linkedin", "role", "reason", "source"];

export function checkinReducer(s: CheckinState, a: CheckinAction): CheckinState {
  switch (a.type) {
    case "answer": {
      if (!ORDER.includes(s.step as CheckinField)) return s;
      const field = s.step as CheckinField;
      const r = validateField(field, a.value);
      if ("error" in r) return { ...s, error: r.error };
      const next = ORDER[ORDER.indexOf(field) + 1];
      return {
        step: next ?? "submitting",
        answers: { ...s.answers, [field]: r.value },
        error: null,
      };
    }
    case "skip": {
      if (s.step !== "linkedin") return s;
      return { step: "role", answers: { ...s.answers, linkedin: null }, error: null };
    }
    case "back": {
      const i = ORDER.indexOf(s.step as CheckinField);
      if (i <= 0) return s;
      return { ...s, step: ORDER[i - 1], error: null };
    }
    case "submitted":
      return { ...s, step: "done", error: null };
    case "failed":
      return { ...s, step: a.field ?? "source", error: a.message };
  }
}
