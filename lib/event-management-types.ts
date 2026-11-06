export type GuestStatus = "pending" | "confirmed" | "maybe" | "declined";

export type EventStats = {
  total: number;
  pending: number;
  confirmed: number;
  maybe: number;
  declined: number;
  confirmedPeople: number;
  legacyConfirmed?: number;
};

export type EventCore = {
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  allowCompanions: boolean;
  allowRsvpChanges: boolean;
  allowOpenList: boolean;
  rsvpDeadline?: string | null;
};

export type ManagedEvent = EventCore & {
  stats: EventStats;
};

export type ManagedGuest = {
  _id: string;
  name: string;
  phone: string;
  status: GuestStatus;
  companionCount: number;
  createdAt?: string;
  updatedAt?: string;
  legacy?: boolean;
};

export type EventDetails = {
  event: EventCore;
  guests: ManagedGuest[];
  stats: EventStats;
};

export type EventDraft = Omit<EventCore, "_id" | "allowRsvpChanges" | "allowOpenList">;
