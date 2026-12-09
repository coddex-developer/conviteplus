import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PageSpinner } from "@/components/ui/page-spinner";

export function AreaLoading({ label }: { label: string }) {
  return <section className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-6">
    <PageSpinner label={label} mode="section" />
    <div aria-hidden="true" className="grid gap-4 sm:grid-cols-3">
      {[0, 1, 2].map(key => <div key={key} className="h-28 rounded-app-xl border border-app-line bg-app-surface-muted" />)}
    </div>
  </section>;
}

export function AreaNotFound({ homeHref, homeLabel }: { homeHref: string; homeLabel: string }) {
  return <section className="mx-auto w-full max-w-2xl space-y-4 rounded-app-xl border border-app-line bg-app-surface p-6 text-app-ink">
    <h1 className="font-heading text-xl font-semibold">Página não encontrada</h1>
    <p className="text-sm leading-6 text-app-ink-muted">O endereço pode estar incorreto ou este conteúdo não está disponível para a sua conta.</p>
    <Link href={homeHref} className={buttonVariants({ variant: "outline" })}>{homeLabel}</Link>
  </section>;
}
