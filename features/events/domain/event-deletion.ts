export type EventDeletionEligibility = { ticketingMode?: boolean; published?: boolean; canDeleteTicketDraft?: boolean };

/** Ticket drafts require affirmative eligibility from the server. */
export function canSelectEventForDeletion(event: EventDeletionEligibility) {
  return event.ticketingMode !== true || (event.published === false && event.canDeleteTicketDraft === true);
}
