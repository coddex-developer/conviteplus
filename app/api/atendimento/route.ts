import { withApiContract } from "@/shared/http/contract";

import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupportViewer } from "@/lib/support-auth";
import { createSupportTicketForAccount } from "@/lib/support-write";
import { sendSupportEmail } from "@/lib/support-email";
import { getSupportOrganizerProfiles } from "@/lib/support-organizer-profile";
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";

const ticketSchema = z.object({
  role: z.enum(["guest", "organizer"]),
  subject: z.string().trim().min(3).max(120),
  message: z.string().trim().min(10).max(3000),
}).strict();

async function handlePOST(request: NextRequest) {
  try {
    const body = ticketSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ message: "Confira o assunto e a mensagem." }, { status: 400 });
    const { role, subject, message } = body.data;
    const viewer = await getSupportViewer(request, role);
    if (!viewer?.scope) {
      return NextResponse.json({ message: "Entre com sua conta verificada para abrir um chamado." }, { status: 401 });
    }

    const requesterName = viewer.role === "guest" ? viewer.guestName :
      (await getSupportOrganizerProfiles([viewer.id])).get(viewer.id)?.name;
    const ticket = await createSupportTicketForAccount({
      ...viewer.scope,
      requesterName: requesterName?.trim().slice(0, 150),
      subject,
      message,
    });
    if (!ticket) return NextResponse.json({ message: "A conta não está mais disponível para abrir um chamado." }, { status: 401 });
    after(() => sendSupportEmail(ticket, "opened"));
    flushNotificationDeliveriesSoon({ includeAdmin: true });
    return NextResponse.json({ id: String(ticket._id) }, { status: 201 });
  } catch {
    return NextResponse.json({ message: "Não foi possível abrir o chamado." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/atendimento",
  kind: "capability",
  body: { type: "json", maxBytes: 16384 },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handlePOST);
