import { readGuestDashboardCursor, encodeGuestCursor, guestCursorFilter, guestPagePosition } from "@/features/guest/server/list-pagination";
import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import {
  getGuestSessionIdentity,
} from "@/lib/guest-auth";
import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import type { NextRequest } from "next/server";
import { defineRoute, RouteError } from "@/shared/http/route";
import { rateLimit } from "@/shared/http/rate-limit";
import { isEventPublicationActive } from "@/lib/billing";

const handle=defineRoute<NextRequest,{subject:string}>({
 method:"GET",
 async authorize(request){
  try{
   const identity=await getGuestSessionIdentity(request);
   return identity?{subject:identity.accountId}:null;
  }catch{throw new RouteError("UNAVAILABLE");}
 },
 rateLimit:({subject})=>rateLimit("guest:dashboard:read",subject,120,60),
 async execute({principal,request}){
    let cursor;
    try { cursor = readGuestDashboardCursor(request.nextUrl.searchParams.get("cursor")); }
    catch { throw new RouteError("INVALID_QUERY"); }
    const pageSize = 50;
    const account = await getGuestAccount(principal.subject);

    if (!account) {
      throw new RouteError("NOT_FOUND");
    }

    const googleSettings = await getGoogleOAuthSettings();
    const accountForClient = guestAccountForClient(account);

    if (accountForClient.migrationRequired) {
      return {
        account: accountForClient,
        googleOAuthEnabled: googleSettings.enabled,
        responses: [],
        requests: [],
        nextCursor: null,
      };
    }

    const lookup = { accountId: principal.subject };
    const [responseRows, requestRows] = await Promise.all([
      cursor.responsesDone ? [] : RSVPDB.find({ ...lookup, ...guestCursorFilter("createdAt", cursor.responses) })
        .sort({ createdAt: -1, _id: -1 }).limit(pageSize + 1).lean(),
      cursor.requestsDone ? [] : ParticipationRequestDB.find({ ...lookup, ...guestCursorFilter("updatedAt", cursor.requests) })
        .sort({ updatedAt: -1, _id: -1 }).limit(pageSize + 1).lean(),
    ]);
    const responses = responseRows.slice(0, pageSize);
    const requests = requestRows.slice(0, pageSize);
    const responsesDone = cursor.responsesDone || responseRows.length <= pageSize;
    const requestsDone = cursor.requestsDone || requestRows.length <= pageSize;
    const nextCursor = responsesDone && requestsDone ? null : encodeGuestCursor({
      version: 1,
      responses: responses.length ? guestPagePosition(responses[responses.length - 1], "createdAt") : cursor.responses,
      requests: requests.length ? guestPagePosition(requests[requests.length - 1], "updatedAt") : cursor.requests,
      responsesDone,
      requestsDone,
    });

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

    return {
      account: accountForClient,
      googleOAuthEnabled: googleSettings.enabled,
      nextCursor,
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
    };
 }
});
export async function GET(request:NextRequest){return handle(request);}
