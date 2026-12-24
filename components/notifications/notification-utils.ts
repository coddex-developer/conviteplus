import type { NotificationCategory, NotificationRole } from "@/lib/notification-center/types";

export const categoryLabels: Record<NotificationCategory, string> = {
  requests: "Solicitações", activity: "Atividade", billing: "Financeiro", support: "Suporte",
};
export const notificationPaths: Record<NotificationRole, string> = {
  admin: "/admin/notificacoes", organizer: "/organizador/notificacoes", guest: "/convidado/notificacoes",
};
const zone = "America/Sao_Paulo";
const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: zone, day: "2-digit", month: "2-digit", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export function validNoticeDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}
export function noticeDate(value: string) {
  const date = validNoticeDate(value);
  return date ? `${dateFormat.format(date)} às ${timeFormat.format(date)}` : "Data indisponível";
}
export function noticeDay(value: string, now: string) {
  const date = validNoticeDate(value), today = validNoticeDate(now);
  if (!date) return { key: "unknown", label: "Data indisponível" };
  const stamp = dateFormat.format(date);
  const key = stamp.split("/").reverse().join("-");
  if (today && stamp === dateFormat.format(today)) return { key, label: "Hoje · " + stamp };
  if (today && stamp === dateFormat.format(new Date(today.getTime() - 86_400_000))) return { key, label: "Ontem · " + stamp };
  return { key, label: stamp };
}
export function noticeTime(value: string) {
  const date = validNoticeDate(value);
  return date ? timeFormat.format(date) : "";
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
