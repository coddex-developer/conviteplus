import type { StudioDraft } from "@/lib/studio-draft-types";

/** Local photos stay in IndexedDB until an explicit publication uploads them. */
export function studioDraftPayload(draft: StudioDraft): StudioDraft {
  return {
    ...draft, image: draft.localCoverPending ? "" : draft.image,
    gifts: draft.gifts.map(gift => ({
      ...(gift.id ? { id: gift.id } : {}), name: gift.name, description: gift.description,
      quantity: gift.quantity, url: gift.url, image: gift.image,
      kind: gift.kind ?? "physical", pixKey: gift.pixKey ?? "", pixQr: gift.pixQr ?? "",
      pixCopyPaste: gift.pixCopyPaste ?? "", suggestedAmount: gift.suggestedAmount ?? 0,
    })),
  };
}

export type StudioLocalMetadata = { draftVersion?: number; baseFingerprint?: string };
export function canRecoverLocalDraft(local: StudioLocalMetadata | null, remote: {
  version: number; baseFingerprint: string; snapshot: StudioDraft | null;
}) {
  return remote.snapshot === null && local?.draftVersion === undefined ||
    local?.draftVersion === remote.version && local.baseFingerprint === remote.baseFingerprint;
}
