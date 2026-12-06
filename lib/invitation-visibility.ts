/** Guest-facing RSVP visibility, independent of publication/billing validity. */
export function confirmationDeadlinePassed(deadline: Date | string | null | undefined, now = Date.now()) {
  if (!deadline) return false;
  const timestamp = new Date(deadline).getTime();
  return !Number.isFinite(timestamp) || timestamp <= now;
}

export function closedInvitationSummary(event: { _id: unknown; eventName: string }) {
  return { _id: String(event._id), eventName: event.eventName, deadlinePassed: true as const };
}
