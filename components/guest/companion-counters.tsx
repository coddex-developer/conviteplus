"use client";

import { InvitationButton } from "@/components/ui/invitation-controls";
export function CompanionCounters({ total, childCount, limit, disabled = false, onChange }: {
  total: number; childCount: number; limit: number | null | undefined; disabled?: boolean;
  onChange: (total: number, children: number) => void;
}) {
  const kids = Math.min(Math.max(0, childCount), total);
  const adults = Math.max(0, total - kids);
  const max = limit ?? Number.MAX_SAFE_INTEGER - 1;
  const full = total >= max;
  return <div className="space-y-3">
    <p className="text-sm">Você já está incluído na contagem. Adicione adultos e crianças separadamente.</p>
    {([{ label: "Adultos acompanhantes", value: adults, child: false }, { label: "Crianças", value: kids, child: true }]).map(row =>
      <div key={row.label} className="invitation-companion-counter flex flex-wrap items-center justify-between gap-3 rounded-xl border border-app-line p-3">
        <strong className="text-sm">{row.label}</strong>
        <div className="invitation-counter flex items-center gap-3">
          <InvitationButton className="size-10 rounded-lg border border-app-line disabled:opacity-40" type="button" aria-label={"Diminuir " + row.label} disabled={disabled || row.value === 0} onClick={() => onChange(total - 1, kids - (row.child ? 1 : 0))}>−</InvitationButton>
          <output aria-live="polite" className="min-w-6 text-center font-semibold">{row.value}</output>
          <InvitationButton className="size-10 rounded-lg border border-app-line disabled:opacity-40" type="button" aria-label={"Adicionar " + row.label} disabled={disabled || full} onClick={() => { if (!full) onChange(total + 1, kids + (row.child ? 1 : 0)); }}>+</InvitationButton>
        </div>
      </div>)}
    <div className="rounded-xl border border-app-line p-3 text-sm" aria-live="polite">
      <strong>Total: {total + 1} {total === 0 ? "pessoa" : "pessoas"}{limit != null ? " de " + (limit + 1) : ""}</strong>
      <p>1 convidado principal + {adults} adulto(s) + {kids} criança(s).</p>
      {limit != null && <p>{full ? "Limite atingido." : "Restam " + (max - total) + " vaga(s)."}</p>}
    </div>
  </div>;
}
