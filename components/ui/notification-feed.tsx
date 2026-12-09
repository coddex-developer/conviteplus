import type { ReactNode } from "react";
import { Bell, CheckCircle2, ChevronRight, CircleAlert, MessageCircle, UserPlus, Users, Wallet } from "lucide-react";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

export type NoticeTone = "request" | "activity" | "success" | "warning" | "billing" | "support";
const tones = {
  request: { icon: UserPlus, style: "bg-app-brand-soft text-app-brand-ink" },
  activity: { icon: Users, style: "bg-app-brand-soft text-app-brand-ink" },
  success: { icon: CheckCircle2, style: "bg-app-success/10 text-app-success-ink" },
  warning: { icon: CircleAlert, style: "bg-app-warning/10 text-app-warning-ink" },
  billing: { icon: Wallet, style: "bg-app-success/10 text-app-success-ink" },
  support: { icon: MessageCircle, style: "bg-app-brand-soft text-app-brand-ink" },
};

export function NoticeIcon({ tone }: { tone: NoticeTone }) {
  const { icon: Icon, style } = tones[tone];
  return <span aria-hidden="true" className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${style}`}><Icon className="size-5" /></span>;
}

const dateKey = (value: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: DEFAULT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));

export function groupNotices<T>(items: readonly T[], getDate: (item: T) => string | Date) {
  const groups = new Map<string, { key: string; date: Date; items: T[] }>();
  for (const item of [...items].sort((a, b) => new Date(getDate(b)).getTime() - new Date(getDate(a)).getTime())) {
    const date = new Date(getDate(item));
    const key = dateKey(date);
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { key, date, items: [item] });
  }
  return [...groups.values()];
}

export function NoticeDay({ date, children }: { date: Date; children: ReactNode }) {
  return <section className="space-y-2"><h3 className="px-1 text-xs font-semibold text-muted-foreground"><time dateTime={date.toISOString()}>{new Intl.DateTimeFormat("pt-BR", { timeZone: DEFAULT_TIME_ZONE, day: "numeric", month: "long", year: "numeric" }).format(date)}</time></h3><div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/70 bg-card">{children}</div></section>;
}

export function NoticeRow({ tone, title, description, date, unread = false, children, chevron = false }: { tone: NoticeTone; title: ReactNode; description?: ReactNode; date: Date | string; unread?: boolean; children?: ReactNode; chevron?: boolean }) {
  const time = new Date(date);
  return <div className={`flex items-start gap-3 px-3 py-4 transition-colors sm:px-4 ${unread ? "bg-primary/[0.05]" : ""}`}>
    <NoticeIcon tone={tone} />
    <div className="min-w-0 flex-1 space-y-1">
      <div className="flex items-start justify-between gap-2">
        <div className={`min-w-0 break-words text-sm ${unread ? "font-bold" : "font-semibold"}`}>{title}</div>
        <time dateTime={time.toISOString()} className="shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">{new Intl.DateTimeFormat("pt-BR", { timeZone: DEFAULT_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(time)}</time>
      </div>
      {description && <div className="break-words text-sm leading-relaxed text-muted-foreground">{description}</div>}
      {unread && <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary"><span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />Não lida</span>}
      {children}
    </div>
    {chevron && <ChevronRight aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />}
  </div>;
}

export function NoticeEmpty({ title = "Tudo em dia", description = "Nenhuma notificação nesta seleção." }: { title?: string; description?: string }) {
  return <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center"><span className="flex size-12 items-center justify-center rounded-full bg-muted"><Bell aria-hidden="true" className="size-6 text-muted-foreground" /></span><p className="font-semibold">{title}</p><p className="max-w-sm text-sm text-muted-foreground">{description}</p></div>;
}
