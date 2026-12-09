import type { NextRequest } from "next/server";
import { z } from "zod";
import { defineRoute } from "@/shared/http/route";
import { rateLimit } from "@/shared/http/rate-limit";
import { authorizeNotificationSettings, type NotificationRoutePrincipal } from "@/lib/notification-center/route-auth";
import { getPushStatus, isAllowedPushEndpoint, preparePush, pushSubscriptionSchema, removePushSubscription, savePushSubscription } from "@/lib/notification-center/push";

const subscribeSchema = z.union([
  z.object({ action: z.literal("prepare") }).strict(),
  z.object({ subscription: pushSubscriptionSchema, deviceName: z.string().trim().max(80).optional() }).strict(),
]);
const removeSchema = z.object({ endpoint: z.string().max(2048).refine(isAllowedPushEndpoint) }).strict();

const read = defineRoute<NextRequest, NotificationRoutePrincipal>({
  method: "GET", authorize: authorizeNotificationSettings,
  rateLimit: ({ subject }) => rateLimit("notification-push:read", subject, 60, 60),
  execute: ({ principal }) => getPushStatus(principal),
});
const subscribe = defineRoute<NextRequest, NotificationRoutePrincipal, z.infer<typeof subscribeSchema>>({
  method: "POST", authorize: authorizeNotificationSettings, schema: subscribeSchema, maxBytes: 4096,
  rateLimit: ({ subject }) => rateLimit("notification-push:subscribe", subject, 12, 60),
  execute: ({ principal, input }) => "action" in input ? preparePush(principal) : savePushSubscription(principal, input.subscription, input.deviceName),
});
const remove = defineRoute<NextRequest, NotificationRoutePrincipal, z.infer<typeof removeSchema>>({
  method: "DELETE", authorize: authorizeNotificationSettings, schema: removeSchema, maxBytes: 3072,
  rateLimit: ({ subject }) => rateLimit("notification-push:remove", subject, 12, 60),
  execute: ({ principal, input }) => removePushSubscription(principal, input.endpoint),
});

export async function GET(request: NextRequest) { return read(request); }
export async function POST(request: NextRequest) { return subscribe(request); }
export async function DELETE(request: NextRequest) { return remove(request); }
