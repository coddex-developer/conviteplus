import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { cookies } from "next/headers";
import { suspendedIdentity, suspendedPath } from "@/lib/suspended-session";
import { getBillingEntitlements } from "@/lib/billing";
import { getOrganizerPageScope } from "@/lib/organizer-auth";
import { getOrganizerEvent } from "@/lib/organizer-events";

export const getOrganizerBillingSummary = cache((organizationId: string) =>
  getBillingEntitlements(new mongoose.Types.ObjectId(organizationId)));

export async function requireOrganizerPage() {
  const scope = await getOrganizerPageScope();
  if (!scope) {
    if (await suspendedIdentity(await cookies(), "organizer")) redirect(suspendedPath("organizer"));
    redirect("/entrar");
  }
  return scope;
}

export async function getOrganizerPageEvent(id: string) {
  const scope = await requireOrganizerPage();
  if (!mongoose.isObjectIdOrHexString(id)) notFound();
  const event = await getOrganizerEvent(scope, id);
  if (!event) notFound();
  return event;
}
