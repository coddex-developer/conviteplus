import type { CompanionPolicy } from "@/lib/event-management-types";

export function getCompanionNotice(
  policy?: CompanionPolicy,
  customNotice?: string,
) {
  if (policy === "family") {
    return "Você pode levar seu cônjuge e filhos, respeitando o limite de acompanhantes.";
  }
  if (policy === "custom") {
    return customNotice?.trim() || null;
  }
  if (policy === "none") {
    return null;
  }
  if (policy === "anyone") {
    return "Você pode levar quem quiser, respeitando o limite de acompanhantes.";
  }
  return null;
}
