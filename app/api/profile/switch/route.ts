import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { withApiContract } from "@/shared/http/contract";
import { readSession } from "@/lib/session";
import { switchProfile } from "@/lib/profile-switch";

const input = z.object({
  from: z.enum(["guest", "organizer"]),
  subjectId: z.string().regex(/^[a-f0-9]{24}$/),
  action: z.enum(["guest", "organizer", "create"]),
}).strict();

async function handlePOST(request: NextRequest) {
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (parsed.data.from === "organizer") !== (parsed.data.action === "guest")) {
    return NextResponse.json({ message: "Troca de perfil inválida." }, { status: 400 });
  }
  return switchProfile(request, parsed.data);
}

export const POST = withApiContract({
  method: "POST", route: "/api/profile/switch", kind: "private",
  async authorize(request) {
    const session = await readSession(request.cookies, "guest") ?? await readSession(request.cookies, "organizer");
    return session ? { subject: String(session.subjectId) } : null;
  },
  body: { type: "json", maxBytes: 512 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
