export type GuestStatus = "pending" | "confirmed" | "maybe" | "declined";
export type CompanionPolicy = "family" | "anyone" | "custom" | "none";

export type EventStats = {
  total: number;
  pending: number;
  confirmed: number;
  maybe: number;
  declined: number;
  confirmedPeople: number;
  confirmedCompanions?: number;
  legacyConfirmed?: number;
};

export type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type DashboardSummary = {
  events: number;
  pending: number;
  confirmedPeople: number;
};

export type DashboardEventsResponse = {
  events: ManagedEvent[];
  pagination: Pagination;
  summary: DashboardSummary;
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
  locationUrl?: string;
  companionPolicy?: CompanionPolicy;
  companionNotice?: string;
  allowCompanions: boolean;
  maxCompanionsPerGuest?: number | null;
  allowRsvpChanges: boolean;
  allowOpenList: boolean;
  published: boolean;
  billingGrant?: { kind: "package" | "monthly"; validUntil?: string | null; status?: string } | null;
  rsvpDeadline?: string | null;
};

export type ManagedEvent = EventCore & {
  stats: EventStats;
};

export type ManagedGuest = {
  _id: string;
  name: string;
  phone: string;
  email?: string | null;
  googlePicture?: string | null;
  googleName?: string | null;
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
  pagination: Pagination;
};

export type BroadcastRecipient = {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: GuestStatus;
};

export type BroadcastExcluded = {
  withoutEmail: number;
  unverified: number;
  optedOut: number;
};

export type BroadcastButton = {
  enabled: boolean;
  label: string;
  url: string;
};

export type BroadcastPreview = {
  guestName: string;
  guestEmail: string | null;
  variables: Record<string, string>;
};

export type BroadcastOverview = {
  eventName: string;
  smtp: { configured: boolean; enabled: boolean };
  recipients: BroadcastRecipient[];
  excluded: BroadcastExcluded;
  maxRecipients: number;
  preview: BroadcastPreview;
};

export type BroadcastResult = {
  sent: number;
  failed: number;
  failures: { email: string; message: string }[];
};

export type EventDraft = Omit<EventCore, "_id" | "allowRsvpChanges" | "allowOpenList"> & {
  maxCompanionsPerGuest: number | null;
  companionPolicy: CompanionPolicy;
  companionNotice: string;
};
