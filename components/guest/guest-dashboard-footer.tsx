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
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <Link
            className="font-medium text-muted-foreground transition hover:text-primary"
            href="/guest/dashboard"
          >
            Meus eventos
          </Link>
          <Link
            className="inline-flex items-center gap-1 font-medium text-primary transition hover:underline"
            href="/"
          >
            Explorar eventos
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
        <p className="text-xs text-muted-foreground md:text-right">
          ConvitePlus · Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
