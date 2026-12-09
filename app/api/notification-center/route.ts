import type { NextRequest } from "next/server";
import { z } from "zod";
import { defineRoute, RouteError } from "@/shared/http/route";
import { rateLimit } from "@/shared/http/rate-limit";
import { resolveNotificationPrincipal, type NotificationPrincipal } from "@/lib/notification-center/auth";
import { listNotificationFeed, mutateNotifications, notificationIdPattern } from "@/lib/notification-center/feed";
import { notificationCategories, notificationRoles } from "@/lib/notification-center/types";

const querySchema = z.object({
  role: z.enum(notificationRoles),
  category: z.enum(["all", ...notificationCategories]).default("all"),
  filter: z.enum(["all", "unread", "important", "archived"]).default("all"),
  q: z.string().trim().max(120).default(""),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
}).strict();
const mutationSchema = z.object({
  role: z.enum(notificationRoles), action: z.enum(["read", "unread", "archive", "restore"]),
  ids: z.array(z.string().max(160).regex(notificationIdPattern)).min(1).max(100),
}).strict();
type Principal = NotificationPrincipal & { subject: string };
async function authorize(request: NextRequest): Promise<Principal | null> {
  const role = z.enum(notificationRoles).safeParse(request.nextUrl.searchParams.get("role"));
  if (!role.success) throw new RouteError("INVALID_QUERY");
  const viewer = await resolveNotificationPrincipal(request, role.data);
  return viewer ? { ...viewer, subject: viewer.recipientKey } : null;
}
const read = defineRoute<NextRequest, Principal>({
  method: "GET", authorize,
  rateLimit: ({ subject }) => rateLimit("notification-center:read", subject, 120, 60),
  async execute({ principal, request }) {
    const query = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!query.success) throw new RouteError("INVALID_QUERY");
    return listNotificationFeed(principal, query.data);
  },
});
const update = defineRoute<NextRequest, Principal, z.infer<typeof mutationSchema>>({
  method: "PATCH", authorize, schema: mutationSchema, maxBytes: 18_432,
  rateLimit: ({ subject }) => rateLimit("notification-center:update", subject, 60, 60),
  async execute({ principal, input }) {
    if (input.role !== principal.role) throw new RouteError("FORBIDDEN");
    return mutateNotifications(principal, input.ids, input.action);
  },
});
export async function GET(request: NextRequest) { return read(request); }
export async function PATCH(request: NextRequest) { return update(request); }
