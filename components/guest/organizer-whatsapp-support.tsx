import "@/components/ui/fixed-surfaces.css";
import { organizerWhatsAppMessage, organizerWhatsAppUrl } from "@/lib/phone";

export function OrganizerWhatsAppSupport({ phone, dashboardMode = false, eventName, guestName }: { phone?: string | null; dashboardMode?: boolean; eventName: string; guestName?: string | null }) {
  const href = organizerWhatsAppUrl(phone, organizerWhatsAppMessage(eventName, guestName));
  if (!href) return null;
  return (
    <a
      aria-label="Suporte do organizador pelo WhatsApp (abre em nova aba)"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`fixed left-[max(0.75rem,env(safe-area-inset-left))] z-30 flex w-16 flex-col items-center gap-1 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--cp-whatsapp-focus)] focus-visible:ring-offset-2 print:hidden ${dashboardMode ? "bottom-[calc(6.25rem+env(safe-area-inset-bottom))] lg:bottom-[calc(1.25rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1.25rem+env(safe-area-inset-bottom))]"}`}
    >
      <span className="grid size-14 place-items-center rounded-full cp-whatsapp-mark shadow-lg transition-transform motion-safe:hover:scale-105">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-8" fill="currentColor">
          <path d="M13.601 2.326A7.854 7.854 0 0 0 8.01 0C3.65 0 .1 3.55.1 7.91c0 1.394.364 2.754 1.056 3.954L.033 16l4.233-1.11a7.91 7.91 0 0 0 3.744.953h.003c4.36 0 7.91-3.55 7.912-7.91a7.87 7.87 0 0 0-2.324-5.607ZM8.013 14.5a6.56 6.56 0 0 1-3.345-.916l-.24-.143-2.512.659.67-2.45-.158-.252a6.56 6.56 0 0 1-1.006-3.488c0-3.62 2.946-6.567 6.59-6.567a6.53 6.53 0 0 1 4.65 1.929 6.53 6.53 0 0 1 1.926 4.66c-.002 3.62-2.948 6.568-6.575 6.568Zm3.607-4.917c-.197-.099-1.17-.577-1.35-.642-.18-.066-.312-.099-.444.099-.131.197-.51.642-.625.774-.115.131-.23.148-.427.049-.197-.099-.833-.307-1.587-.98-.587-.524-.984-1.171-1.099-1.369-.115-.197-.012-.304.087-.402.089-.088.197-.23.296-.345.098-.115.131-.197.197-.329.065-.131.033-.246-.017-.345-.049-.099-.444-1.07-.608-1.465-.16-.385-.323-.333-.444-.339-.115-.005-.247-.006-.378-.006-.131 0-.345.049-.526.246-.18.197-.69.674-.69 1.645 0 .97.707 1.908.805 2.04.099.131 1.39 2.121 3.366 2.974.47.203.837.324 1.123.415.472.15.9.129 1.239.078.378-.056 1.17-.478 1.334-.94.164-.461.164-.856.115-.938-.05-.082-.18-.131-.378-.23Z"/>
        </svg>
      </span>
      <span className="rounded-full bg-white px-2 py-1 text-[11px] font-semibold leading-none text-[var(--cp-whatsapp-label)] shadow-sm">Suporte</span>
    </a>
  );
}
