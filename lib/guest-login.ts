import { checkoutOrderId, checkoutPath } from "@/lib/checkout-return-path";
import { supportReturnTo } from "@/lib/support-display";

const DEFAULT_RETURN_TO = "/convidado";

export function firstSearchParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Destino seguro após o login do convidado. Só aceita caminhos internos e
 * evita voltar para a própria tela de login (o que causaria um laço).
 */
export function safeGuestReturnTo(value: string | string[] | undefined) {
  const next = firstSearchParam(value);
  if (!next?.startsWith("/") || next.length > 2048) return DEFAULT_RETURN_TO;

  const origin = "https://conviteplus.invalid";
  let cleaned: URL;
  try {
    cleaned = new URL(next, origin);
  } catch {
    return DEFAULT_RETURN_TO;
  }
  if (cleaned.origin !== origin || cleaned.pathname.startsWith("//") || (cleaned.pathname.startsWith("/convidado/entrar") || cleaned.pathname.startsWith("/guest/login"))) {
    return DEFAULT_RETURN_TO;
  }
  return cleaned.pathname + cleaned.search + cleaned.hash;
}

export function safeOrganizerReturnTo(value: string | string[] | undefined) {
  const next = safeGuestReturnTo(value);
  if (next === "/organizador/eventos/novo?modalidade=convite") return next;
  const [path, query] = next.split("?", 2);
  if (path === "/organizador/assinatura/ofertas") {
    const params = new URLSearchParams(query);
    const result = new URLSearchParams();
    const tipo = params.get("tipo"), plano = params.get("plano");
    if (tipo === "creditos" || tipo === "mensal") result.set("tipo", tipo);
    if (plano && /^[a-f0-9]{24}$/i.test(plano)) result.set("plano", plano);
    return path + (result.size ? "?" + result.toString() : "");
  }
  if(/^\/portaria\/[a-f0-9]{24}$/i.test(path))return path;
  const match = /^\/organizador\/checkout\/([^/]+)$/.exec(path);
  if (match && checkoutOrderId.test(match[1])) {
    return checkoutPath(match[1], new URLSearchParams(query).get("payment_id"));
  }
  return supportReturnTo("organizer", next);
}

export type GuestLoginDraft = {
  email: string;
  /** Momento (epoch ms) em que o código enviado expira. */
  expiresAt: number;
  /** Momento (epoch ms) a partir do qual um novo reenvio é permitido. */
  resendAt: number;
};

export type LoginRole = "guest" | "organizer";
const draftKey = (role: LoginRole) => "conviteplus:" + role + "-login";

function isGuestLoginDraft(value: unknown): value is GuestLoginDraft {
  if (typeof value !== "object" || value === null) return false;
  const draft = value as Record<string, unknown>;
  return (
    typeof draft.email === "string" &&
    typeof draft.expiresAt === "number" &&
    typeof draft.resendAt === "number"
  );
}

export function readGuestLoginDraft(role: LoginRole = "guest"): GuestLoginDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(draftKey(role));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isGuestLoginDraft(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeGuestLoginDraft(draft: GuestLoginDraft, role: LoginRole = "guest") {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(draftKey(role), JSON.stringify(draft));
  } catch {
    // sessionStorage pode estar indisponível (modo privado/limites); ignoramos.
  }
}

export function clearGuestLoginDraft(role: LoginRole = "guest") {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(draftKey(role));
  } catch {
    // ignorado
  }
}
