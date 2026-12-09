"use client";

import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

export type RouteErrorProps = { retry: () => void; homeHref: string; homeLabel: string };

/** Never renders exception messages, resource identifiers or server diagnostics. */
export function RouteError({ retry, homeHref, homeLabel }: RouteErrorProps) {
  return <section role="alert" className="mx-auto w-full max-w-2xl space-y-4 rounded-app-xl border border-app-line bg-app-surface p-6 text-app-ink">
    <h1 className="font-heading text-xl font-semibold">Não foi possível carregar esta página</h1>
    <p className="text-sm leading-6 text-app-ink-muted">Tente novamente. Se o problema continuar, volte ao início da sua área e abra a página de novo.</p>
    <div className="flex flex-wrap gap-3">
      <Button type="button" onClick={retry}>Tentar novamente</Button>
      <Link href={homeHref} className={buttonVariants({ variant: "outline" })}>{homeLabel}</Link>
    </div>
  </section>;
}
