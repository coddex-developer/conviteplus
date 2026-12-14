"use client";

import type { ComponentProps, CSSProperties } from "react";
import type { InvitationDesign } from "@/lib/invitation-design";
import { GiftListHeaderArt, GuestGiftList, PreviewGiftList } from "@/components/gift-list";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = {
  colors: InvitationDesign["colors"];
  previewMode: boolean;
  previewGifts?: ComponentProps<typeof PreviewGiftList>["items"];
  eventId: string;
  invitationToken: string;
  success: boolean;
};

export function InvitationGiftDialog({ colors: giftColors, previewMode, previewGifts, eventId, invitationToken, success }: Props) {
  const giftTheme = {
    "--app-canvas": giftColors.background,
    "--app-surface": giftColors.card,
    "--app-surface-muted": `color-mix(in srgb, ${giftColors.card} 92%, ${giftColors.text})`,
    "--app-ink": giftColors.text,
    "--app-ink-muted": `color-mix(in srgb, ${giftColors.text} 82%, ${giftColors.card})`,
    "--app-line": `color-mix(in srgb, ${giftColors.text} 19%, ${giftColors.card})`,
    "--app-line-strong": `color-mix(in srgb, ${giftColors.text} 35%, ${giftColors.card})`,
    "--app-brand": giftColors.button,
    "--app-brand-ink": giftColors.text,
    "--app-brand-soft": `color-mix(in srgb, ${giftColors.button} 12%, ${giftColors.card})`,
    "--app-ring": giftColors.button,
  } as CSSProperties;
  return (
    <DialogContent style={giftTheme} className="invitation-gift-dialog sm:max-w-2xl" showCloseButton>
      <DialogHeader className="relative isolate overflow-hidden rounded-app-xl bg-app-brand-soft p-4 pr-28 sm:pr-40">
        <GiftListHeaderArt />
        <DialogTitle className="relative text-xl">Lista de presentes</DialogTitle>
        <DialogDescription className="relative">{previewMode ? "Prévia da lista. Nenhuma reserva será realizada." : "Escolha um presente e surpreenda os anfitriões."}</DialogDescription>
      </DialogHeader>
      {previewMode
        ? <PreviewGiftList items={previewGifts ?? []} embedded />
        : <GuestGiftList eventId={eventId} token={invitationToken} responded={success} embedded />}
    </DialogContent>
  );
}
