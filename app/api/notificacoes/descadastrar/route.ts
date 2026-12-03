import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { readUnsubscribeToken } from "@/lib/notifications/unsubscribe";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import UserDB from "@/models/UserDB";

const page = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="robots" content="noindex"/><title>ConvitePlus</title></head><body style="font-family:Arial,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;color:#1a1a1a"><h1 style="font-size:22px">Preferência registrada</h1><p style="line-height:1.6">Se o link era válido, você não receberá mais lembretes opcionais do ConvitePlus. Mensagens essenciais da conta e de pagamentos continuam sendo enviadas.</p></body></html>';

export async function GET(request: NextRequest) {
  const userId = readUnsubscribeToken(request.nextUrl.searchParams.get("token") ?? "");
  if (userId) {
    await dbConnect();
    await UserDB.updateOne({ _id: userId, marketingOptOutAt: null }, { $set: { marketingOptOutAt: new Date() } });
    await NotificationOutboxDB.updateMany(
      { recipientUserId: userId, category: "commercial", status: { $in: ["scheduled", "processing"] } },
      { $set: { status: "suppressed", reason: "Destinatário descadastrado", leaseUntil: null } },
    );
  }
  // Mesma resposta para token válido ou inválido: não revela contas.
  return new NextResponse(page, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
