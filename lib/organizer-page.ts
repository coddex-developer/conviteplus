import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { getOrganizerPageScope } from "@/lib/organizer-auth";
import { getOrganizerEvent } from "@/lib/organizer-events";

export async function requireOrganizerPage() {
  const scope = await getOrganizerPageScope();
  if (!scope) redirect("/entrar");
  return scope;
}

export async function getOrganizerPageEvent(id: string) {
  const scope = await requireOrganizerPage();
  if (!mongoose.isObjectIdOrHexString(id)) notFound();
  const event = await getOrganizerEvent(scope, id);
  if (!event) notFound();
  return event;
}
