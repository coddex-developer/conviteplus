import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";

export function GuestDashboardFooter() {
  return (
    <footer data-dashboard-footer className="mt-auto border-t border-border/70 bg-card/70">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-7 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-start gap-3">
            <BrandLogo alt="logo-icon" width={720} height={720} className="w-15 rounded bg-transparent" icon/> 
          <div>
            <p className="font-heading text-base font-semibold">ConvitePlus</p>
            <p className="mt-1 max-w-sm text-sm leading-5 text-muted-foreground">
              Seus momentos especiais, organizados em um só lugar.
            </p>
          </div>
        </div>
        <Link href="/convidado/ajuda" className="text-sm font-medium underline underline-offset-4">Ajuda e atendimento</Link>
        <p className="text-xs text-muted-foreground text-center md:text-right">
          ConvitePlus · Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
