export type RsvpStatusValue = "confirmed" | "maybe" | "declined";

export type RsvpDraft = {
  name: string;
  email: string;
  status: RsvpStatusValue;
  companionCount: number;
  childCompanionCount?: number;
  answers?: Record<string, string>;
  /** Momento (epoch ms) em que o código enviado expira. */
  expiresAt: number;
  /** Momento (epoch ms) a partir do qual um novo reenvio é permitido. */
  resendAt: number;
  /** Quantos reenvios ainda restam na janela atual. */
  remainingResends: number;
};

const STATUS_VALUES: RsvpStatusValue[] = ["confirmed", "maybe", "declined"];

export function rsvpDraftKey(eventId: string) {
  return `conviteplus:rsvp-draft:${eventId}`;
}

function isRsvpDraft(value: unknown): value is RsvpDraft {
  if (typeof value !== "object" || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.name === "string" &&
    typeof draft.email === "string" &&
    STATUS_VALUES.includes(draft.status as RsvpStatusValue) &&
    typeof draft.companionCount === "number" &&
    (draft.childCompanionCount === undefined || (typeof draft.childCompanionCount === "number" && Number.isSafeInteger(draft.childCompanionCount) && draft.childCompanionCount >= 0 && draft.childCompanionCount <= (draft.companionCount as number))) &&
    typeof draft.expiresAt === "number" &&
    typeof draft.resendAt === "number" &&
    typeof draft.remainingResends === "number"
  );
}

export function readRsvpDraft(eventId: string): RsvpDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(rsvpDraftKey(eventId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isRsvpDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeRsvpDraft(eventId: string, draft: RsvpDraft) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(rsvpDraftKey(eventId), JSON.stringify({ ...draft, answers: draft.answers ?? {} }));
  } catch {
    // sessionStorage pode estar indisponível (modo privado/limites); ignoramos.
  }
}

export function clearRsvpDraft(eventId: string) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(rsvpDraftKey(eventId));
  } catch {
    // ignorado
  }
}
