import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  EMAIL_TEMPLATE_KEYS,
  EMAIL_VARIABLES,
  validateEmailTemplate,
} from "@/lib/email-notifications";
import { getEventEmailPreview } from "@/lib/email-preview";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = { params: Promise<{ id: string }> };

const EmailTemplateSchema = z.object({
  subject: z.string().trim().max(300),
  body: z.string().trim().max(10000),
});

const IntervalSchema = z.coerce.number().int().min(0).max(365);

const PatchSchema = z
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

function serializeEventNotifications(event: {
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
}) {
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

export async function GET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(id)
      .select(
        "eventName emailNotificationsEnabled emailTemplatesCustom emailTemplates emailConfirmedReminderDays emailMaybeReminderDays emailMaybeFinalReminderDays",
      )
      .lean();
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    const preview = await getEventEmailPreview(id);
    if (!preview) {
      return NextResponse.json(
        { message: "Evento não encontrado" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      eventName: event.eventName,
      ...serializeEventNotifications(event),
      variables: EMAIL_VARIABLES,
      preview,
    });
  } catch (error) {
    console.error("Erro ao carregar notificações do evento:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar as notificações do evento" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = PatchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados informados", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(id);
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    if (result.data.emailNotificationsEnabled !== undefined) {
      event.emailNotificationsEnabled =
        result.data.emailNotificationsEnabled;
    }
    if (result.data.emailTemplatesCustom !== undefined) {
      event.emailTemplatesCustom = result.data.emailTemplatesCustom;
    }
    if (result.data.emailConfirmedReminderDays !== undefined) {
      event.emailConfirmedReminderDays =
        result.data.emailConfirmedReminderDays;
    }
    if (result.data.emailMaybeReminderDays !== undefined) {
      event.emailMaybeReminderDays = result.data.emailMaybeReminderDays;
    }
    if (result.data.emailMaybeFinalReminderDays !== undefined) {
      event.emailMaybeFinalReminderDays =
        result.data.emailMaybeFinalReminderDays;
    }

    if (result.data.emailTemplates) {
      const issues: string[] = [];
      for (const key of EMAIL_TEMPLATE_KEYS) {
        const incoming = result.data.emailTemplates[key];
        if (!incoming) continue;
        const validation = validateEmailTemplate(incoming, key);
        if (!validation.valid) {
          issues.push(`${validation.issues.join(", ")}`);
          continue;
        }
        event.set(`emailTemplates.${key}`, {
          subject: incoming.subject,
          body: incoming.body,
        });
      }
      if (issues.length > 0) {
        return NextResponse.json({ message: issues.join(" · ") }, { status: 400 });
      }
    }

    await event.save();
    return NextResponse.json({
      message: "Notificações do evento atualizadas",
      ...serializeEventNotifications(event),
    });
  } catch (error) {
    console.error("Erro ao atualizar notificações do evento:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar as notificações do evento" },
      { status: 500 },
    );
  }
}
