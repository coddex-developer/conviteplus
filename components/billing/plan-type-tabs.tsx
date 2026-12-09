"use client";

import { Tabs } from "@base-ui/react/tabs";
import { PremiumCrown } from "@/components/ui/premium-crown";
import { CreditCoins } from "@/components/ui/credit-coins";
import type { ReactNode } from "react";

export function PlanTypeTabs({ monthly, packages, defaultType }: {
  monthly: ReactNode;
  packages: ReactNode;
  defaultType: "monthly" | "package";
}) {
  const types = [
    { key: "monthly", title: "Assinatura mensal", description: "Para publicar com frequência.", icon: PremiumCrown, content: monthly },
    { key: "package", title: "Créditos", description: "Compra única, use quando precisar.", icon: CreditCoins, content: packages },
  ] as const;

  return (
    <Tabs.Root defaultValue={defaultType} className="space-y-4">
      <Tabs.List aria-label="Tipo de plano" className="grid gap-2 sm:grid-cols-2">
        {types.map(({ key, title, description, icon: Icon }) => (
          <Tabs.Tab key={key} value={key} className="group flex items-start gap-3 rounded-app-xl border border-app-line bg-app-surface p-4 text-left outline-none hover:border-app-brand/50 focus-visible:ring-2 focus-visible:ring-app-brand data-active:border-app-brand data-active:bg-app-brand-soft/60">
            <span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-surface-muted text-app-ink-muted group-data-active:bg-app-brand group-data-active:text-app-brand-fg">
              <Icon size={26} />
            </span>
            <span className="min-w-0">
              <span className="block font-heading text-base font-semibold text-app-ink">{title}</span>
              <span className="mt-1 block text-sm leading-5 text-app-ink-muted">{description}</span>
            </span>
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {types.map(({ key, content }) => (
        <Tabs.Panel key={key} value={key} className="rounded-app-xl outline-none focus-visible:ring-2 focus-visible:ring-app-brand">{content}</Tabs.Panel>
      ))}
    </Tabs.Root>
  );
}
