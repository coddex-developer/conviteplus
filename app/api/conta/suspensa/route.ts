import { withApiContract, logApiError } from "@/shared/http/contract";
import { isSameOriginMutation } from "@/shared/http/route";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { requestOtp, verifyOtp } from "@/lib/guest-otp";
import { sendSupportEmail } from "@/lib/support-email";
import { createSupportTicketForAccount } from "@/lib/support-write";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import SupportMessageDB from "@/models/SupportMessageDB";
import { suspendedIdentity, endSuspendedSession } from "@/lib/suspended-session";

const Identity = z.object({ role: z.enum(["guest", "organizer"]), email: z.email().trim().toLowerCase().max(254) });
const Input = z.discriminatedUnion("action", [
  z.object({ role: Identity.shape.role, action: z.literal("session_consult") }).strict(),
  z.object({ role: Identity.shape.role, action: z.literal("session_logout") }).strict(),
  z.object({ role: Identity.shape.role, action: z.literal("session_open"), subject: z.enum(["Revisão de suspensão de conta", "Relatar problema", "Fazer pergunta"]), message: z.string().trim().min(10).max(3000) }).strict(),
  Identity.extend({ action: z.literal("request") }).strict(),
  Identity.extend({ action: z.literal("consult"), code: z.string().regex(/^\d{6}$/) }).strict(),
  Identity.extend({ action: z.literal("open"), code: z.string().regex(/^\d{6}$/), message: z.string().trim().min(10).max(3000) }).strict(),
]);
const headers = { "Cache-Control": "private, no-store" };

async function consultTickets(scope: { requesterRole: "guest" | "organizer"; requesterId: import("mongoose").Types.ObjectId }) {
  const tickets = await SupportTicketDB.find(scope).sort({ updatedAt: -1 }).limit(20).lean();
  const result = await Promise.all(tickets.map(async ticket => {
    const messages = await SupportMessageDB.find({ ticketId: ticket._id }).sort({ sentAt: -1 }).limit(50).lean();
    return { id: String(ticket._id), subject: ticket.subject, status: ticket.status, message: ticket.message,
      updatedAt: ticket.updatedAt.toISOString(), answer: ticket.answer, messages: messages.reverse().map(row => ({ role: row.senderRole, text: row.text, at: row.sentAt.toISOString() })) };
  }));
  return NextResponse.json({ tickets: result }, { headers });
}

async function handlePOST(request: NextRequest) {
  if (!isSameOriginMutation(request)) return NextResponse.json({ message: "Origem inválida." }, { status: 403, headers });
  const parsed = Input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Confira os dados informados." }, { status: 400, headers });
  const input = parsed.data;
  const purpose = input.role === "guest" ? "suspended_guest_support" : "suspended_organizer_support";
  try {
    await dbConnect();
    if (input.action === "session_logout") {
      const response = NextResponse.json({ message: "Sessão encerrada." }, { headers });
      await endSuspendedSession(request, response, input.role);
      return response;
    }
    if (input.action === "session_open" || input.action === "session_consult") {
      const identity = await suspendedIdentity(request.cookies, input.role);
      if (!identity) return NextResponse.json({ message: "Sessão de atendimento expirada. Entre novamente." }, { status: 401, headers });
      const scope = { requesterRole: identity.role, requesterId: identity.id };
      if (input.action === "session_consult") return await consultTickets(scope);
      const ticket = await createSupportTicketForAccount({ ...scope, organizationId: null, requesterName: identity.name.trim().slice(0, 150), subject: input.subject, message: input.message }, true);
      if (!ticket) return NextResponse.json({ message: "Atendimento indisponível. Confira a situação da conta." }, { status: 403, headers });
      after(() => sendSupportEmail(ticket, "opened"));
      return NextResponse.json({ id: String(ticket._id), message: "Chamado aberto. A suspensão permanece até a liberação administrativa." }, { status: 201, headers });
    }
    const account = input.role === "guest"
      ? await GuestAccountDB.findOne({ email: input.email, emailVerified: true, active: false }).select("name").lean()
      : await UserDB.findOne({ role: "organizer", login: input.email, emailVerifiedAt: { $type: "date" }, active: false }).select("name").lean();
    if (input.action === "request") {
      // Uniform response avoids exposing suspended identities before proof of email ownership.
      if (account) {
        const result = await requestOtp(input.email, purpose);
        if (!result.ok && result.status !== 429) console.warn("Não foi possível enviar código de atendimento.");
      }
      return NextResponse.json({ message: "Se houver uma conta suspensa vinculada a este e-mail, enviaremos um código de atendimento. Confira também o spam.", retryAfterSec: 60 }, { headers });
    }
    const verification = await verifyOtp(input.email, purpose, input.code);
    if (!verification.ok) return NextResponse.json({ message: verification.message }, { status: 401, headers });
    if (!account) return NextResponse.json({ message: "Atendimento exclusivo indisponível. Se o acesso foi liberado, entre pelo login normal." }, { status: 403, headers });
    const scope = { requesterRole: input.role, requesterId: account._id };
    if (input.action === "consult") return await consultTickets(scope);
    const ticket = await createSupportTicketForAccount({ ...scope, organizationId: null,
      requesterName: account.name?.trim().slice(0, 150), subject: "Revisão de suspensão de conta",
      message: input.message }, true);
    if (!ticket) return NextResponse.json({ message: "Atendimento exclusivo indisponível. Entre novamente para conferir a situação da conta." }, { status: 403, headers });
    after(() => sendSupportEmail(ticket, "opened"));
    return NextResponse.json({ id: String(ticket._id), message: "Chamado aberto. Você poderá consultar a resposta nesta página." }, { status: 201, headers });
  } catch {
    logApiError("/api/conta/suspensa");
    return NextResponse.json({ message: "Atendimento temporariamente indisponível. Tente novamente." }, { status: 503, headers });
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/conta/suspensa",
  kind: "public",
  body: { type: "json", maxBytes: 16384 },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handlePOST);
