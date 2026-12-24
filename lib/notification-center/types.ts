export const notificationRoles = ["admin", "organizer", "guest"] as const;
export type NotificationRole = (typeof notificationRoles)[number];
export const notificationCategories = ["requests", "activity", "billing", "support"] as const;
export type NotificationCategory = (typeof notificationCategories)[number];
export type NotificationTone = "request" | "activity" | "success" | "warning" | "billing" | "support";
export type NotificationFilter = "all" | "unread" | "important" | "archived";

export type NotificationItem = {
  /** Source + document id + occurrence version. A new response never inherits old state. */
  id: string;
  category: NotificationCategory;
  tone: NotificationTone;
  symbol?: "declined" | "confirmed" | "gift" | "maybe";
  title: string;
  description: string;
  createdAt: string;
  readAt: string | null;
  archivedAt: string | null;
  important: boolean;
  /** Pending guest requests are informational, not unread incoming responses. */
  canMarkUnread: boolean;
  eventId?: string;
  eventName?: string;
  href?: string;
  actionLabel: string;
  details: { label: string; value: string }[];
  decision?: { endpoint: string; requestId: string; eventId: string };
  groupKey?: string;
};

export type NotificationFeedQuery = {
  category: NotificationCategory | "all";
  filter: NotificationFilter;
  q: string;
  page: number;
  pageSize: number;
  /** Internal delivery polling only; public query parsing does not accept this field. */
  since?: Date;
};

export type NotificationFeed = {
  items: NotificationItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  /** Counts span all categories and ignore the current search; total is unarchived. */
  counts: { unread: number; total: number; important: number; archived: number };
  serverTime: string;
};

export type NotificationMutationAction = "read" | "unread" | "archive" | "restore";
