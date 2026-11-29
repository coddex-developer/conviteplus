import { cookies } from "next/headers";
import { cache } from "react";
import { connection, NextRequest, NextResponse } from "next/server";
import { readSession } from "@/lib/session";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

async function activeOrganizerScope(cookieStore: { get(name: string): { value: string } | undefined }) {
  const session = await readSession(cookieStore, "organizer");
  if (!session?.organizationId) return null;

  const [user, membership, organization] = await Promise.all([
    UserDB.exists({ _id: session.subjectId, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }),
    OrganizationMemberDB.exists({ userId: session.subjectId, organizationId: session.organizationId, active: true }),
    OrganizationDB.exists({ _id: session.organizationId, active: true }),
  ]);

  if (!user || !membership || !organization) return null;
  return { userId: session.subjectId, organizationId: session.organizationId };
}

export function getOrganizerScope(request: NextRequest) {
  return activeOrganizerScope(request.cookies);
}

export const getOrganizerPageScope = cache(async () => {
  await connection();
  return activeOrganizerScope(await cookies());
});

export function organizerAuthorizationError() {
  return NextResponse.json({ message: "Entre como organizador para continuar." }, { status: 401 });
}
