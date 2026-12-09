import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import {
  getGuestSessionIdentity,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import type { NextRequest } from "next/server";
import {defineRoute,RouteError} from "@/shared/http/route";
import {rateLimit} from "@/shared/http/rate-limit";
import * as z from "zod";

async function authorize(request:NextRequest){
 try{
  const identity=await getGuestSessionIdentity(request);
  return identity?{subject:identity.accountId}:null;
 }catch{throw new RouteError("UNAVAILABLE");}
}
const ReadSchema=z.object({ids:z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(100)}).strict();
const read=defineRoute<NextRequest,{subject:string}>({
 method:"GET",authorize,
 rateLimit:({subject})=>rateLimit("guest:notifications:read",subject,120,60),
 async execute({principal}){
  const lookup={accountId:principal.subject};
    await dbConnect();
    const responseLookup = { ...lookup, guestResponseAt: { $type: "date" }, guestResponseDismissedAt: null };
    const [notifications, unreadCount, responses, responseUnreadCount] = await Promise.all([
      ParticipationRequestDB.find({
        ...lookup,
        guestDismissedAt: null,
      })
        .sort({ updatedAt: -1 })
        .limit(50)
        .lean(),
      ParticipationRequestDB.countDocuments({
        ...lookup,
        status: { $in: ["approved", "rejected"] },
        guestReadAt: null,
        guestDismissedAt: null,
      }),
      RSVPDB.find(responseLookup).select("eventId status guestResponseAt guestResponseReadAt").sort({ guestResponseAt: -1 }).limit(50).lean(),
      RSVPDB.countDocuments({ ...responseLookup, guestResponseReadAt: null }),
    ]);
    const eventIds = [
      ...new Set([...notifications, ...responses].map((notification) => String(notification.eventId))),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent published archivedAt rsvpDeadline")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return {
      notifications: [...notifications.map(notification => ({ ...notification, kind: "participation" as const, noticeAt: notification.updatedAt, noticeReadAt: notification.guestReadAt })), ...responses.map(response => ({ ...response, kind: "rsvp" as const, noticeAt: response.guestResponseAt, noticeReadAt: response.guestResponseReadAt }))].sort((a, b) => new Date(b.noticeAt).getTime() - new Date(a.noticeAt).getTime()).slice(0, 50).flatMap((notification) => {
        const event = eventById.get(String(notification.eventId));
        if (!event) return [];
        return [
          {
            _id: String(notification._id),
            status: notification.status,
            kind: notification.kind,
            updatedAt: notification.noticeAt,
            readAt: notification.noticeReadAt ?? null,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              ...(confirmationDeadlinePassed(event.rsvpDeadline) ? { deadlinePassed: true } : { dateOfEvent: event.dateOfEvent }),
              published: event.published !== false && !event.archivedAt,
            },
          },
        ];
      }),
      unreadCount: unreadCount + responseUnreadCount,
    };
 }
});
const mark=defineRoute<NextRequest,{subject:string},z.infer<typeof ReadSchema>>({
 method:"PATCH",authorize,
 rateLimit:({subject})=>rateLimit("guest:notifications:mark",subject,60,60),
 schema:ReadSchema,maxBytes:4096,
 async execute({principal,input}){
  const lookup={accountId:principal.subject};
    await dbConnect();
    const update = await ParticipationRequestDB.updateMany(
      {
        _id: { $in: input.ids },
        ...lookup,
        status: { $in: ["approved", "rejected"] },
        guestReadAt: null,
      },
      { $set: { guestReadAt: new Date() } },
      { timestamps: false },
    );
    const responseUpdate = await RSVPDB.updateMany({ _id: { $in: input.ids }, ...lookup, guestResponseAt: { $type: "date" }, guestResponseReadAt: null, guestResponseDismissedAt: null }, { $set: { guestResponseReadAt: new Date() } }, { timestamps: false });
    return {markedRead:update.modifiedCount+responseUpdate.modifiedCount};
 }
});
const clear=defineRoute<NextRequest,{subject:string}>({
 method:"DELETE",bodyMode:"none",authorize,
 rateLimit:({subject})=>rateLimit("guest:notifications:clear",subject,20,60),
 async execute({principal}){
  const lookup={accountId:principal.subject};
    await dbConnect();
    const result = await ParticipationRequestDB.updateMany(
      { ...lookup, guestDismissedAt: null },
      { $set: { guestDismissedAt: new Date() } },
      { timestamps: false },
    );
    const responseUpdate = await RSVPDB.updateMany({ ...lookup, guestResponseAt: { $type: "date" }, guestResponseDismissedAt: null }, { $set: { guestResponseDismissedAt: new Date() } }, { timestamps: false });
    return {cleared:result.modifiedCount+responseUpdate.modifiedCount};
 }
});
export async function GET(request:NextRequest){return read(request);}
export async function PATCH(request:NextRequest){return mark(request);}
export async function DELETE(request:NextRequest){return clear(request);}
