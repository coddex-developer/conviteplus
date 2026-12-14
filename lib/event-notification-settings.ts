import mongoose from "mongoose";
import * as z from "zod";
import {
  EMAIL_TEMPLATE_KEYS,
  EMAIL_VARIABLES,
  validateEmailTemplate,
} from "@/lib/email-notifications";
import { EMAIL_DOCUMENT_STORAGE_LIMIT } from "@/lib/email-template-document";
import { getEventEmailPreview } from "@/lib/email-preview";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";

const EmailTemplateSchema = z.object({
  subject: z.string().trim().max(300),
  body: z.string().trim().max(EMAIL_DOCUMENT_STORAGE_LIMIT),
});

const IntervalSchema = z.coerce.number().int().min(0).max(365);

export const EventNotificationsPatchSchema = z
  .object({
    emailNotificationsEnabled: z.boolean().optional(),
    emailTemplatesCustom: z.boolean().optional(),
    emailTemplates: z
      .object({
        confirmed: EmailTemplateSchema.optional(),
        maybe: EmailTemplateSchema.optional(),
        declined: EmailTemplateSchema.optional(),
      })
      .strict()
      .optional(),
    emailConfirmedReminderDays: IntervalSchema.optional(),
    emailMaybeReminderDays: IntervalSchema.optional(),
    emailMaybeFinalReminderDays: IntervalSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos uma configuração",
  });

type EventNotificationsInput = {
  emailNotificationsEnabled: boolean;
  emailTemplatesCustom: boolean;
  emailConfirmedReminderDays: number;
  emailMaybeReminderDays: number;
  emailMaybeFinalReminderDays: number;
  emailTemplates?: {
    confirmed?: { subject?: string; body?: string };
    maybe?: { subject?: string; body?: string };
    declined?: { subject?: string; body?: string };
  };
};

function serializeEventNotifications(event: EventNotificationsInput) {
  return {
    emailNotificationsEnabled: event.emailNotificationsEnabled !== false,
    emailTemplatesCustom: event.emailTemplatesCustom === true,
    emailConfirmedReminderDays: event.emailConfirmedReminderDays ?? 1,
    emailMaybeReminderDays: event.emailMaybeReminderDays ?? 3,
    emailMaybeFinalReminderDays: event.emailMaybeFinalReminderDays ?? 1,
    emailTemplates: {
      confirmed: event.emailTemplates?.confirmed ?? { subject: "", body: "" },
      maybe: event.emailTemplates?.maybe ?? { subject: "", body: "" },
      declined: event.emailTemplates?.declined ?? { subject: "", body: "" },
    },
  };
}

/**
 * O filtro define o escopo de acesso: o admin usa apenas o `_id`; o organizador
 * inclui `organizationId` e `archivedAt: null` para nunca tocar eventos alheios.
 */
export type EventNotificationScope = Record<string, unknown> & { _id: string };

export async function loadEventNotificationSettings(scope: EventNotificationScope) {
  await dbConnect();
  const event = await EventDB.findOne(scope)
    .select(
      "eventName emailNotificationsEnabled emailTemplatesCustom emailTemplates emailConfirmedReminderDays emailMaybeReminderDays emailMaybeFinalReminderDays",
    )
    .lean();
  if (!event) return null;
  const preview = await getEventEmailPreview(String(scope._id));
  if (!preview) return null;
  return {
    eventName: event.eventName,
    ...serializeEventNotifications(event),
    variables: EMAIL_VARIABLES,
    preview,
  };
}

export type EventNotificationUpdate =
  | { status: "ok"; settings: ReturnType<typeof serializeEventNotifications> }
  | { status: "not_found" }
  | { status: "invalid"; message: string };

export async function updateEventNotificationSettings(
  scope: EventNotificationScope,
  data: z.infer<typeof EventNotificationsPatchSchema>,
): Promise<EventNotificationUpdate> {
  await dbConnect();
  const event = await EventDB.findOne(scope);
  if (!event) return { status: "not_found" };

  if (data.emailNotificationsEnabled !== undefined) {
    event.emailNotificationsEnabled = data.emailNotificationsEnabled;
  }
  if (data.emailTemplatesCustom !== undefined) {
    event.emailTemplatesCustom = data.emailTemplatesCustom;
  }
  if (data.emailConfirmedReminderDays !== undefined) {
    event.emailConfirmedReminderDays = data.emailConfirmedReminderDays;
  }
  if (data.emailMaybeReminderDays !== undefined) {
    event.emailMaybeReminderDays = data.emailMaybeReminderDays;
  }
  if (data.emailMaybeFinalReminderDays !== undefined) {
    event.emailMaybeFinalReminderDays = data.emailMaybeFinalReminderDays;
  }

  if (data.emailTemplates) {
    const issues: string[] = [];
    for (const key of EMAIL_TEMPLATE_KEYS) {
      const incoming = data.emailTemplates[key];
      if (!incoming) continue;
      const validation = validateEmailTemplate(incoming, key);
      if (!validation.valid) {
        issues.push(`${validation.issues.join(", ")}`);
        continue;
      }
      event.set(`emailTemplates.${key}`, { subject: incoming.subject, body: incoming.body });
    }
    if (issues.length > 0) return { status: "invalid", message: issues.join(" · ") };
  }

  await event.save();
  return { status: "ok", settings: serializeEventNotifications(event) };
}

export function isEventObjectId(id: string) {
  return mongoose.Types.ObjectId.isValid(id);
}
