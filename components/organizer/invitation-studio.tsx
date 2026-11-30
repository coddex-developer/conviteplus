"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Check,
  CircleAlert,
  Eye,
  ImagePlus,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { InvitationView } from "@/components/invitation-view";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import {
  DEFAULT_INVITATION_DESIGN,
  INVITATION_EFFECTS,
  INVITATION_ORNAMENTS,
  INVITATION_PALETTES,
  INVITATION_TEMPLATE_CATALOG,
  OCCASION_CATALOG,
  designForTemplate,
  getInvitationTemplate,
  invitationContrastRatio,
  invitationDesignForClient,
  type InvitationDesign,
  type InvitationEffect,
  type InvitationOccasion,
  type InvitationTemplateId,
} from "@/lib/invitation-design";

const steps = ["Começar", "Detalhes", "Personalizar", "Revisar"] as const;
const effectLabels: Record<InvitationEffect, string> = {
  none: "Sem efeito",
  confetti: "Confetes",
  hearts: "Corações",
  petals: "Pétalas",
  stars: "Estrelas",
  fireworks: "Fogos animados",
  reveal: "Suspense de chá revelação",
};
const ornamentLabels = { none: "Nenhum", leaves: "Folhas", flowers: "Flores" } as const;

type Draft = {
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  image: string;
  locationUrl: string;
  attentionMessage: string;
  allowCompanions: boolean;
  maxCompanionsPerGuest: number | null;
  allowRsvpChanges: boolean;
  allowOpenList: boolean;
  rsvpDeadline: string;
  companionPolicy: "family" | "anyone" | "custom" | "none";
  companionNotice: string;
  design: InvitationDesign;
  gifts: { name: string; description: string; quantity: number; url: string; image: string }[];
};

const emptyDraft: Draft = {
  eventName: "",
  dateOfEvent: "",
  timeOfEvent: "",
  addressOfEvent: "",
  city: "",
  state: "SP",
  image: "",
  locationUrl: "",
  attentionMessage: "",
  allowCompanions: false,
  maxCompanionsPerGuest: null,
  allowRsvpChanges: true,
  allowOpenList: true,
  rsvpDeadline: "",
  companionPolicy: "anyone",
  companionNotice: "",
  design: DEFAULT_INVITATION_DESIGN,
  gifts: [],
};

const detailFields = [
  ["dateOfEvent", "Data", "date"],
  ["timeOfEvent", "Horário", "time"],
  ["addressOfEvent", "Endereço", "text"],
  ["city", "Cidade", "text"],
  ["state", "Estado", "text"],
] as const;

function inputId(field: string) {
  return `invitation-studio-${field}`;
}

