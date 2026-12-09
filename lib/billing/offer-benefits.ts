export function offerBenefits(plan: { maxActiveEvents?: number | null; peoplePerEvent?: number | null }, monthly: boolean): string[] {
  const limit = plan.maxActiveEvents;
  const people = plan.peoplePerEvent;
  const result: string[] = [];
  if (monthly && limit === null) result.push("Eventos ativos ilimitados");
  else if (typeof limit === "number" && Number.isFinite(limit) && limit > 0) {
    result.push(monthly
      ? `Até ${limit} ${limit === 1 ? "evento ativo" : "eventos ativos"} ao mesmo tempo`
      : `${limit} ${limit === 1 ? "crédito" : "créditos"} de publicação`);
  }
  if (typeof people === "number" && Number.isFinite(people) && people > 0) result.push(`Até ${people} ${people === 1 ? "pessoa" : "pessoas"} por evento`);
  if (!monthly) result.push("Créditos sem prazo de validade", "Publicação sem prazo financeiro de validade");
  return result;
}
