export type DirectoryParams = { busca?: string; status?: string; verificacao?: string; pagina?: string };

export function directoryFilters(params: DirectoryParams, organizer: boolean) {
  const query = typeof params.busca === "string" ? params.busca.trim().slice(0, 100) : "";
  const status = ["ativo", "suspenso"].includes(params.status ?? "") ? params.status! : "";
  const verification = ["verificado", "pendente"].includes(params.verificacao ?? "") ? params.verificacao! : "";
  const requested = Number(params.pagina);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 10000) : 1;
  const filter: Record<string, unknown> = organizer ? { role: "organizer" } : {};
  if (query) {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = (organizer ? ["name", "login", "phone"] : ["name", "email", "phone"]).map(field => ({ [field]: { $regex: escaped, $options: "i" } }));
  }
  if (status) filter.active = status === "ativo" ? { $ne: false } : false;
  if (verification) {
    if (organizer) filter.emailVerifiedAt = verification === "verificado" ? { $ne: null } : null;
    else filter.emailVerified = verification === "verificado" ? true : { $ne: true };
  }
  return { query, status, verification, page, filter };
}
