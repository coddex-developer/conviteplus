import {
  accountNeedsMigration,
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { guestLookupFilter } from "@/lib/guest-account";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  try {
    await dbConnect();
    const account = identity.accountId
      ? await GuestAccountDB.findById(identity.accountId).select(
          "name phone email emailVerified emailNotificationsEnabled googlePicture +googleSub",
        )
      : await GuestAccountDB.findOne({ phone: identity.phone }).select(
          "name phone email emailVerified emailNotificationsEnabled googlePicture +googleSub",
        );

    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }

    const migrationRequired = accountNeedsMigration(account);
    const googleSettings = await getGoogleOAuthSettings();

    const accountForClient = {
      name: account.name,
      phone: account.phone ?? null,
      email: account.email ?? null,
      emailVerified: account.emailVerified === true,
      emailNotificationsEnabled: account.emailNotificationsEnabled !== false,
      googlePicture: account.googlePicture ?? null,
      googleLinked: Boolean(account.googleSub),
      migrationRequired,
    };

    if (migrationRequired) {
      return NextResponse.json({
        account: accountForClient,
        googleOAuthEnabled: googleSettings.enabled,
        responses: [],
        requests: [],
      });
    }

    const lookup = guestLookupFilter(identity);
    const [responses, requests] = await Promise.all([
      lookup ? RSVPDB.find(lookup).sort({ createdAt: -1 }).lean() : [],
      lookup
        ? ParticipationRequestDB.find(lookup)
            .sort({ updatedAt: -1 })
            .limit(50)
            .lean()
        : [],
    ]);

    const eventIds = [
      ...new Set([
        ...responses.map((response) => String(response.eventId)),
        ...requests.map((application) => String(application.eventId)),
      ]),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select(
        "eventName image dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowCompanions maxCompanionsPerGuest allowRsvpChanges allowOpenList rsvpDeadline",
      )
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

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
            event,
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
            event,
          },
        ];
      }),
    });
  } catch (error) {
    console.error("Erro ao carregar dashboard do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar sua área de convidado" },
      { status: 500 },
    );
  }
}

