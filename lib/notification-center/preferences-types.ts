import type { NotificationCategory } from "./types";

/** Shared with the browser. This file deliberately contains no server imports. */
export type NotificationPreferences = {
  channels: { push: boolean; email: boolean };
  categories: Record<NotificationCategory, boolean>;
  quietHours: { enabled: boolean; start: string; end: string; timeZone: string };
  groupByEvent: boolean;
};

export type NotificationPushStatus = {
  available: boolean;
  /** Null until the explicit prepare action initializes the server's key pair. */
  publicKey: string | null;
  deviceCount: number;
};

export type NotificationPreferencesResponse = {
  preferences: NotificationPreferences;
  delivery: { push: NotificationPushStatus; email: { available: boolean } };
};

export function defaultNotificationPreferences(): NotificationPreferences {
  return {
    channels: { push: false, email: false },
    categories: { requests: true, activity: true, billing: true, support: true },
    quietHours: { enabled: false, start: "22:00", end: "08:00", timeZone: "America/Sao_Paulo" },
    groupByEvent: true,
  };
}
