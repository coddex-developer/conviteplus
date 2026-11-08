import Link from "next/link";
import { ArrowUpRight, CalendarHeart } from "lucide-react";

export function GuestDashboardFooter() {
  return (
    <footer className="mt-auto border-t border-border/70 bg-card/70">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-7 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <CalendarHeart aria-hidden="true" className="size-5" />
          </span>
          <div>
            <p className="font-heading text-base font-semibold">ConvitePlus</p>
            <p className="mt-1 max-w-sm text-sm leading-5 text-muted-foreground">
              Seus momentos especiais, organizados em um só lugar.
            </p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground text-center md:text-right">
          ConvitePlus · Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
