import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { withApiContract } from "@/shared/http/contract";
import { processNotificationDeliveries } from "@/lib/notification-center/delivery";

async function handleGET(request: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const actual = Buffer.from((request.headers.get("authorization") ?? "").replace(/^Bearer /, ""));
  const expected = Buffer.from(secret);
  if (secret.length < 16 || expected.length !== actual.length || !timingSafeEqual(expected, actual)) return NextResponse.json({ message: "Não autorizado" }, { status: 401 });
  return NextResponse.json(await processNotificationDeliveries({ limit: 50 }));
}

export const GET = withApiContract({
  method: "GET", route: "/api/cron/notification-delivery", kind: "cron", body: { type: "none" }, origin: "none", rate: "none",
  reason: "Worker com segredo comparado em tempo constante, autorização atual do destinatário e deduplicação persistente.", response: "preserve",
}, handleGET);
