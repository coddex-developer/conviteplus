import type { NotificationCategory, NotificationRole } from "@/lib/notification-center/types";

export const categoryLabels: Record<NotificationCategory, string> = {
  requests: "Solicitações", activity: "Atividade", billing: "Financeiro", support: "Suporte",
};
export const notificationPaths: Record<NotificationRole, string> = {
  admin: "/admin/notificacoes", organizer: "/organizador/notificacoes", guest: "/convidado/notificacoes",
};
const zone = "America/Sao_Paulo";
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
const longFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: zone, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export function validNoticeDate(value: string) { const date = new Date(value); return Number.isFinite(date.getTime()) ? date : null; }
export function noticeDate(value: string) { const date = validNoticeDate(value); return date ? longFormat.format(date) : "Data indisponível"; }
export function noticeDay(value: string, now: string) {
  const date = validNoticeDate(value), today = validNoticeDate(now);
  if (!date) return { key: "unknown", label: "Anteriores" };
  const key = dayFormat.format(date);
  if (today && key === dayFormat.format(today)) return { key, label: "Hoje" };
  if (today && key === dayFormat.format(new Date(today.getTime() - 86_400_000))) return { key, label: "Ontem" };
  return { key, label: new Intl.DateTimeFormat("pt-BR", { timeZone: zone, day: "numeric", month: "long", ...(today?.getFullYear() !== date.getFullYear() ? { year: "numeric" } as const : {}) }).format(date) };
}
export function noticeTime(value: string, now: string) {
  const date = validNoticeDate(value), today = validNoticeDate(now);
  if (!date) return "";
  if (today && dayFormat.format(date) === dayFormat.format(today)) return new Intl.DateTimeFormat("pt-BR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(date);
  return new Intl.DateTimeFormat("pt-BR", { timeZone: zone, day: "2-digit", month: "short" }).format(date);
}

export function broadcastNotifications(role: NotificationRole) {
  window.dispatchEvent(new CustomEvent("conviteplus:notifications-changed", { detail: { role } }));
}

export async function notificationRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(response.status === 401 ? "Sua sessão expirou. Entre novamente para continuar." : typeof body.message === "string" ? body.message : "Não foi possível concluir a ação. Tente novamente.");
  return body as T;
}
