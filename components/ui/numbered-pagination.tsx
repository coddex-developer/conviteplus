import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { paginationWindow } from "@/features/events/domain/organizer-list-query";

export function NumberedPagination({ page, pageSize, total, count, href, label = "itens" }: { page: number; pageSize: number; total: number; count: number; href: (page: number) => string; label?: string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = count ? (page - 1) * pageSize + 1 : 0;
  const last = count ? first + count - 1 : 0;
  const common = "inline-flex h-10 min-w-8 items-center justify-center rounded-lg border border-app-line px-1.5 text-sm font-semibold sm:min-w-10";
  return <nav aria-label="Paginação" className="grid justify-items-center gap-3 rounded-2xl border border-app-line bg-app-surface p-3 sm:p-4">
    <p className="text-center text-xs text-app-ink-muted sm:text-sm">Exibindo {first} a {last} de {total} {label} · Página {page} de {pages}</p>
    {pages > 1 && <div className="flex max-w-full flex-wrap items-center justify-center gap-1 sm:gap-2">
      {page > 1 ? <Link href={href(page - 1)} aria-label="Página anterior" className={common}><ChevronLeft className="size-4" /></Link> : <span aria-disabled="true" className={common + " opacity-40"}><ChevronLeft className="size-4" aria-hidden="true" /></span>}
      {paginationWindow(page, pages).map((n, i) => n === "gap" ? <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-app-ink-muted">…</span> : <Link key={n} href={href(n)} aria-label={`Página ${n}`} aria-current={n === page ? "page" : undefined} className={common + (n === page ? " bg-app-brand text-app-brand-fg" : " bg-app-surface text-app-ink hover:bg-app-brand-soft")}>{n}</Link>)}
      {page < pages ? <Link href={href(page + 1)} aria-label="Próxima página" className={common}><ChevronRight className="size-4" /></Link> : <span aria-disabled="true" className={common + " opacity-40"}><ChevronRight className="size-4" aria-hidden="true" /></span>}
    </div>}
  </nav>;
}
