export const supportRoles = ["admin", "guest", "organizer"] as const;
export type SupportRole = (typeof supportRoles)[number];
export const supportLabels = { open: "Aberto", answered: "Respondido", resolved: "Resolvido" } as const;
export const supportIdleMs = 120_000;
export const supportId = /^[a-f0-9]{24}$/i;

export function supportPath(role: SupportRole, ticketId?: string) {
  const path = role === "admin" ? "/admin/suporte" : role === "guest" ? "/convidado/ajuda" : "/organizador/ajuda";
  return ticketId ? `${path}?chamado=${encodeURIComponent(ticketId)}` : path;
}

export function supportReturnTo(role: "admin" | "organizer", next: string | undefined | null) {
  const prefix = `${supportPath(role)}?chamado=`;
  const id = next?.startsWith(prefix) ? next.slice(prefix.length) : "";
  return supportId.test(id) ? supportPath(role, id) : role === "admin" ? "/admin" : "/organizador";
}

export function supportEmailPath(role: SupportRole, ticketId: string) {
  if (role === "guest") {
    return `/convidado/entrar?next=${encodeURIComponent(supportPath(role, ticketId))}`;
  }
  const login = role === "admin" ? "/admin/entrar" : "/entrar";
  return `${login}?next=${encodeURIComponent(supportPath(role, ticketId))}`;
}

export type SupportNotice = {
  id: string;
  title: string;
  subject: string;
  at: string;
};
