/** Only a directory's own filters may be restored; never accept a redirect URL. */
export function adminListReturn(value: unknown, base: string) {
  if (typeof value !== "string" || value.length > 1000) return base;
  try {
    const url = new URL(value, "https://admin.invalid");
    if (url.origin !== "https://admin.invalid" || url.pathname !== base || !value.startsWith(base)) return base;
    const params = new URLSearchParams();
    for (const key of ["busca", "status", "verificacao", "pagina"]) {
      const item = url.searchParams.get(key);
      if (item) params.set(key, item.slice(0, 100));
    }
    return base + (params.size ? `?${params}` : "");
  } catch { return base; }
}

export function adminDetailHref(base: string, id: string, returnTo: string) {
  return `${base}/${encodeURIComponent(id)}?retorno=${encodeURIComponent(adminListReturn(returnTo, base))}`;
}

export const queueAreas = ["financeiro", "comunicacao", "atendimento"] as const;
export type QueueArea = typeof queueAreas[number];
export type AdminQueue = {
  id: string; area: QueueArea; title: string; detail: string; action: string; href: string;
  count: number | null; limited: boolean; environment?: "production" | "test";
};

export function queueCountLabel(queue: Pick<AdminQueue, "count" | "limited">) {
  return queue.count === null ? "Consulta indisponível" : `${queue.count.toLocaleString("pt-BR")}${queue.limited ? "+" : ""}`;
}

export function selectAdminQueues(rows: AdminQueue[], area?: string, state?: string) {
  return rows.filter(row => (!queueAreas.includes(area as QueueArea) || row.area === area) && (state === "todas" || row.count === null || row.count > 0));
}
