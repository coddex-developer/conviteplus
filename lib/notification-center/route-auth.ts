import type { NextRequest } from "next/server";
import { z } from "zod";
import { RouteError } from "@/shared/http/route";
import { resolveNotificationPrincipal, type NotificationPrincipal } from "./auth";
import { notificationRoles } from "./types";

export type NotificationRoutePrincipal = NotificationPrincipal & { subject: string };
const roleQuery = z.object({ role: z.enum(notificationRoles) }).strict();
export async function authorizeNotificationSettings(request: NextRequest): Promise<NotificationRoutePrincipal | null> {
  const parsed = roleQuery.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) throw new RouteError("INVALID_QUERY");
  const principal = await resolveNotificationPrincipal(request, parsed.data.role);
  return principal ? { ...principal, subject: principal.recipientKey } : null;
}
