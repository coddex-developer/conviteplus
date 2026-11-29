import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  MAX_BROADCAST_RECIPIENTS,
  getEventBroadcastOverview,
  sendEventBroadcast,
  unknownBroadcastVariables,
  type BroadcastUnavailableReason,
} from "@/lib/event-broadcast";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = { params: Promise<{ id: string }> };

const BroadcastButtonSchema = z
  .object({
    enabled: z.boolean(),
    label: z.string().trim().max(60),
    url: z.string().trim().max(500),
  })
  .strict()
  .refine(
    (value) => !value.enabled || (value.label.length >= 2 && value.url.length > 0),
    {
      message: "Informe o texto e o endereço do botão do e-mail",
      path: ["url"],
    },
  );

const BroadcastSchema = z
  .object({
    subject: z.string().trim().min(3).max(200),
    message: z.string().trim().min(10).max(8000),
    recipientIds: z
      .array(z.string().trim().min(1))
      .min(1)
      .max(MAX_BROADCAST_RECIPIENTS),
    button: BroadcastButtonSchema.optional(),
  })
  .strict();

function unavailableResponse(reason: BroadcastUnavailableReason) {
  switch (reason) {
    case "event_not_found":
      return NextResponse.json(
        { message: "Evento não encontrado" },
        { status: 404 },
      );
    case "smtp_not_configured":
      return NextResponse.json(
        {
          message:
            "O envio de e-mails ainda não está configurado. Ajuste o servidor SMTP em Configurações > E-mail.",
        },
        { status: 409 },
      );
    case "smtp_disabled":
      return NextResponse.json(
        {
          message:
            "O envio de e-mails está desativado nas configurações gerais. Ative-o em Configurações > E-mail.",
        },
        { status: 409 },
      );
    case "smtp_unavailable":
      return NextResponse.json(
        { message: "Não foi possível carregar as configurações de e-mail" },
        { status: 500 },
      );
    case "too_many_recipients":
      return NextResponse.json(
        {
          message: `Selecione no máximo ${MAX_BROADCAST_RECIPIENTS} convidados por envio.`,
        },
        { status: 400 },
      );
    case "no_recipients":
      return NextResponse.json(
        {
          message:
            "Nenhum dos convidados selecionados pode receber e-mails. Verifique se o e-mail da conta está verificado.",
        },
        { status: 400 },
      );
    case "invalid_button_url":
      return NextResponse.json(
        {
          message:
            "Informe uma URL válida (http ou https) para o botão do e-mail ou use {{link_convite}}.",
        },
        { status: 400 },
      );
  }
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  try {
    const overview = await getEventBroadcastOverview(id);
    if (!overview) {
      return NextResponse.json(
        { message: "Evento não encontrado" },
        { status: 404 },
      );
    }
    return NextResponse.json(overview);
  } catch (error) {
    console.error("Erro ao carregar os destinatários do aviso:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os destinatários" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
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

  const result = BroadcastSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados informados", issues: result.error.issues },
      { status: 400 },
    );
  }

  const unknownVariables = unknownBroadcastVariables(
    result.data.subject,
    result.data.message,
    result.data.button?.label ?? "",
    result.data.button?.url ?? "",
  );
  if (unknownVariables.length > 0) {
    return NextResponse.json(
      {
        message: `Variável desconhecida: ${unknownVariables
          .map((name) => `{{${name}}}`)
          .join(", ")}`,
      },
      { status: 400 },
    );
  }

  try {
    const outcome = await sendEventBroadcast({
      eventId: id,
      recipientIds: result.data.recipientIds,
      subject: result.data.subject,
      message: result.data.message,
      button: result.data.button,
    });

    if (outcome.status === "unavailable") {
      return unavailableResponse(outcome.reason);
    }

    return NextResponse.json(outcome.result);
  } catch (error) {
    console.error("Erro ao enviar o aviso aos convidados:", error);
    return NextResponse.json(
      { message: "Não foi possível enviar o aviso aos convidados" },
      { status: 500 },
    );
  }
}
