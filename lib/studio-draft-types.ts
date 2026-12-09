import type { InvitationDesign } from "@/lib/invitation-design";

export type StudioGiftDraft = {
  id?: string; name: string; description: string; quantity: number; url: string; image: string;
  kind?: "physical" | "pix"; pixKey?: string; pixQr?: string; pixCopyPaste?: string;
  suggestedAmount?: number; reserved?: number; received?: number;
};

export type StudioDraft = {
  occasionSelected: boolean; templateSelected: boolean; eventName: string; dateOfEvent: string;
  timeOfEvent: string; addressOfEvent: string; city: string; state: string; image: string;
  localCoverPending?: boolean; locationUrl: string; attentionMessage: string;
  allowCompanions: boolean; maxCompanionsPerGuest: number | null; allowRsvpChanges: boolean;
  allowOpenList: boolean; rsvpDeadline: string; companionPolicy: "family" | "anyone" | "custom" | "none";
  companionNotice: string; design: InvitationDesign; gifts: StudioGiftDraft[];
};

export type StudioDraftState = {
  version: number; baseFingerprint: string; currentFingerprint: string; invitationVersion: number;
  updatedAt: string | null; conflict: boolean; snapshot: StudioDraft | null; current: StudioDraft; published: boolean;
};
