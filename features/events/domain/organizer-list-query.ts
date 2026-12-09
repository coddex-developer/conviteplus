export const eventStages = ["todos", "proximos", "rascunhos", "anteriores"] as const;
export type EventStage = typeof eventStages[number];
export type OrganizerListQuery = { q: string; etapa: EventStage; modalidade: "todos" | "convite" | "ingressos"; archived: boolean; before?: string };

export function organizerListQuery(raw: Record<string, unknown>): OrganizerListQuery {
  const etapa = typeof raw.etapa === "string" && eventStages.includes(raw.etapa as EventStage) ? raw.etapa as EventStage : "todos";
  return {
    q: typeof raw.q === "string" ? raw.q.trim().slice(0, 100) : "",
    etapa,
    modalidade: raw.modalidade === "convite" || raw.modalidade === "ingressos" ? raw.modalidade : "todos",
    archived: raw.arquivados === "1",
    ...(typeof raw.antes === "string" && /^[a-f0-9]{24}$/i.test(raw.antes) ? { before: raw.antes } : {}),
  };
}

export function organizerListHref(query: OrganizerListQuery, change: Partial<OrganizerListQuery> = {}) {
  const value = { ...query, ...change }, params = new URLSearchParams();
  if (value.q) params.set("q", value.q);
  if (value.etapa !== "todos") params.set("etapa", value.etapa);
  if (value.modalidade !== "todos") params.set("modalidade", value.modalidade);
  if (value.archived) params.set("arquivados", "1");
  if (value.before) params.set("antes", value.before);
  return "/organizador/eventos" + (params.size ? "?" + params.toString() : "");
}

/** A return link is data, never an arbitrary redirect or external URL. */
export function organizerReturnHref(value: unknown) {
  if (typeof value !== "string" || value.length > 1000) return "/organizador/eventos";
  try {
    const parsed = new URL(value, "https://organizer.invalid");
    if (parsed.origin !== "https://organizer.invalid" || parsed.pathname !== "/organizador/eventos") return "/organizador/eventos";
    return organizerListHref(organizerListQuery(Object.fromEntries(parsed.searchParams)));
  } catch { return "/organizador/eventos"; }
}

export function literalSearch(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
