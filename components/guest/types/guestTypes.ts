import { EventCore, GuestStatus } from "@/lib/event-management-types";
import type { InvitationDesign } from "@/lib/invitation-design";

export type GuestEventDetails = {
  event: EventCore & { invitationDesign?: InvitationDesign | null };
  response: {
    name: string;
    status: GuestStatus;
    companionCount: number;
    childCompanionCount?: number;
    answers?: Record<string, string>;
  };
};