"use client";
import { Check } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { ControlButton } from "@/components/ui/controls";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { INVITATION_TEMPLATE_CATALOG, OCCASION_CATALOG, designForTemplate, type InvitationDesign, type InvitationTemplateId } from "@/lib/invitation-design";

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
  selected,
  design,
  event,
  onSelect,
}: {
  templates: typeof INVITATION_TEMPLATE_CATALOG;
  selected: InvitationTemplateId | null;
  design: InvitationDesign;
  event: {
    eventName: string;
    dateOfEvent: string;
    timeOfEvent: string;
    addressOfEvent: string;
    city: string;
    state: string;
    image?: string;
  };
  onSelect: (id: InvitationTemplateId) => void;
}) {
  return (
    <div className="studio-template-grid">
      {templates.map((item) => {
        const active = selected === item.id;
        return (
          <article className="studio-template-card" data-selected={active ? "true" : undefined} key={item.id}>
            <ControlButton
              aria-pressed={active}
              className="studio-template-card__select"
              onClick={() => onSelect(item.id)}
              type="button"
            >
              <TemplateThumbnail><InvitationAppearance
                design={designForTemplate(design, item.id)}
                event={{ ...event, image: undefined }}
                compact
              /></TemplateThumbnail>
              <div className="studio-template-meta flex items-center justify-between gap-2 px-1">
                <div className="min-w-0">
                  <strong className="block text-sm">{item.label}</strong>
                  <span className="mt-0.5 block text-xs text-app-ink-muted">
                    {OCCASION_CATALOG.find(({ id }) => id === item.occasion)?.label}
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
  );
}
