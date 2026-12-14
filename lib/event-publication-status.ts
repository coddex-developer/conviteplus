import type { Types } from "mongoose";
import { isEventPublicationActive } from "@/lib/billing";

export type EffectivePublicationStatus = "draft" | "published" | "paused" | "expired" | "archived";

type StatusSource = {
  organizationId?: Types.ObjectId | null;
  billingGrant?: Parameters<typeof isEventPublicationActive>[0]["billingGrant"];
  published?: boolean | null;
  archivedAt?: Date | null;
};

/** Estado efetivo no servidor: considera arquivamento, publicação e a cobertura específica do evento. */
export async function getEffectivePublicationStatus(event: StatusSource): Promise<EffectivePublicationStatus> {
  if (event.archivedAt) return "archived";
  const active = await isEventPublicationActive(event);
  if (event.published !== false) return active ? "published" : "expired";
  if (!event.billingGrant) return "draft";
  if (event.billingGrant.kind === "package" && event.billingGrant.status === "suspended") return "paused";
  return active ? "paused" : "expired";
}
