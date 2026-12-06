import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import { NextRequest, NextResponse } from "next/server";
import { isEventPublicationActive } from "@/lib/billing";

export async function GET(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  try {
    const account = await getGuestAccount(identity.accountId);

    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }

    const googleSettings = await getGoogleOAuthSettings();
    const accountForClient = guestAccountForClient(account);

    if (accountForClient.migrationRequired) {
      return NextResponse.json({
        account: accountForClient,
        googleOAuthEnabled: googleSettings.enabled,
        responses: [],
        requests: [],
      });
    }

    const lookup = { accountId: identity.accountId };
    const [responses, requests] = await Promise.all([
      RSVPDB.find(lookup).sort({ createdAt: -1 }).lean(),
      ParticipationRequestDB.find(lookup)
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const eventIds = [
      ...new Set([
        ...responses.map((response) => String(response.eventId)),
        ...requests.map((application) => String(application.eventId)),
      ]),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select(
        "organizationId billingGrant eventName image dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice published allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList rsvpDeadline",
      )
      .lean();
    const activeEvents = [];
    for (const event of events) {
      if (event.published !== false && await isEventPublicationActive(event)) activeEvents.push(event);
    }
    const eventById = new Map(activeEvents.map((event) => [String(event._id), event]));

    return NextResponse.json({
      account: accountForClient,
      googleOAuthEnabled: googleSettings.enabled,
      responses: responses.flatMap((response) => {
        const event = eventById.get(String(response.eventId));
        if (!event) return [];
        return [
          {
            _id: String(response._id),
            eventId: String(response.eventId),
            name: response.name,
            status: response.status,
            companionCount: response.companionCount,
            childCompanionCount: response.childCompanionCount ?? 0,
            event: confirmationDeadlinePassed(event.rsvpDeadline) ? closedInvitationSummary(event) : event,
          },
        ];
      }),
      requests: requests.flatMap((application) => {
        const event = eventById.get(String(application.eventId));
        if (!event) return [];
        return [
          {
            _id: String(application._id),
            eventId: String(application.eventId),
            status: application.status,
            updatedAt: application.updatedAt,
            event: { eventName: event.eventName, published: event.published !== false },
          },
        ];
      }),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Erro ao carregar dashboard do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar sua área de convidado" },
      { status: 500 },
    );
  }
}

