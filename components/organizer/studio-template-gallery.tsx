"use client";
import { Check } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { INVITATION_TEMPLATE_CATALOG, OCCASION_CATALOG, designForTemplate, type InvitationDesign, type InvitationTemplateId } from "@/lib/invitation-design";

export function TemplateGallery({
  templates,
  selected,
  design,
  event,
  onSelect,
  onZoom,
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
  onZoom: (id: InvitationTemplateId) => void;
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
              <InvitationAppearance
                design={designForTemplate(design, item.id)}
                event={{ ...event, image: undefined }}
                compact
              />
              <div className="flex items-center justify-between gap-2 px-1 pt-3">
                <div className="min-w-0">
                  <strong className="block truncate text-sm">{item.label}</strong>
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
            <ControlButton className="studio-template-card__zoom" onClick={() => onZoom(item.id)} type="button">
              Ampliar modelo
            </ControlButton>
          </article>
        );
      })}
    </div>
  );
}
