import type { NextRequest } from "next/server";
import { defineRoute, RouteError } from "@/shared/http/route";
import { rateLimit } from "@/shared/http/rate-limit";
import { authorizeNotificationSettings, type NotificationRoutePrincipal } from "@/lib/notification-center/route-auth";
import { getNotificationPreferences, notificationPreferencesSchema, saveNotificationPreferences } from "@/lib/notification-center/preferences";
import { emailDeliveryAvailable, getNotificationPreferencesResponse } from "@/lib/notification-center/preference-status";
import type { NotificationPreferences } from "@/lib/notification-center/preferences-types";
import { getPushStatus } from "@/lib/notification-center/push";
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";

const read = defineRoute<NextRequest, NotificationRoutePrincipal>({
  method: "GET", authorize: authorizeNotificationSettings,
  rateLimit: ({ subject }) => rateLimit("notification-preferences:read", subject, 60, 60),
  execute: ({ principal }) => getNotificationPreferencesResponse(principal),
});

const update = defineRoute<NextRequest, NotificationRoutePrincipal, NotificationPreferences>({
  method: "PATCH", authorize: authorizeNotificationSettings, schema: notificationPreferencesSchema, maxBytes: 4096,
  rateLimit: ({ subject }) => rateLimit("notification-preferences:update", subject, 30, 60),
  async execute({ principal, input }) {
    const previous = await getNotificationPreferences(principal);
    if (input.channels.push && !previous.channels.push) {
      const push = await getPushStatus(principal);
      if (!push.available || !push.deviceCount) throw new RouteError("UNAVAILABLE");
    }
    if (input.channels.email && !previous.channels.email && !await emailDeliveryAvailable(principal)) throw new RouteError("UNAVAILABLE");
    await saveNotificationPreferences(principal, input);
    flushNotificationDeliveriesSoon({ recipientKey: principal.recipientKey });
    return getNotificationPreferencesResponse(principal);
  },
});

export async function GET(request: NextRequest) { return read(request); }
export async function PATCH(request: NextRequest) { return update(request); }
