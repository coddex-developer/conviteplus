import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import NotificationPreferenceDB from "@/models/NotificationPreferenceDB";
import type { NotificationPrincipal } from "./auth";
import { defaultNotificationPreferences, type NotificationPreferences } from "./preferences-types";

function validTimeZone(value: string) {
  try { new Intl.DateTimeFormat("en", { timeZone: value }).format(); return true; }
  catch { return false; }
}

const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const notificationPreferencesSchema = z.object({
  channels: z.object({ push: z.boolean(), email: z.boolean() }).strict(),
  categories: z.object({ requests: z.boolean(), activity: z.boolean(), billing: z.boolean(), support: z.boolean() }).strict(),
  quietHours: z.object({
    enabled: z.boolean(), start: timeSchema, end: timeSchema,
    timeZone: z.string().min(1).max(80).refine(validTimeZone),
  }).strict().refine((value) => !value.enabled || value.start !== value.end),
  groupByEvent: z.boolean(),
}).strict();

/** Rebuild the client object rather than exposing Mongo metadata or delivery state. */
export function preferencesForClient(record: unknown): NotificationPreferences {
  const defaults = defaultNotificationPreferences();
  if (!record || typeof record !== "object") return defaults;
  const source = record as Partial<NotificationPreferences>;
  const parsed = notificationPreferencesSchema.safeParse({
    channels: { ...defaults.channels, ...source.channels },
    categories: { ...defaults.categories, ...source.categories },
    quietHours: { ...defaults.quietHours, ...source.quietHours },
    groupByEvent: source.groupByEvent ?? defaults.groupByEvent,
  });
  return parsed.success ? parsed.data : defaults;
}

export async function getNotificationPreferences(principal: NotificationPrincipal) {
  await dbConnect();
  return preferencesForClient(await NotificationPreferenceDB.findOne({ recipientKey: principal.recipientKey }).lean());
}

export function principalFields(principal: NotificationPrincipal) {
  return { recipientKey: principal.recipientKey, role: principal.role, subjectId: principal.subjectId, organizationId: principal.organizationId ?? null };
}

export async function saveNotificationPreferences(principal: NotificationPrincipal, preferences: NotificationPreferences) {
  await dbConnect();
  await NotificationPreferenceDB.init();
  const current = await NotificationPreferenceDB.findOne({ recipientKey: principal.recipientKey }).lean();
  const before = preferencesForClient(current);
  const now = new Date();
  const activation: Record<string, Date> = {};
  if (preferences.channels.push && !before.channels.push) activation.pushEnabledAt = now;
  if (preferences.channels.email && !before.channels.email) {
    activation.emailEnabledAt = now;
    activation.emailCursorAt = now;
    activation.emailNextAttemptAt = now;
  }
  const filter = { recipientKey: principal.recipientKey };
  const update = { $set: { ...principalFields(principal), ...preferences, ...activation } };
  let saved;
  try {
    saved = await NotificationPreferenceDB.findOneAndUpdate(filter, update, { upsert: true, new: true, runValidators: true }).lean();
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    saved = await NotificationPreferenceDB.findOneAndUpdate(filter, update, { new: true, runValidators: true }).lean();
  }
  return preferencesForClient(saved);
}

export async function enablePushChannel(principal: NotificationPrincipal) {
  await dbConnect();
  await NotificationPreferenceDB.init();
  try {
    await NotificationPreferenceDB.updateOne({ recipientKey: principal.recipientKey }, {
      $setOnInsert: principalFields(principal),
    }, { upsert: true, runValidators: true });
  } catch (error) {
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
  }
  await NotificationPreferenceDB.updateOne({ recipientKey: principal.recipientKey, "channels.push": { $ne: true } }, {
    $set: { "channels.push": true, pushEnabledAt: new Date() },
  });
}

/** Quiet periods are evaluated in the saved IANA zone, including DST and midnight. */
export function isWithinQuietHours(preferences: NotificationPreferences, now = new Date()) {
  if (!preferences.quietHours.enabled) return false;
  const { start, end, timeZone } = preferences.quietHours;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const minutes = Number(parts.find((part) => part.type === "hour")?.value) * 60 + Number(parts.find((part) => part.type === "minute")?.value);
  const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const begin = toMinutes(start), finish = toMinutes(end);
  return begin < finish ? minutes >= begin && minutes < finish : minutes >= begin || minutes < finish;
}
