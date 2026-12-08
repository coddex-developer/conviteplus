import {z} from "zod";
import {richDocumentSchema} from "@/lib/rich-text/document";
export const ticketDraftFields=["eventName","ticketCategory","ticketAgeRating","dateOfEvent","timeOfEvent","endsAt","addressOfEvent","city","state","locationUrl","ticketDescription"] as const;
export const ticketTextDraftSchema=z.object({
 eventName:z.string().max(150),ticketCategory:z.string().max(80),ticketAgeRating:z.string().max(30),
 dateOfEvent:z.string().max(10),timeOfEvent:z.string().max(5),endsAt:z.string().max(16),
 addressOfEvent:z.string().max(500),city:z.string().max(150),state:z.string().max(2),locationUrl:z.string().max(2048),ticketDescription:z.string().max(10000),ticketDescriptionRich:richDocumentSchema.optional()
}).strict();
export type TicketTextDraft=z.infer<typeof ticketTextDraftSchema>;
export const ticketDraftWriteSchema=z.object({revision:z.string().uuid().nullable(),fields:ticketTextDraftSchema}).strict();
export const ticketDraftDeleteSchema=z.object({revision:z.string().uuid()}).strict();