function TemplateCarousel({
  templates,
  selected,
  design,
  event,
  onSelect,
  label,
}: {
  templates: typeof INVITATION_TEMPLATE_CATALOG;
  selected: InvitationTemplateId;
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
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  function scroll(direction: -1 | 1) {
    const container = containerRef.current;
    if (!container) return;
    const firstCard = container.querySelector<HTMLElement>("[data-template-card]");
    container.scrollBy({
      left: direction * ((firstCard?.offsetWidth ?? 280) + 12),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  return (
    <div className="relative min-w-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-app-ink-muted">{label}</p>
        <div className="flex gap-1">
          <Button type="button" size="icon" variant="outline" className="size-9 rounded-full" aria-label="Modelo anterior" onClick={() => scroll(-1)}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button type="button" size="icon" variant="outline" className="size-9 rounded-full" aria-label="Próximo modelo" onClick={() => scroll(1)}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <div
        ref={containerRef}
        className="cp-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-3 touch-pan-x"
        aria-label={label}
      >
        {templates.map((item, index) => {
          const active = selected === item.id;
          return (
            <button
              key={item.id}
              data-template-card
              type="button"
              aria-pressed={active}
              aria-label={`${item.label}, modelo ${index + 1} de ${templates.length}`}
              className={`w-[78vw] max-w-[18rem] shrink-0 snap-start select-none rounded-[1.25rem] border bg-app-surface p-2 text-left transition sm:w-[17rem] ${active ? "border-app-brand bg-app-brand-soft/50 ring-2 ring-app-brand/15" : "border-app-line hover:border-app-brand/40"}`}
              onPointerDown={(pointer) => {
                pointerStart.current = { x: pointer.clientX, y: pointer.clientY, moved: false };
              }}
              onPointerMove={(pointer) => {
                if (!pointerStart.current) return;
                if (Math.hypot(pointer.clientX - pointerStart.current.x, pointer.clientY - pointerStart.current.y) > 8) {
                  pointerStart.current.moved = true;
                }
              }}
              onPointerCancel={() => {
                pointerStart.current = null;
              }}
              onClick={(click) => {
                const moved = pointerStart.current?.moved;
                pointerStart.current = null;
                if (moved) {
                  click.preventDefault();
                  return;
                }
                onSelect(item.id);
              }}
            >
              <InvitationAppearance design={designForTemplate(design, item.id)} event={event} compact />
              <div className="flex items-center justify-between gap-2 px-1 pt-3">
                <div className="min-w-0">
                  <strong className="block truncate text-sm">{item.label}</strong>
                  <span className="mt-0.5 block text-xs text-app-ink-muted">
                    {OCCASION_CATALOG.find(({ id }) => id === item.occasion)?.label}
                  </span>
                </div>
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full border ${active ? "border-app-brand bg-app-brand text-white" : "border-app-line bg-app-surface"}`}
                  aria-hidden="true"
                >
                  {active ? <Check className="size-3.5" /> : index + 1}
                </span>
              </div>
              <div className="mt-2 flex overflow-hidden rounded-full px-1" aria-hidden="true">
                {Object.values(INVITATION_PALETTES[item.palette]).map((color) => (
                  <span key={color} className="h-1.5 flex-1" style={{ backgroundColor: color }} />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

async function uploadCover(file: File, onProgress: (value: number) => void) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
  }
  if (file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error("A imagem deve ter no máximo 5 MB.");
  }
  const signatureResponse = await fetch("/api/organizador/uploads/image", {
    method: "POST",
    cache: "no-store",
  });
  const signature = await signatureResponse.json() as {
    cloudName?: string; apiKey?: string; timestamp?: number; folder?: string;
    publicId?: string; signature?: string; message?: string;
  };
  if (!signatureResponse.ok || !signature.cloudName || !signature.apiKey ||
    !signature.timestamp || !signature.folder || !signature.publicId || !signature.signature) {
    throw new Error(signature.message ?? "Não foi possível preparar o envio.");
  }
  const body = new FormData();
  body.set("file", file);
  body.set("api_key", signature.apiKey);
  body.set("timestamp", String(signature.timestamp));
  body.set("folder", signature.folder);
  body.set("public_id", signature.publicId);
  body.set("signature", signature.signature);

  const uploaded = await new Promise<{ secure_url?: string; resource_type?: string; error?: { message?: string } }>(
    (resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName!)}/image/upload`);
      request.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
      };
      request.onerror = () => reject(new Error("A conexão caiu durante o envio. Tente novamente."));
      request.onload = () => {
        try { resolve(JSON.parse(request.responseText)); }
        catch { reject(new Error("O serviço de imagens devolveu uma resposta inválida.")); }
      };
      request.send(body);
    },
  );
  if (uploaded.resource_type !== "image" || !uploaded.secure_url?.startsWith("https://res.cloudinary.com/")) {
    throw new Error(uploaded.error?.message ?? "Não foi possível enviar a imagem.");
  }
  onProgress(100);
  return uploaded.secure_url;
}

export function InvitationStudio({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const storageKey = `conviteplus:invitation-draft:${organizationId}`;
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<"saving" | "saved" | "error">("saved");
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [effectRun, setEffectRun] = useState(0);
  const [savedTemplates, setSavedTemplates] = useState<{ id: string; name: string; design: InvitationDesign }[]>([]);

  const occasion = OCCASION_CATALOG.find(({ id }) => id === draft.design.occasion) ?? OCCASION_CATALOG[0];
  const template = getInvitationTemplate(draft.design.template);
  const recommended = useMemo(
    () => INVITATION_TEMPLATE_CATALOG.filter(({ occasion: value }) => value === draft.design.occasion),
    [draft.design.occasion],
  );
  const previewEvent = {
    _id: "draft",
    eventName: draft.eventName || occasion.example.title,
    dateOfEvent: draft.dateOfEvent || occasion.example.date,
    timeOfEvent: draft.timeOfEvent || occasion.example.time,
    addressOfEvent: draft.addressOfEvent || "Rua do Jardim, 120",
    city: draft.city || "São Paulo",
    state: draft.state || "SP",
    image: draft.image || template.photo,
    locationUrl: draft.locationUrl,
    invitationDesign: {
      ...draft.design,
      subtitle: draft.design.subtitle || occasion.label.toUpperCase(),
      message: draft.design.message || occasion.example.message,
      attentionMessage: draft.attentionMessage,
    },
    allowCompanions: draft.allowCompanions,
    maxCompanionsPerGuest: draft.allowCompanions ? draft.maxCompanionsPerGuest : null,
    allowOpenList: draft.allowOpenList,
    allowRsvpChanges: draft.allowRsvpChanges,
    companionPolicy: draft.companionPolicy,
    companionNotice: draft.companionNotice,
    rsvpDeadline: draft.rsvpDeadline || null,
    previewGifts: draft.gifts,
  };
  const contrast = invitationContrastRatio(draft.design.colors.text, draft.design.colors.card);
  const missing = [
    !draft.eventName.trim() && "Nome do evento",
    !draft.dateOfEvent && "Data",
    !draft.timeOfEvent && "Horário",
    !draft.addressOfEvent.trim() && "Endereço",
    !draft.city.trim() && "Cidade",
  ].filter(Boolean) as string[];

  useEffect(() => {
    document.body.classList.add("invitation-studio-open");
    return () => document.body.classList.remove("invitation-studio-open");
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as {
          draft?: Draft; step?: number; furthestStep?: number;
        } | null;
        const design = invitationDesignForClient(saved?.draft?.design);
        if (saved?.draft && design) {
          setDraft({ ...emptyDraft, ...saved.draft, design });
          const restoredStep = Number.isInteger(saved.step) ? Math.min(Math.max(saved.step ?? 0, 0), 3) : 0;
          setStep(restoredStep);
          setFurthestStep(Math.max(restoredStep, Math.min(saved.furthestStep ?? 0, 3)));
        }
      } catch {
        setSaveState("error");
      } finally {
        setReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [storageKey]);

  useEffect(() => {
    let active = true;
    fetch("/api/organizador/modelos", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json() as { templates?: { id: string; name: string; design: unknown }[] };
        if (!active || !data.templates) return;
        setSavedTemplates(data.templates.flatMap((item) => {
          const design = invitationDesignForClient(item.design);
          return design ? [{ ...item, design }] : [];
        }));
      })
      .catch((error) => console.error("Não foi possível carregar os modelos salvos:", error));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify({ draft, step, furthestStep }));
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, step, furthestStep, ready, storageKey]);

  function update(next: Partial<Draft>) {
    setSaveState("saving");
    setDraft((current) => ({ ...current, ...next }));
  }

  function selectOccasion(value: InvitationOccasion) {
    const nextTemplate = INVITATION_TEMPLATE_CATALOG.find(({ occasion }) => occasion === value)
      ?? INVITATION_TEMPLATE_CATALOG[0];
    update({ design: { ...designForTemplate(draft.design, nextTemplate.id), occasion: value } });
  }

  function selectTemplate(value: InvitationTemplateId) {
    update({ design: designForTemplate(draft.design, value) });
  }

  function fillExample() {
    update({
      eventName: draft.eventName || occasion.example.title,
      dateOfEvent: draft.dateOfEvent || occasion.example.date,
      timeOfEvent: draft.timeOfEvent || occasion.example.time,
      addressOfEvent: draft.addressOfEvent || "Rua do Jardim, 120",
      city: draft.city || "São Paulo",
      design: {
        ...draft.design,
        subtitle: draft.design.subtitle || "Você é nosso convidado",
        message: draft.design.message || occasion.example.message,
      },
    });
  }

  function addQuestion() {
    if (draft.design.questions.length >= 5) return;
    update({
      design: {
        ...draft.design,
        questions: [
          ...draft.design.questions,
          { id: crypto.randomUUID(), prompt: "Sua pergunta", type: "text", options: [], required: false },
        ],
      },
    });
  }

  async function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const image = await uploadCover(file, setUploadProgress);
      update({ image });
      toast.success("Foto adicionada ao convite.");
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Não foi possível enviar a foto.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  function goTo(nextStep: number) {
    setError("");
    setSaveState("saving");
    setStep(nextStep);
    setFurthestStep((current) => Math.max(current, nextStep));
  }

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (step < 3) {
      if (step === 0 && !draft.eventName.trim()) {
        setError("Informe o nome do evento para continuar.");
        return;
      }
      goTo(step + 1);
      return;
    }
    if (missing.length) {
      setError(`Complete: ${missing.join(", ")}.`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/organizador/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: draft.eventName,
          dateOfEvent: draft.dateOfEvent,
          timeOfEvent: draft.timeOfEvent,
          addressOfEvent: draft.addressOfEvent,
          city: draft.city,
          state: draft.state,
          image: draft.image || template.photo,
          locationUrl: draft.locationUrl,
          allowCompanions: draft.allowCompanions,
          maxCompanionsPerGuest: draft.allowCompanions ? draft.maxCompanionsPerGuest : null,
          allowRsvpChanges: draft.allowRsvpChanges,
          allowOpenList: draft.allowOpenList,
          companionPolicy: draft.allowCompanions ? draft.companionPolicy : "none",
          companionNotice: draft.allowCompanions ? draft.companionNotice : "",
          rsvpDeadline: draft.rsvpDeadline ? new Date(draft.rsvpDeadline).toISOString() : null,
          design: { ...draft.design, attentionMessage: draft.attentionMessage },
          gifts: draft.gifts,
        }),
      });
      if (response.status === 401) {
        router.replace("/entrar");
        return;
      }
      const result = await response.json() as { event?: { _id: string }; message?: string; issues?: { message: string }[] };
      if (!response.ok || !result.event?._id) {
        throw new Error(result.message ?? result.issues?.[0]?.message ?? "Não foi possível salvar o convite.");
      }
      localStorage.removeItem(storageKey);
      router.replace(`/organizador/eventos/${result.event._id}`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o convite.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-[1520px] pb-8">
      <header className="sticky top-0 z-30 -mx-4 flex min-h-16 items-center justify-between gap-3 border-b border-app-line bg-app-canvas/95 px-4 py-2 backdrop-blur lg:top-3 lg:mx-0 lg:rounded-t-[1.5rem] lg:border lg:px-5">
        <Link href="/organizador/eventos" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-app-brand-ink">
          <ArrowLeft aria-hidden="true" className="size-4" /> Meus eventos
        </Link>
        <span className={`text-xs font-medium ${saveState === "error" ? "text-app-danger-ink" : "text-app-ink-muted"}`}>
          {saveState === "saving" ? "Salvando…" : saveState === "saved" ? "Rascunho salvo" : "Não foi possível salvar no navegador"}
        </span>
      </header>

      <ol aria-label="Etapas da criação" className="grid grid-cols-4 border-b border-app-line bg-app-surface px-2 py-3 lg:rounded-b-[1.5rem]">
        {steps.map((label, index) => {
          const current = index === step;
          const completed = index < furthestStep && !current;
          return (
            <li key={label} className="relative text-center">
              {index < steps.length - 1 && (
                <span aria-hidden="true" className={`absolute left-1/2 top-4 h-0.5 w-full ${index < furthestStep ? "bg-app-brand" : "bg-app-line"}`} />
              )}
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                disabled={!ready || saving || index > furthestStep}
                onClick={() => goTo(index)}
                className="relative inline-flex min-h-14 min-w-14 flex-col items-center gap-1 px-1 text-[11px] font-medium"
              >
                <span className={`grid size-8 place-items-center rounded-full border text-xs font-bold ${current ? "border-app-brand bg-app-brand text-app-brand-fg" : completed ? "border-app-brand bg-app-brand-soft text-app-brand-ink" : "border-app-line bg-app-surface"}`}>
                  {completed ? <Check aria-hidden="true" className="size-4" /> : index + 1}
                </span>
                {label}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="my-3 flex items-center justify-end gap-1 lg:hidden">
        <Button type="button" variant={!preview ? "default" : "outline"} onClick={() => setPreview(false)}><Pencil />Editar</Button>
        <Button type="button" variant={preview ? "default" : "outline"} onClick={() => setPreview(true)}><Eye />Prévia</Button>
      </div>

      <div className={`grid items-start gap-5 py-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)] ${preview ? "max-lg:grid-cols-1" : ""}`}>
        <form onSubmit={submit} className={`${preview ? "hidden lg:block" : ""}`}>
          <fieldset disabled={!ready || saving} className="space-y-6 rounded-[1.5rem] border border-app-line bg-app-surface p-5 shadow-app-xs sm:p-7">
            {step === 0 && (
              <>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-app-brand-ink">Começar</p>
                  <h1 className="mt-2 font-heading text-3xl font-semibold text-[#59233c]">Qual é a ocasião?</h1>
                  <p className="mt-2 text-sm leading-6 text-app-ink-muted">Escolha o tipo de celebração. Você pode trocar o modelo depois sem perder seus dados.</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {OCCASION_CATALOG.map(({ id, label }) => (
                    <button key={id} type="button" aria-pressed={draft.design.occasion === id} onClick={() => selectOccasion(id)}
                      className={`min-h-14 rounded-[1rem] border px-3 text-left text-sm font-semibold ${draft.design.occasion === id ? "border-app-brand bg-app-brand-soft text-app-brand-ink" : "border-app-line hover:border-app-brand/40"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <Field htmlFor={inputId("eventName")} label="Nome do evento" hint="Ex.: Lia e Caio, Bia faz 30 ou Chá da Helena" required>
                  <Input id={inputId("eventName")} maxLength={120} required value={draft.eventName} onChange={(event) => update({ eventName: event.target.value })} placeholder={occasion.example.title} />
                </Field>
                <div>
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold">Modelos recomendados</h2>
                      <p className="mt-1 text-xs text-app-ink-muted">A foto e os textos continuam quando você experimenta outro modelo.</p>
                    </div>
                    <Button type="button" size="sm" variant="ghost" onClick={fillExample}>Usar exemplo</Button>
                  </div>
                  <TemplateCarousel
                    templates={recommended}
                    selected={draft.design.template}
                    design={draft.design}
                    event={previewEvent}
                    onSelect={selectTemplate}
                    label={`${recommended.length} modelos recomendados`}
                  />
                  <details className="mt-4">
                    <summary className="cursor-pointer rounded-full border border-app-line bg-app-surface-muted/50 px-4 py-3 text-center text-sm font-semibold">Explorar todos os 20 modelos</summary>
                    <div className="mt-3 rounded-[1.25rem] border border-app-line bg-app-surface-muted/30 p-3">
                      <TemplateCarousel
                        templates={INVITATION_TEMPLATE_CATALOG}
                        selected={draft.design.template}
                        design={draft.design}
                        event={previewEvent}
                        onSelect={selectTemplate}
                        label="Deslize para explorar os 20 modelos"
                      />
                    </div>
                  </details>
                </div>
                {savedTemplates.length > 0 && (
                  <div className="space-y-3 rounded-[1.25rem] border border-app-line bg-app-surface-muted/40 p-4">
                    <h2 className="text-sm font-semibold">Meus modelos salvos</h2>
                    <p className="text-xs text-app-ink-muted">Reutiliza somente visual, textos e perguntas. O novo evento continua vazio e gratuito.</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {savedTemplates.map((item) => (
                        <button key={item.id} type="button" className="rounded-xl border border-app-line bg-app-surface p-3 text-left"
                          onClick={() => {
                            update({ design: item.design });
                            toast.success(`Modelo “${item.name}” aplicado.`);
                          }}>
                          <strong className="block text-sm">{item.name}</strong>
                          <span className="mt-1 block text-xs text-app-ink-muted">{getInvitationTemplate(item.design.template).label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 1 && (
              <>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-app-brand-ink">Detalhes</p>
                  <h1 className="mt-2 font-heading text-3xl font-semibold text-[#59233c]">Quando e onde será?</h1>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {detailFields.map(([field, label, type]) => (
                    <Field key={field} htmlFor={inputId(field)} label={label} required>
                      <Input id={inputId(field)} type={type} required maxLength={160} value={draft[field]} onChange={(event) => update({ [field]: event.target.value })} />
                    </Field>
                  ))}
                </div>
                <Field htmlFor={inputId("locationUrl")} label="Link do Google Maps" hint="Opcional. Adiciona o botão “Como chegar”.">
                  <Input id={inputId("locationUrl")} type="url" value={draft.locationUrl} onChange={(event) => update({ locationUrl: event.target.value })} />
                </Field>
                <Field htmlFor={inputId("attentionMessage")} label="Mensagem de atenção" hint="Traje, entrada, estacionamento ou outra orientação.">
                  <Textarea id={inputId("attentionMessage")} maxLength={500} value={draft.attentionMessage} onChange={(event) => update({ attentionMessage: event.target.value })} />
                </Field>
                <div className="space-y-3 rounded-[1.25rem] border border-app-line bg-app-surface-muted/40 p-4">
                  <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
                    Permitir acompanhantes
                    <input type="checkbox" checked={draft.allowCompanions} onChange={(event) => update({ allowCompanions: event.target.checked })} />
                  </label>
                  {draft.allowCompanions && (
                    <>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field htmlFor={inputId("companionLimit")} label="Limite por convidado">
                          <Input id={inputId("companionLimit")} type="number" min={0} max={100} value={draft.maxCompanionsPerGuest ?? ""}
                            onChange={(event) => update({ maxCompanionsPerGuest: event.target.value === "" ? null : Number(event.target.value) })} />
                        </Field>
                        <Field htmlFor={inputId("companionPolicy")} label="Quem pode acompanhar">
                          <Select id={inputId("companionPolicy")} value={draft.companionPolicy} onChange={(event) => update({ companionPolicy: event.target.value as Draft["companionPolicy"] })}>
                            <option value="anyone">Qualquer pessoa</option><option value="family">Família</option><option value="custom">Aviso personalizado</option><option value="none">Sem aviso</option>
                          </Select>
                        </Field>
                      </div>
                      <Field htmlFor={inputId("companionNotice")} label="Aviso sobre acompanhantes">
                        <Textarea id={inputId("companionNotice")} maxLength={2000} value={draft.companionNotice} onChange={(event) => update({ companionNotice: event.target.value })} />
                      </Field>
                    </>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex min-h-12 items-center gap-3 rounded-[1rem] border border-app-line px-4 text-sm">
                    <input type="checkbox" checked={draft.allowRsvpChanges} onChange={(event) => update({ allowRsvpChanges: event.target.checked })} /> Permitir alterar a resposta
                  </label>
                  <label className="flex min-h-12 items-center gap-3 rounded-[1rem] border border-app-line px-4 text-sm">
                    <input type="checkbox" checked={draft.allowOpenList} onChange={(event) => update({ allowOpenList: event.target.checked })} /> Receber pedidos na lista aberta
                  </label>
                  <label className="flex min-h-12 items-center gap-3 rounded-[1rem] border border-app-line px-4 text-sm">
                    <input type="checkbox" checked={draft.design.giftsEnabled} onChange={(event) => update({ design: { ...draft.design, giftsEnabled: event.target.checked } })} /> Exibir lista de presentes
                  </label>
                </div>
                {draft.design.giftsEnabled && (
                  <div className="space-y-3 rounded-[1.25rem] border border-app-line p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold">Presentes do rascunho</h2>
                        <p className="text-xs text-app-ink-muted">A ordem abaixo é a ordem exibida no convite.</p>
                      </div>
                      <Button type="button" variant="outline" disabled={draft.gifts.length >= 100}
                        onClick={() => update({ gifts: [...draft.gifts, { name: "Livro infantil", description: "Para crianças de até dois anos", quantity: 1, url: "", image: "" }] })}>Adicionar presente</Button>
                    </div>
                    {draft.gifts.map((gift, index) => (
                      <div key={`${index}-${gift.name}`} className="grid gap-3 rounded-[1rem] border border-app-line bg-app-surface-muted/40 p-3 sm:grid-cols-2">
                        <Field htmlFor={inputId(`gift-name-${index}`)} label={`Presente ${index + 1}`}>
                          <Input id={inputId(`gift-name-${index}`)} maxLength={100} value={gift.name}
                            onChange={(event) => update({ gifts: draft.gifts.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) })} />
                        </Field>
                        <Field htmlFor={inputId(`gift-quantity-${index}`)} label="Quantidade">
                          <Input id={inputId(`gift-quantity-${index}`)} type="number" min={1} max={100} value={gift.quantity}
                            onChange={(event) => update({ gifts: draft.gifts.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item) })} />
                        </Field>
                        <Field htmlFor={inputId(`gift-description-${index}`)} label="Descrição" className="sm:col-span-2">
                          <Input id={inputId(`gift-description-${index}`)} maxLength={300} value={gift.description}
                            onChange={(event) => update({ gifts: draft.gifts.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item) })} />
                        </Field>
                        <div className="flex flex-wrap gap-2 sm:col-span-2">
                          <Button type="button" size="sm" variant="outline" disabled={index === 0} onClick={() => {
                            const gifts = [...draft.gifts]; [gifts[index - 1], gifts[index]] = [gifts[index], gifts[index - 1]]; update({ gifts });
                          }}>Subir</Button>
                          <Button type="button" size="sm" variant="outline" disabled={index === draft.gifts.length - 1} onClick={() => {
                            const gifts = [...draft.gifts]; [gifts[index + 1], gifts[index]] = [gifts[index], gifts[index + 1]]; update({ gifts });
                          }}>Descer</Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => update({ gifts: draft.gifts.filter((_, itemIndex) => itemIndex !== index) })}>Remover</Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Field htmlFor={inputId("deadline")} label="Prazo para confirmar presença" hint="Opcional. Horário local do evento.">
                  <Input id={inputId("deadline")} type="datetime-local" value={draft.rsvpDeadline} onChange={(event) => update({ rsvpDeadline: event.target.value })} />
                </Field>
                <div className="space-y-3 rounded-[1.25rem] border border-app-line p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold">Perguntas do anfitrião</h2>
                      <p className="mt-1 text-xs text-app-ink-muted">Até 5 perguntas opcionais de texto ou escolha.</p>
                    </div>
                    <Button type="button" variant="outline" disabled={draft.design.questions.length >= 5} onClick={addQuestion}>Adicionar</Button>
                  </div>
                  {draft.design.questions.map((question, index) => (
                    <div key={question.id} className="grid gap-3 rounded-[1rem] border border-app-line bg-app-surface-muted/40 p-3 sm:grid-cols-[1fr_9rem_auto]">
                      <Field htmlFor={inputId(`question-${question.id}`)} label={`Pergunta ${index + 1}`}>
                        <Input id={inputId(`question-${question.id}`)} maxLength={160} value={question.prompt}
                          onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, prompt: event.target.value } : item) } })} />
                      </Field>
                      <Field htmlFor={inputId(`question-type-${question.id}`)} label="Resposta">
                        <Select id={inputId(`question-type-${question.id}`)} value={question.type}
                          onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, type: event.target.value as "text" | "choice", options: event.target.value === "choice" ? ["Sim", "Não"] : [] } : item) } })}>
                          <option value="text">Texto livre</option><option value="choice">Escolha</option>
                        </Select>
                      </Field>
                      <Button type="button" variant="ghost" size="icon" className="self-end" aria-label={`Remover pergunta ${index + 1}`}
                        onClick={() => update({ design: { ...draft.design, questions: draft.design.questions.filter(({ id }) => id !== question.id) } })}><Trash2 /></Button>
                      {question.type === "choice" && (
                        <Field htmlFor={inputId(`question-options-${question.id}`)} label="Opções, separadas por vírgula" className="sm:col-span-2">
                          <Input id={inputId(`question-options-${question.id}`)} value={question.options.join(", ")}
                            onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, options: event.target.value.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 6) } : item) } })} />
                        </Field>
                      )}
                      <label className="flex min-h-10 items-center gap-2 text-sm sm:col-span-3">
                        <input type="checkbox" checked={question.required}
                          onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, required: event.target.checked } : item) } })} /> Obrigatória
                      </label>
                    </div>
                  ))}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-app-brand-ink">Personalizar</p>
                  <h1 className="mt-2 font-heading text-3xl font-semibold text-[#59233c]">Deixe o convite com a sua cara</h1>
                </div>
                <Field htmlFor={inputId("subtitle")} label="Subtítulo">
                  <Input id={inputId("subtitle")} maxLength={120} value={draft.design.subtitle} onChange={(event) => update({ design: { ...draft.design, subtitle: event.target.value } })} />
                </Field>
                <Field htmlFor={inputId("message")} label="Mensagem">
                  <Textarea id={inputId("message")} maxLength={1200} value={draft.design.message} onChange={(event) => update({ design: { ...draft.design, message: event.target.value } })} />
                </Field>
                <div className="rounded-[1.25rem] border border-dashed border-app-brand/40 bg-app-brand-soft/40 p-4">
                  <input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold">Foto da capa</p>
                      <p className="mt-1 text-xs text-app-ink-muted">JPG, PNG ou WebP, até 5 MB. A proporção original é preservada.</p>
                    </div>
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                        {draft.image ? <ImagePlus /> : <Upload />}{draft.image ? "Trocar foto" : "Escolher foto"}
                      </Button>
                      {draft.image && <Button type="button" variant="ghost" size="icon" aria-label="Remover foto" onClick={() => update({ image: "" })}><Trash2 /></Button>}
                    </div>
                  </div>
                  {uploading && (
                    <div className="mt-3">
                      <div className="h-2 overflow-hidden rounded-full bg-app-line"><div className="h-full bg-app-brand transition-[width]" style={{ width: `${uploadProgress}%` }} /></div>
                      <p className="mt-1 text-xs text-app-ink-muted">Enviando foto · {uploadProgress}%</p>
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor={inputId("photoWidth")} className="flex items-center justify-between text-sm font-semibold">
                    Largura da foto <output>{draft.design.photoWidth}%</output>
                  </label>
                  <input id={inputId("photoWidth")} className="mt-2 w-full accent-app-brand" type="range" min={40} max={100} value={draft.design.photoWidth}
                    onChange={(event) => update({ design: { ...draft.design, photoWidth: Number(event.target.value) } })} />
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-medium">Enquadramento horizontal
                      <input aria-label="Enquadramento horizontal" className="mt-2 w-full accent-app-brand" type="range" min={0} max={100} value={draft.design.photoPositionX}
                        onChange={(event) => update({ design: { ...draft.design, photoPositionX: Number(event.target.value) } })} />
                    </label>
                    <label className="text-xs font-medium">Enquadramento vertical
                      <input aria-label="Enquadramento vertical" className="mt-2 w-full accent-app-brand" type="range" min={0} max={100} value={draft.design.photoPositionY}
                        onChange={(event) => update({ design: { ...draft.design, photoPositionY: Number(event.target.value) } })} />
                    </label>
                  </div>
                  <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
                    <input type="checkbox" checked={draft.design.curvedCover} onChange={(event) => update({ design: { ...draft.design, curvedCover: event.target.checked } })} /> Usar recorte curvo na capa
                  </label>
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold">Paletas prontas</h2>
                    <Button type="button" size="sm" variant="ghost" onClick={() => selectTemplate(draft.design.template)}><RotateCcw />Restaurar paleta</Button>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.entries(INVITATION_PALETTES).map(([name, colors]) => (
                      <button key={name} type="button" onClick={() => update({ design: { ...draft.design, colors: { ...colors } } })}
                        className="rounded-[1rem] border border-app-line p-2 text-left">
                        <span className="flex overflow-hidden rounded-full">
                          {Object.values(colors).map((color) => <span key={color} className="h-5 flex-1" style={{ backgroundColor: color }} />)}
                        </span>
                        <span className="mt-2 block text-xs font-semibold capitalize">{name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {(["background", "card", "text", "button"] as const).map((key) => (
                      <label key={key} className="text-xs font-medium capitalize">
                        {{ background: "Fundo", card: "Cartão", text: "Texto", button: "Botão" }[key]}
                        <input aria-label={`${key} do convite`} className="mt-2 h-11 w-full rounded-xl border border-app-line bg-app-surface p-1"
                          type="color" value={draft.design.colors[key]} onChange={(event) => update({ design: { ...draft.design, colors: { ...draft.design.colors, [key]: event.target.value } } })} />
                      </label>
                    ))}
                  </div>
                  <p className={`mt-3 flex items-center gap-2 text-xs ${contrast >= 4.5 ? "text-app-success-ink" : "text-app-danger-ink"}`}>
                    {contrast >= 4.5 ? <Check /> : <CircleAlert />} Contraste do texto {contrast.toFixed(1)}:1 · {contrast >= 4.5 ? "adequado" : "aumente o contraste"}
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field htmlFor={inputId("ornament")} label="Adornos">
                    <Select id={inputId("ornament")} value={draft.design.ornament} onChange={(event) => update({ design: { ...draft.design, ornament: event.target.value as InvitationDesign["ornament"] } })}>
                      {INVITATION_ORNAMENTS.map((value) => <option key={value} value={value}>{ornamentLabels[value]}</option>)}
                    </Select>
                  </Field>
                  <Field htmlFor={inputId("effect")} label="Efeito de confirmação">
                    <Select id={inputId("effect")} value={draft.design.effect} onChange={(event) => update({ design: { ...draft.design, effect: event.target.value as InvitationEffect } })}>
                      {INVITATION_EFFECTS.map((value) => <option key={value} value={value}>{effectLabels[value]}</option>)}
                    </Select>
                  </Field>
                </div>
                <Button type="button" variant="outline" onClick={() => setEffectRun((value) => value + 1)}><Sparkles />Experimentar efeito</Button>
              </>
            )}

            {step === 3 && (
              <>
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-app-brand-ink">Revisar</p>
                  <h1 className="mt-2 font-heading text-3xl font-semibold text-[#59233c]">Confira tudo antes de continuar</h1>
                </div>
                {missing.length ? (
                  <div role="alert" className="rounded-[1.25rem] border border-app-danger/30 bg-app-danger-soft p-4 text-sm text-app-danger-ink">
                    <p className="font-semibold">Ainda faltam informações obrigatórias:</p>
                    <ul className="mt-2 list-disc pl-5">{missing.map((item) => <li key={item}><button type="button" className="underline underline-offset-2" onClick={() => goTo(item === "Nome do evento" ? 0 : 1)}>{item}</button></li>)}</ul>
                  </div>
                ) : (
                  <div className="rounded-[1.25rem] border border-app-success/30 bg-app-success-soft p-4 text-sm text-app-success-ink">
                    Todas as informações obrigatórias estão preenchidas. O próximo passo é escolher a publicação pelo plano ou por crédito.
                  </div>
                )}
                <div className="grid gap-3 rounded-[1.25rem] border border-app-line p-4 text-sm sm:grid-cols-2">
                  <p><span className="block text-xs text-app-ink-muted">Ocasião</span><strong>{occasion.label}</strong></p>
                  <p><span className="block text-xs text-app-ink-muted">Modelo</span><strong>{template.label}</strong></p>
                  <p><span className="block text-xs text-app-ink-muted">Data e horário</span><strong>{draft.dateOfEvent || "Pendente"} · {draft.timeOfEvent || "Pendente"}</strong></p>
                  <p><span className="block text-xs text-app-ink-muted">Local</span><strong>{draft.addressOfEvent || "Pendente"} · {draft.city || "Pendente"}</strong></p>
                  <p><span className="block text-xs text-app-ink-muted">Acompanhantes</span><strong>{draft.allowCompanions ? `Até ${draft.maxCompanionsPerGuest ?? "sem limite"}` : "Não permitidos"}</strong></p>
                  <p><span className="block text-xs text-app-ink-muted">Presentes</span><strong>{draft.design.giftsEnabled ? "Seção ativada" : "Ocultos"}</strong></p>
                </div>
                <p className="text-sm leading-6 text-app-ink-muted">O convite será salvo como rascunho gratuito. Publicar é uma ação separada e só ocorrerá após você escolher o plano ou crédito no painel do evento.</p>
              </>
            )}

            {error && <p role="alert" className="rounded-xl bg-app-danger-soft px-4 py-3 text-sm text-app-danger-ink">{error}</p>}
            <div className="sticky bottom-0 z-20 -mx-5 flex items-center justify-between gap-3 border-t border-app-line bg-app-surface px-5 py-4 sm:-mx-7 sm:px-7 lg:static lg:mx-0 lg:rounded-[1rem] lg:border lg:bg-app-surface-muted/50 lg:p-3">
              {step > 0 ? <Button type="button" variant="outline" onClick={() => goTo(step - 1)}><ArrowLeft />Voltar</Button> : <span />}
              <Button type="submit" disabled={saving || uploading || !ready}>
                {saving ? "Salvando…" : step === 3 ? "Salvar rascunho" : "Continuar"}
                {step < 3 && <ArrowRight />}
              </Button>
            </div>
          </fieldset>
        </form>

        <aside className={`${preview ? "block" : "hidden lg:block"} min-w-0 lg:sticky lg:top-24`}>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-app-brand-ink">Mesmo convite para o organizador e o convidado</p>
              <h2 className="font-heading text-xl font-semibold">Prévia do convidado</h2>
            </div>
            <span className="rounded-full border border-app-line px-3 py-1 text-xs">Interações simuladas</span>
          </div>
          <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto rounded-[1.75rem] border border-app-line bg-white p-2 shadow-app-md cp-scrollbar">
            <InvitationView previewEvent={previewEvent} effectRun={effectRun} />
          </div>
        </aside>
      </div>
    </section>
  );
}
