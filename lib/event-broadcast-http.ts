import { NextResponse } from "next/server";
import * as z from "zod";
import {
  MAX_BROADCAST_RECIPIENTS,
  type BroadcastUnavailableReason,
} from "@/lib/event-broadcast";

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

export const BroadcastSchema = z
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

/** Respostas HTTP compartilhadas entre as rotas de aviso do admin e do organizador. */
export function broadcastUnavailableResponse(reason: BroadcastUnavailableReason, admin = false) {
  switch (reason) {
    case "event_not_found":
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    case "smtp_not_configured":
      return NextResponse.json(
        {
          message: admin
            ? "O envio de e-mails ainda não está configurado. Ajuste o servidor SMTP em Configurações > E-mail."
            : "O envio de e-mails ainda não está configurado.",
        },
        { status: 409 },
      );
    case "smtp_disabled":
      return NextResponse.json(
        {
          message: admin
            ? "O envio de e-mails está desativado nas configurações gerais. Ative-o em Configurações > E-mail."
            : "O envio de e-mails está desativado no momento.",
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
        { message: `Selecione no máximo ${MAX_BROADCAST_RECIPIENTS} convidados por envio.` },
        { status: 400 },
      );
    case "event_inactive":
      return NextResponse.json(
        { message: "O convite não está publicado. Publique-o para enviar avisos." },
        { status: 409 },
      );
    case "no_recipients":
      return NextResponse.json(
        { message: "Nenhum dos convidados selecionados pode receber e-mails. Verifique se o e-mail da conta está verificado." },
        { status: 400 },
      );
    case "invalid_button_url":
      return NextResponse.json(
        { message: "Informe uma URL válida (http ou https) para o botão do e-mail ou use {{link_convite}}." },
        { status: 400 },
      );
  }
}
