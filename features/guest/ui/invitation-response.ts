export type InvitationResponseInput = {
  name: string; status: "confirmed" | "maybe" | "declined"; companionCount: number;
  childCompanionCount: number; invitationToken: string; answers: Record<string, string>;
};

/** Saving is confirmed only by the authenticated RSVP endpoint. Drafts remain on failure. */
export async function saveInvitationResponse(eventId: string, input: InvitationResponseInput) {
  const response = await fetch(`/api/rsvp/${encodeURIComponent(eventId)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(20000),
  });
  const data = await response.json() as { message?: string; status?: InvitationResponseInput["status"]; companionCount?: number; childCompanionCount?: number };
  if (!response.ok) throw new Error(data.message ?? "Não foi possível enviar sua resposta.");
  return { status: data.status ?? input.status, companionCount: data.companionCount ?? input.companionCount, childCompanionCount: data.childCompanionCount ?? input.childCompanionCount, message: data.message };
}
