"use client";
import { Check } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ControlButton } from "@/components/ui/controls";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { INVITATION_TEMPLATE_CATALOG, OCCASION_CATALOG, designForTemplate, studioCatalogGroup, DEFAULT_INVITATION_DESIGN, type InvitationTemplateId } from "@/lib/invitation-design";

function TemplateThumbnail({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = frame.current, content = sheet.current;
    if (!viewport || !content) return;
    const fit = () => {
      const width = content.offsetWidth, height = content.offsetHeight;
      if (width && height) content.style.setProperty("--studio-thumb-scale",
        String(Math.min(viewport.clientWidth / width, viewport.clientHeight / height)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport); observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return <div ref={frame} className="studio-template-thumbnail" aria-hidden="true">
    <div ref={sheet} className="studio-template-sheet">{children}</div>
  </div>;
}

export function TemplateGallery({
  templates,
  groupByCategory = false,
  selected,
  onSelect,
}: {
  templates: typeof INVITATION_TEMPLATE_CATALOG;
  groupByCategory?: boolean;
  selected: InvitationTemplateId | null;
  onSelect: (id: InvitationTemplateId) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = new Map<string, typeof templates>();
  for (const item of templates) {
    const category = item.theme ? (groupByCategory ? `${studioCatalogGroup(item)} · ${item.theme}` : item.theme) : groupByCategory ? studioCatalogGroup(item) : "Modelos";
    const group = groups.get(category) ?? [];
    group.push(item);
    groups.set(category, group);
  }
  const pageSize = 4;
  if (!templates.length) return <p className="rounded-xl border border-app-line p-4 text-sm text-app-ink-muted">Nenhum modelo nesta categoria.</p>;
  return (
    <div className="space-y-6">
      {[...groups].map(([category, items]) => {
        const showAll = Boolean(expanded[category]);
        const initial = items.slice(0, pageSize);
        const selectedItem = items.find(item => item.id === selected);
        const visible = showAll ? items : selectedItem && !initial.includes(selectedItem) ? [...initial.slice(0, pageSize - 1), selectedItem] : initial;
        return <section key={category} aria-label={category} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{category} <span className="font-normal text-app-ink-muted">· {items.length}</span></h2>
            {items.length > pageSize && <ControlButton type="button" aria-expanded={showAll} onClick={() => setExpanded(old => ({ ...old, [category]: !showAll }))} className="rounded-lg border border-app-line px-3 py-1.5 text-xs font-semibold">{showAll ? "Ver menos" : "Ver todos"}</ControlButton>}
          </div>
          <div className="studio-template-grid">
      {visible.map((item) => {
        const active = selected === item.id;
        const example = (OCCASION_CATALOG.find(occasion => occasion.id === item.occasion) ?? OCCASION_CATALOG[0]);
        const spiderMan = item.id === "spider-man-aventura";
        const themedChild = item.theme === "Galinha Pintadinha" || spiderMan;
        return (
          <article className="studio-template-card" data-selected={active ? "true" : undefined} key={item.id}>
            <ControlButton
              aria-pressed={active}
              className="studio-template-card__select"
              onClick={() => onSelect(item.id)}
              type="button"
            >
              <TemplateThumbnail><InvitationAppearance
                design={{ ...designForTemplate(DEFAULT_INVITATION_DESIGN, item.id), subtitle: themedChild ? "" : example.label, ...(themedChild ? { ageValue: spiderMan ? 6 : item.id === "galinha-pintadinha-quintal" ? 1 : 2, ageUnit: "years" as const } : {}), message: spiderMan ? "Venha comemorar comigo esse dia especial!" : themedChild ? "Venha brincar e festejar com a turma!" : example.example.message, dateDisplay: "date" }}
                event={{ eventName: spiderMan ? "Gabriel" : themedChild ? "Valentina" : item.occasion === "casamento" ? "Lia & Caio" : example.example.title, dateOfEvent: example.example.date, timeOfEvent: example.example.time, addressOfEvent: example.example.venue, city: "Brasília", state: "DF" }}
                catalogThumbnail
              /></TemplateThumbnail>
              <div className="studio-template-meta flex items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <strong className="block text-sm">{item.label}</strong>
                  <span className="mt-0.5 block text-xs text-app-ink-muted">
                    {item.theme ?? OCCASION_CATALOG.find(({ id }) => id === item.occasion)?.label}
                  </span>
                </div>
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full border ${active ? "border-app-brand bg-app-brand text-app-brand-fg" : "border-app-line bg-app-surface"}`}
                  aria-hidden="true"
                >
                  {active && <Check className="size-3.5" />}
                </span>
              </div>
            </ControlButton>
          </article>
        );
      })}
          </div>
        </section>;
      })}
    </div>
  );
}
