import { EventCore, GuestStatus } from "@/lib/event-management-types";

export type GuestEventDetails = {
  event: EventCore;
  response: {
    name: string;
    status: GuestStatus;
    companionCount: number;
  };
};