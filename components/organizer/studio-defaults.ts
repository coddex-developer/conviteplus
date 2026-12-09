import { DEFAULT_INVITATION_DESIGN, type InvitationEffect, type InvitationOccasion } from "@/lib/invitation-design";
import type { StudioDraft as Draft } from "@/lib/studio-draft-types";

export const effectLabels: Record<InvitationEffect, string> = {
  none: "Sem efeito",
  confetti: "Confetes",
  hearts: "Corações",
  petals: "Pétalas",
  stars: "Estrelas",
  fireworks: "Fogos de artifício — lançamento e explosão",
  reveal: "Suspense de chá revelação",
  magic: "Brilho mágico",
  "premium-confetti": "Confete premium",
  "rising-hearts": "Corações ascendentes",
  "rising-petals": "Pétalas ascendentes",
};
export const ornamentLabels = { none: "Nenhum", leaves: "Folhas", flowers: "Flores" } as const;
export const occasionIcons: Partial<Record<InvitationOccasion, string>> = {
  casamento: "💍",
  aniversario: "🎂",
  "festa-infantil": "🎈",
  "quinze-anos": "✨",
  "cha-de-bebe": "🧸",
  "cha-revelacao": "🎁",
  formatura: "🎓",
  encontro: "🥂",
  outros: "🎉",
};


export const emptyDraft: Draft = {
  occasionSelected: false,
  templateSelected: false,
  eventName: "",
  dateOfEvent: "",
  timeOfEvent: "",
  addressOfEvent: "",
  city: "",
  state: "",
  image: "",
  localCoverPending: false,
  locationUrl: "",
  attentionMessage: "",
  allowCompanions: false,
  maxCompanionsPerGuest: null,
  allowRsvpChanges: true,
  allowOpenList: true,
  rsvpDeadline: "",
  companionPolicy: "anyone",
  companionNotice: "",
  design: DEFAULT_INVITATION_DESIGN,
  gifts: [],
};
