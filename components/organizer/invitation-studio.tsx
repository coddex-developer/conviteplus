"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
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
import { PublicationPaywall } from "@/components/billing/publication-paywall";
import { StudioExtras } from "@/components/organizer/studio-extras";
import { StudioImageCrop } from "@/components/organizer/studio-image-crop";
import { isLocalCover, pendingCoverKey, readLocalCover, saveLocalCover, removeLocalCover, uploadStoredCover } from "@/lib/studio-local-cover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DEFAULT_INVITATION_DESIGN,
  INVITATION_EFFECTS,
  INVITATION_FONTS,
  INVITATION_FONT_OPTIONS,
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
import { DatePicker } from "@/components/ui/date-picker";
import { validateEventSchedule } from "@/lib/event-schedule";
import { dateStringInTimeZone, parseEventDateTime } from "@/lib/timezone";

const steps = ["Ocasião", "Modelo", "Evento", "Participação", "Imagens", "Visual", "Presentes", "Revisar"] as const;
const reviewStep = steps.length - 1;
const states = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const effectLabels: Record<InvitationEffect, string> = {
  none: "Sem efeito",
  confetti: "Confetes",
  hearts: "Corações",
  petals: "Pétalas",
  stars: "Estrelas",
  fireworks: "Fogos de artifício — lançamento e explosão",
  reveal: "Suspense de chá revelação",
  magic: "Brilho mágico",
  "premium-confetti": "Confete premium",
  "rising-hearts": "Corações ascendentes",
  "rising-petals": "Pétalas ascendentes",
};
const ornamentLabels = { none: "Nenhum", leaves: "Folhas", flowers: "Flores" } as const;
const occasionIcons: Partial<Record<InvitationOccasion, string>> = {
  casamento: "💍",
  aniversario: "🎂",
  "festa-infantil": "🎈",
  "quinze-anos": "✨",
  "cha-de-bebe": "🧸",
  "cha-revelacao": "🎁",
  formatura: "🎓",
  encontro: "🥂",
  outros: "🎉",
};

type Draft = {
  occasionSelected: boolean;
  templateSelected: boolean;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  image: string;
  localCoverPending?: boolean;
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
  gifts: {
    id?: string;
    name: string;
    description: string;
    quantity: number;
    url: string;
    image: string;
    reserved?: number;
    received?: number;
  }[];
};

export type InvitationStudioEvent = {
  id: string;
  invitationVersion: number;
  published: boolean;
  draft: Draft;
};

const emptyDraft: Draft = {
  occasionSelected: false,
  templateSelected: false,
  eventName: "",
  dateOfEvent: "",
  timeOfEvent: "",
  addressOfEvent: "",
  city: "",
  state: "",
  image: "",
  localCoverPending: false,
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



function inputId(field: string) {
  return `invitation-studio-${field}`;
}

function TemplateGallery({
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
            <button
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
                  className={`grid size-6 shrink-0 place-items-center rounded-full border ${active ? "border-app-brand bg-app-brand text-white" : "border-app-line bg-app-surface"}`}
                  aria-hidden="true"
                >
                  {active && <Check className="size-3.5" />}
                </span>
              </div>
            </button>
            <button className="studio-template-card__zoom" onClick={() => onZoom(item.id)} type="button">
              Ampliar modelo
            </button>
          </article>
        );
      })}
    </div>
  );
}



export function InvitationStudio({
  organizationId,
  initialEvent,
}: {
  organizationId: string;
  initialEvent?: InvitationStudioEvent;
}) {
  const router = useRouter();
  const editing = Boolean(initialEvent);
  const storageKey = `conviteplus:invitation-draft:${organizationId}:${initialEvent?.id ?? "new"}`;
  const imageStorageKey = initialEvent ? pendingCoverKey(initialEvent.id) : storageKey;
  const fileRef = useRef<HTMLInputElement>(null);
  const stepperRef = useRef<HTMLOListElement>(null);
  const [cropFile, setCropFile] = useState<File | string | null>(null);
  const cropOriginal = useRef<File | string | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [draft, setDraft] = useState<Draft>(
    () => initialEvent?.draft ?? emptyDraft,
  );
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(
    initialEvent ? reviewStep : 0,
  );
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<"saving" | "saved" | "error">("saved");
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [effectRun, setEffectRun] = useState(0);
  const [savedTemplates, setSavedTemplates] = useState<{ id: string; name: string; design: InvitationDesign }[]>([]);
  const [customizeTab, setCustomizeTab] = useState<"appearance" | "content">("appearance");
  const [catalogFilter, setCatalogFilter] = useState<"recommended" | "all">("recommended");
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop">("mobile");
  const [zoomedTemplate, setZoomedTemplate] = useState<InvitationTemplateId | null>(null);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [createdEventId, setCreatedEventId] = useState("");
  const [publishAfterCreation, setPublishAfterCreation] = useState(false);
  const today = dateStringInTimeZone();
  const currentTime = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  const originalSchedule = initialEvent?.draft
    ? {
        dateOfEvent: initialEvent.draft.dateOfEvent,
        timeOfEvent: initialEvent.draft.timeOfEvent,
        rsvpDeadline: initialEvent.draft.rsvpDeadline
          ? parseEventDateTime(
              initialEvent.draft.rsvpDeadline.slice(0, 10),
              initialEvent.draft.rsvpDeadline.slice(11, 16),
            )
          : null,
      }
    : undefined;

  const occasion = OCCASION_CATALOG.find(({ id }) => id === draft.design.occasion) ?? OCCASION_CATALOG[0];
  const template = getInvitationTemplate(draft.design.template);
  const recommended = useMemo(
    () => draft.design.occasion === "outros" ? INVITATION_TEMPLATE_CATALOG : INVITATION_TEMPLATE_CATALOG.filter(({ occasion: value }) => value === draft.design.occasion),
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
  const invalidGifts = draft.design.giftsEnabled && draft.gifts.some(gift => !gift.name.trim() || !Number.isInteger(gift.quantity) || gift.quantity < Math.max(1, (gift.reserved ?? 0) + (gift.received ?? 0)) || gift.quantity > 100);
  const detailMissing = [
    !draft.eventName.trim() && "Nome do evento",
    !draft.dateOfEvent && "Data",
    !draft.timeOfEvent && "Horário",
    !draft.addressOfEvent.trim() && "Endereço",
    !draft.city.trim() && "Cidade",
    !draft.state.trim() && "Estado",
  ].filter(Boolean) as string[];
  const missing = [
    !draft.occasionSelected && "Ocasião",
    ...detailMissing,
    !draft.templateSelected && "Modelo",
    draft.localCoverPending && !isLocalCover(draft.image) && "Imagem local",
  ].filter(Boolean) as string[];
  const incompleteDeadline = Boolean(
    draft.rsvpDeadline &&
    (!draft.rsvpDeadline.slice(0, 10) || !draft.rsvpDeadline.slice(11, 16)),
  );
  const scheduleDeadline = draft.rsvpDeadline
    ? parseEventDateTime(
        draft.rsvpDeadline.slice(0, 10),
        draft.rsvpDeadline.slice(11, 16),
      )?.toISOString() ?? draft.rsvpDeadline
    : null;
  const scheduleIssue = incompleteDeadline
    ? {
        field: "rsvpDeadline" as const,
        message: "Informe também o horário-limite de confirmação.",
      }
    : validateEventSchedule(
        {
          dateOfEvent: draft.dateOfEvent,
          timeOfEvent: draft.timeOfEvent,
          rsvpDeadline: scheduleDeadline,
        },
        { previous: originalSchedule },
      );

  useEffect(() => {
    document.body.classList.add("invitation-studio-open");
    return () => document.body.classList.remove("invitation-studio-open");
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as {
          draft?: Draft; step?: number; furthestStep?: number; invitationVersion?: number; flowVersion?: number;
        } | null;
        const design = invitationDesignForClient(saved?.draft?.design);
        const compatibleEdit = !initialEvent || saved?.invitationVersion === initialEvent.invitationVersion;
        const restored = saved?.draft && design && compatibleEdit
          ? { ...emptyDraft, ...saved.draft, occasionSelected: saved.draft.occasionSelected ?? true, templateSelected: saved.draft.templateSelected ?? true, design }
          : initialEvent?.draft ?? emptyDraft;
        const cover = restored.localCoverPending ? await readLocalCover(imageStorageKey) : undefined;
        if (!active) return;
        setDraft({ ...restored, ...(restored.localCoverPending ? { image: cover?.dataUrl ?? "" } : {}) });
        if (saved?.draft && design && compatibleEdit) {
          const migrate = (value: number) => saved.flowVersion === 2 ? value : ([0, 2, 1, 5, 7][value] ?? 0);
          const restoredStep = Math.min(Math.max(migrate(saved.step ?? 0), 0), reviewStep);
          setStep(restoredStep);
          setFurthestStep(Math.max(restoredStep, Math.min(saved.flowVersion === 2 ? migrate(saved.furthestStep ?? 0) : ([0, 2, 3, 6, 7][saved.furthestStep ?? 0] ?? 0), reviewStep)));
        }
      } catch {
        if (active) setSaveState("error");
      } finally {
        if (active) setReady(true);
      }
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [initialEvent, storageKey, imageStorageKey]);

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
        localStorage.setItem(storageKey, JSON.stringify({
          draft: { ...draft, image: draft.localCoverPending ? "" : draft.image },
          flowVersion: 2,
          step,
          furthestStep,
          invitationVersion: initialEvent?.invitationVersion ?? 0,
        }));
        setSaveState("saved");
      } catch {
        setSaveState("error");
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, step, furthestStep, ready, storageKey, initialEvent?.invitationVersion]);

  function update(next: Partial<Draft>) {
    setSaveState("saving");
    setDraft((current) => ({ ...current, ...next }));
  }

  function invalidateDeadlineIfNeeded(date: string, time: string) {
    if (!draft.rsvpDeadline || !date || !time) return "";
    const eventAt = parseEventDateTime(date, time);
    const deadlineAt = parseEventDateTime(
      draft.rsvpDeadline.slice(0, 10),
      draft.rsvpDeadline.slice(11, 16),
    );
    return eventAt && deadlineAt && deadlineAt.getTime() > eventAt.getTime()
      ? "clear"
      : "";
  }

  function updateEventDate(date: string) {
    const clearDeadline = invalidateDeadlineIfNeeded(date, draft.timeOfEvent);
    update({
      dateOfEvent: date,
      ...(clearDeadline ? { rsvpDeadline: "" } : {}),
    });
    if (clearDeadline) {
      toast.info("O prazo de confirmação foi removido porque ficou depois da nova data do evento.");
    }
  }

  function updateEventTime(time: string) {
    const clearDeadline = invalidateDeadlineIfNeeded(draft.dateOfEvent, time);
    update({
      timeOfEvent: time,
      ...(clearDeadline ? { rsvpDeadline: "" } : {}),
    });
    if (clearDeadline) {
      toast.info("O prazo de confirmação foi removido porque ficou depois do horário do evento.");
    }
  }

  function updateDeadlineDate(date: string) {
    if (!date) {
      update({ rsvpDeadline: "" });
      return;
    }
    const time = draft.rsvpDeadline.slice(11, 16) || draft.timeOfEvent || "18:00";
    update({ rsvpDeadline: `${date}T${time}` });
  }

  function updateDeadlineTime(time: string) {
    const date = draft.rsvpDeadline.slice(0, 10);
    if (date) update({ rsvpDeadline: `${date}T${time}` });
  }

  function selectOccasion(value: InvitationOccasion) {
    const nextTemplate = INVITATION_TEMPLATE_CATALOG.find(({ occasion }) => occasion === value)
      ?? INVITATION_TEMPLATE_CATALOG[0];
    update({
      occasionSelected: true,
      templateSelected: false,
      design: { ...designForTemplate(draft.design, nextTemplate.id), occasion: value },
    });
    setCatalogFilter(value === "outros" ? "all" : "recommended");
  }

  function selectTemplate(value: InvitationTemplateId) {
    update({
      templateSelected: true,
      design: {
        ...designForTemplate(draft.design, value),
        occasion: draft.design.occasion,
      },
    });
  }

  function fillExample() {
    update({
      eventName: draft.eventName || occasion.example.title,
      dateOfEvent: draft.dateOfEvent || occasion.example.date,
      timeOfEvent: draft.timeOfEvent || occasion.example.time,
      addressOfEvent: draft.addressOfEvent || "Rua do Jardim, 120",
      city: draft.city || "São Paulo",
      state: draft.state || "SP",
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

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Escolha uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (!file.size || file.size > 20 * 1024 * 1024) {
      toast.error("Escolha uma imagem de até 20 MB.");
      return;
    }
    setCropFile(file);
  }

  async function applyCrop(dataUrl: string) {
    if (!isLocalCover(dataUrl)) throw new Error("Não foi possível gerar o recorte.");
    await saveLocalCover(imageStorageKey, { dataUrl });
    cropOriginal.current = cropFile;
    const nextDraft = { ...draft, image: dataUrl, localCoverPending: true, design: { ...draft.design, photoPositionX: 50, photoPositionY: 50 } };
    update(nextDraft);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ draft: { ...nextDraft, image: "" }, flowVersion: 2, step, furthestStep, invitationVersion: initialEvent?.invitationVersion ?? 0 }));
    } catch { setSaveState("error"); }
    toast.success("Foto recortada e salva neste navegador.");
  }

  function chooseLibraryImage(image: string) {
    cropOriginal.current = null;
    update({ image, localCoverPending: false, design: { ...draft.design, photoPositionX: 50, photoPositionY: 50 } });
    setShowLibrary(false);
  }

  useEffect(() => {
    const list = stepperRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (list && current && list.scrollWidth > list.clientWidth) {
      const left = current.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft - (list.clientWidth - current.clientWidth) / 2;
      list.scrollTo({ left: Math.max(0, left), behavior: "auto" });
    }
  }, [step]);

  function goTo(nextStep: number) {
    setError("");
    setSaveState("saving");
    setStep(nextStep);
    setPreview(false);
    window.scrollTo({ top: 0, behavior: "instant" });
    setFurthestStep((current) => Math.max(current, nextStep));
  }

  async function submit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (step === 0 && !draft.occasionSelected) {
      setError("Escolha uma ocasião para continuar.");
      return;
    }
    if (step === 2 && detailMissing.length) {
      setError(`Complete: ${detailMissing.join(", ")}.`);
      return;
    }
    if (((step === 2 && scheduleIssue?.field !== "rsvpDeadline") || step === 3) && scheduleIssue) {
      setError(scheduleIssue.message);
      return;
    }
    if (step === 1 && !draft.templateSelected) {
      setError("Escolha um modelo para continuar.");
      return;
    }
    if (step === 4 && draft.localCoverPending && !isLocalCover(draft.image)) { setError("Selecione novamente a imagem local ou escolha uma imagem da biblioteca."); return; }
    if ((step === 6 || step === reviewStep) && invalidGifts) { if (step === reviewStep) goTo(6); setError("Confira o nome e a quantidade dos presentes."); return; }
    if (step < reviewStep) {
      goTo(step + 1);
      return;
    }
    openFinalization();
  }

  function openFinalization() {
    if (!ready || saving || uploading || createdEventId) return;
    setError("");
    if (invalidGifts) { goTo(6); setError("Confira o nome e a quantidade dos presentes."); return; }
    if (missing.length) {
      setPreview(false);
      setError(`Complete: ${missing.join(", ")}.`);
      return;
    }
    if (scheduleIssue) {
      goTo(scheduleIssue.field === "rsvpDeadline" ? 3 : 2);
      setError(scheduleIssue.message);
      return;
    }
    setFinalizeOpen(true);
  }

  async function createEventDraft(publishAfter: boolean) {
    if (saving || uploading || createdEventId) return;
    setSaving(true);
    setError("");
    try {
      const endpoint = initialEvent
        ? `/api/organizador/eventos/${initialEvent.id}/studio`
        : "/api/organizador/eventos";
      const publishExistingDesign = Boolean(
        initialEvent?.published && publishAfter,
      );
      if (draft.localCoverPending && !isLocalCover(draft.image)) throw new Error("Selecione novamente a imagem antes de continuar.");
      let image = draft.localCoverPending ? (initialEvent?.draft.image || template.photo) : (draft.image || template.photo);
      if (publishExistingDesign && draft.localCoverPending) {
        setUploading(true);
        setUploadProgress(0);
        image = await uploadStoredCover(imageStorageKey, setUploadProgress);
      }
      const parsedDeadline = draft.rsvpDeadline
        ? parseEventDateTime(
            draft.rsvpDeadline.slice(0, 10),
            draft.rsvpDeadline.slice(11, 16),
          )
        : null;
      const response = await fetch(endpoint, {
        method: initialEvent ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName: draft.eventName,
          dateOfEvent: draft.dateOfEvent,
          timeOfEvent: draft.timeOfEvent,
          addressOfEvent: draft.addressOfEvent,
          city: draft.city,
          state: draft.state,
          image,
          localCoverPending: Boolean(draft.localCoverPending && !publishExistingDesign),
          locationUrl: draft.locationUrl,
          allowCompanions: draft.allowCompanions,
          maxCompanionsPerGuest: draft.allowCompanions ? draft.maxCompanionsPerGuest : null,
          allowRsvpChanges: draft.allowRsvpChanges,
          allowOpenList: draft.allowOpenList,
          companionPolicy: draft.allowCompanions ? draft.companionPolicy : "none",
          companionNotice: draft.allowCompanions ? draft.companionNotice : "",
          rsvpDeadline: parsedDeadline?.toISOString() ?? null,
          design: { ...draft.design, attentionMessage: draft.attentionMessage },
          gifts: draft.gifts.filter(gift => draft.design.giftsEnabled || gift.id).map((gift) => ({
            ...(gift.id ? { id: gift.id } : {}),
            name: gift.name,
            description: gift.description,
            quantity: gift.quantity,
            url: gift.url,
            image: gift.image,
          })),
          ...(initialEvent ? {
            invitationVersion: initialEvent.invitationVersion,
            publishDesign: publishExistingDesign,
          } : {}),
        }),
      });
      if (response.status === 401) {
        router.replace("/entrar");
        return;
      }
      const result = await response.json() as {
        event?: { _id: string };
        message?: string;
        issues?: { message: string }[];
      };
      if (!response.ok || !result.event?._id) {
        throw new Error(result.message ?? result.issues?.[0]?.message ?? "Não foi possível salvar o convite.");
      }
      if (draft.localCoverPending && !publishExistingDesign) {
        const cover = await readLocalCover(imageStorageKey);
        if (!cover) throw new Error("A foto local não está disponível. Abra o estúdio novamente para concluir.");
        if (imageStorageKey !== pendingCoverKey(result.event._id)) {
          try { await saveLocalCover(pendingCoverKey(result.event._id), cover); }
          catch {
            setFinalizeOpen(false);
            toast.error("Evento salvo, mas não foi possível transferir a foto local. Abra a edição e selecione novamente a imagem.");
            router.replace(`/organizador/eventos/${result.event._id}/editar`);
            return;
          }
        }
      }
      if (!draft.localCoverPending || publishExistingDesign || imageStorageKey !== pendingCoverKey(result.event._id)) {
        await removeLocalCover(imageStorageKey).catch(() => {});
      }
      localStorage.removeItem(storageKey);
      setFinalizeOpen(false);
      if (initialEvent && publishExistingDesign) {
        toast.success("Convite publicado atualizado.");
        router.replace(`/organizador/eventos/${initialEvent.id}`);
        return;
      }
      if (publishAfter) {
        setCreatedEventId(result.event._id);
        setPublishAfterCreation(true);
        return;
      }
      toast.success(editing ? "Alterações salvas." : "Convite salvo como rascunho.");
      router.replace(`/organizador/eventos/${result.event._id}`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o convite.");
    } finally {
      setSaving(false);
      setUploading(false);
    }
  }

  return (
    <section className="studio-shell">
      <span className="sr-only" role="status">
        {saveState === "error" ? "Não foi possível salvar no navegador" : ""}
      </span>

      <ol ref={stepperRef} aria-label="Etapas do convite" className="studio-stepper">
        {steps.map((label, index) => {
          const current = index === step;
          const completed = index < furthestStep && !current;
          return (
            <li key={label}>
              <button
                type="button"
                aria-current={current ? "step" : undefined}
                disabled={!ready || saving || index > furthestStep}
                onClick={() => goTo(index)}
                className={current ? "is-current" : completed ? "is-complete" : ""}
              >
                <span className="studio-stepper__number">
                  {completed ? <Check aria-hidden="true" className="size-4" /> : index + 1}
                </span>
                <span>{label}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {step === reviewStep && (
        <div className="studio-mobile-preview-switch lg:hidden">
          <Button type="button" size="sm" variant={!preview ? "default" : "outline"} onClick={() => setPreview(false)}><Pencil />Editar</Button>
          <Button type="button" size="sm" variant={preview ? "default" : "outline"} onClick={() => setPreview(true)}><Eye />Prévia</Button>
        </div>
      )}

      <div className={`studio-workspace ${step === reviewStep && !preview ? "studio-workspace--split" : ""} ${preview ? "studio-workspace--preview" : ""}`}>
        <form onSubmit={submit} className={`${preview ? "hidden" : ""}`}>
          <fieldset disabled={!ready || saving} className="studio-panel">
            {step === 0 && (
              <>
                <div className="studio-heading">
                  <p>Etapa 1 de 8 · Começar</p>
                  <h1>Qual é a celebração?</h1>
                  <span>Escolha a ocasião. Você poderá definir o estilo depois.</span>
                </div>
                <div className="studio-occasion-grid">
                  {OCCASION_CATALOG.map(({ id, label }) => (
                    <button
                      aria-pressed={draft.occasionSelected && draft.design.occasion === id}
                      className="studio-occasion-card"
                      key={id}
                      onClick={() => selectOccasion(id)}
                      type="button"
                    >
                      <span aria-hidden="true" className="studio-occasion-card__icon">{occasionIcons[id] ?? "🎉"}</span>
                      <strong>{label}</strong>
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div>
                  <div className="studio-heading">
                    <p>Etapa 2 de 8 · Galeria</p>
                    <h1>Encontre seu estilo</h1>
                    <span>Cada modelo tem uma composição própria, não apenas outra cor.</span>
                  </div>
                </div>
                <div className="studio-catalog-toolbar">
                  <div className="studio-tabs" role="tablist" aria-label="Filtro de modelos">
                    <button aria-pressed={catalogFilter === "recommended"} className="studio-tab" onClick={() => setCatalogFilter("recommended")} type="button">Recomendados</button>
                    <button aria-pressed={catalogFilter === "all"} className="studio-tab" onClick={() => setCatalogFilter("all")} type="button">Todos os estilos</button>
                  </div>
                  <Button onClick={fillExample} size="sm" type="button" variant="ghost">Usar exemplo</Button>
                </div>
                <div className="max-h-[55dvh] overflow-y-auto overscroll-contain pr-1" aria-label="Modelos de convite"><TemplateGallery
                  templates={catalogFilter === "recommended" ? recommended : INVITATION_TEMPLATE_CATALOG}
                  selected={draft.templateSelected ? draft.design.template : null}
                  design={draft.design}
                  event={previewEvent}
                  onSelect={selectTemplate}
                  onZoom={setZoomedTemplate}
                /></div>
                {savedTemplates.length > 0 && (
                  <div className="studio-saved-models">
                    <h2 className="text-sm font-semibold">Meus modelos salvos</h2>
                    <p className="text-xs text-app-ink-muted">
                      Reutiliza somente visual, textos e perguntas. Os dados deste evento permanecem intactos.
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {savedTemplates.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="rounded-xl border border-app-line bg-app-surface p-3 text-left"
                          onClick={() => {
                            update({ templateSelected: true, design: { ...item.design, occasion: draft.design.occasion } });
                            toast.success(`Modelo “${item.name}” aplicado.`);
                          }}
                        >
                          <strong className="block text-sm">{item.name}</strong>
                          <span className="mt-1 block text-xs text-app-ink-muted">{getInvitationTemplate(item.design.template).label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <div className="studio-heading">
                  <p>Etapa 3 de 8 · Evento</p>
                  <h1>Conte sobre seu evento</h1>
                  <span>Quando, onde e como será a celebração?</span>
                </div>
                <section className="studio-details-panel">
                  <h2>Informações principais</h2>
                  <Field htmlFor={inputId("eventName")} label="Nome do evento" required>
                    <Input id={inputId("eventName")} maxLength={120} required value={draft.eventName} onChange={(event) => update({ eventName: event.target.value })} placeholder={occasion.example.title} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0 [&_input]:min-w-0">
                    <Field
                      error={scheduleIssue?.field === "dateOfEvent" ? scheduleIssue.message : undefined}
                      htmlFor={inputId("dateOfEvent")}
                      label="Data"
                      required
                    >
                      <DatePicker
                        compact
                        placeholder="dd/mm/aaaa"
                        id={inputId("dateOfEvent")}
                        invalid={scheduleIssue?.field === "dateOfEvent"}
                        label="Escolha a data do evento"
                        min={today}
                        onChange={updateEventDate}
                        required
                        value={draft.dateOfEvent}
                      />
                    </Field>
                    <Field
                      error={scheduleIssue?.field === "timeOfEvent" ? scheduleIssue.message : undefined}
                      htmlFor={inputId("timeOfEvent")}
                      label="Horário"
                      required
                    >
                      <Input
                        aria-invalid={scheduleIssue?.field === "timeOfEvent"}
                        id={inputId("timeOfEvent")}
                        maxLength={160}
                        min={draft.dateOfEvent === today ? currentTime : undefined}
                        onChange={(event) => updateEventTime(event.target.value)}
                        required
                        type="time"
                        className="min-w-0 px-2 h-11"
                        value={draft.timeOfEvent}
                      />
                    </Field>

                  </div>
                  <h2>Localização</h2>
                  <Field htmlFor={inputId("addressOfEvent")} label="Endereço" required>
                    <Input id={inputId("addressOfEvent")} required maxLength={160} placeholder="Rua, número, bairro e local" value={draft.addressOfEvent} onChange={event => update({ addressOfEvent: event.target.value })} />
                  </Field>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,6rem)] gap-3 [&>*]:min-w-0">
                    <Field htmlFor={inputId("city")} label="Cidade" required>
                      <Input id={inputId("city")} required maxLength={160} value={draft.city} onChange={event => update({ city: event.target.value })} placeholder="Cidade" />
                    </Field>
                    <Field htmlFor={inputId("state")} label="Estado" required>
                      <Select id={inputId("state")} className="px-2" required value={draft.state} onChange={event => update({ state: event.target.value })}>
                        <option value="">UF</option>
                        {states.map(state => <option key={state} value={state}>{state}</option>)}
                        {draft.state && !states.includes(draft.state) && <option value={draft.state}>{draft.state}</option>}
                      </Select>
                    </Field>
                  </div>
                  <Field htmlFor={inputId("locationUrl")} label="Link do Google Maps" hint="Opcional. Adiciona o botão de localização ao convite.">
                    <Input id={inputId("locationUrl")} type="url" value={draft.locationUrl} onChange={(event) => update({ locationUrl: event.target.value })} />
                  </Field>

                  <h2>Textos e orientações</h2>
                  <Field htmlFor={inputId("message")} label="Mensagem aos convidados (opcional)">
                    <Textarea id={inputId("message")} rows={2} className="min-h-20" placeholder={occasion.example.message} maxLength={1200} value={draft.design.message} onChange={(event) => update({ design: { ...draft.design, message: event.target.value } })} />
                  </Field>

                    <Field htmlFor={inputId("attentionMessage")} label="Orientações adicionais (opcional)" hint="Traje, entrada, estacionamento ou outra orientação.">
                      <Textarea id={inputId("attentionMessage")} rows={2} className="min-h-20" placeholder="Ex.: Traje social, estacionamento disponível." maxLength={500} value={draft.attentionMessage} onChange={(event) => update({ attentionMessage: event.target.value })} />
                    </Field>

                 </section>
               </>
             )}

            {step === 3 && (
              <>
                <div className="studio-heading"><p>Etapa 4 de 8 · Participação</p><h1>Confirmação de presença</h1><span>Defina como os convidados podem responder: Eu vou, Talvez ou Não vou.</span></div>
                <section className="studio-details-panel">
                  <label className="studio-toggle"><input type="checkbox" checked={Boolean(draft.rsvpDeadline)} onChange={event => event.target.checked ? updateDeadlineDate(draft.dateOfEvent) : update({ rsvpDeadline: "" })} disabled={!draft.dateOfEvent} />Definir prazo de resposta</label>
                  {draft.rsvpDeadline && (<div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] gap-3 [&>*]:min-w-0 [&_input]:min-w-0">
                      <Field
                        error={scheduleIssue?.field === "rsvpDeadline" ? scheduleIssue.message : undefined}
                        htmlFor={inputId("deadline-date")}
                        label="Data-limite"
                      >
                        <DatePicker
                          compact
                          allowClear
                          disabled={!draft.dateOfEvent}
                          id={inputId("deadline-date")}
                          invalid={scheduleIssue?.field === "rsvpDeadline"}
                          label="Escolha a data-limite de confirmação"
                          max={draft.dateOfEvent || undefined}
                          min={today}
                          onChange={updateDeadlineDate}
                          placeholder="dd/mm/aaaa"
                          value={draft.rsvpDeadline.slice(0, 10)}
                        />
                      </Field>
                      <Field htmlFor={inputId("deadline-time")} label="Horário-limite">
                        <Input
                          aria-invalid={scheduleIssue?.field === "rsvpDeadline"}
                          disabled={!draft.rsvpDeadline}
                          id={inputId("deadline-time")}
                          min={draft.rsvpDeadline.slice(0, 10) === today ? currentTime : undefined}
                          max={draft.rsvpDeadline.slice(0, 10) === draft.dateOfEvent ? draft.timeOfEvent || undefined : undefined}
                          onChange={(event) => updateDeadlineTime(event.target.value)}
                          className="min-w-0 px-2 h-11" type="time"
                          value={draft.rsvpDeadline.slice(11, 16)}
                        />
                      </Field>
                    </div>)}
                </section>
                <section className="studio-details-panel">
                  <h2>Participação dos convidados</h2>
                  <div className="studio-tab-panel">
                    <label className="studio-toggle">
                      <input checked={draft.allowCompanions} onChange={(event) => update({ allowCompanions: event.target.checked })} type="checkbox" />
                      Permitir acompanhantes
                    </label>
                    {draft.allowCompanions && (
                      <div className="studio-participation-box">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field htmlFor={inputId("companionLimit")} label="Limite total de pessoas" hint="Inclui o convidado principal, adultos e crianças.">
                            <Input id={inputId("companionLimit")} max={101} min={1} onChange={(event) => update({ maxCompanionsPerGuest: event.target.value === "" ? null : Math.max(0, Number(event.target.value) - 1) })} type="number" value={draft.maxCompanionsPerGuest == null ? "" : draft.maxCompanionsPerGuest + 1} />
                          </Field>
                          <Field htmlFor={inputId("companionPolicy")} label="Quem pode acompanhar">
                            <Select id={inputId("companionPolicy")} onChange={(event) => update({ companionPolicy: event.target.value as Draft["companionPolicy"] })} value={draft.companionPolicy}>
                              <option value="anyone">Qualquer pessoa</option>
                              <option value="family">Cônjuge e filhos</option>
                              <option value="custom">Regra personalizada</option>
                              <option value="none">Sem aviso</option>
                            </Select>
                          </Field>
                        </div>
                        {draft.companionPolicy === "custom" && (
                          <Field htmlFor={inputId("companionNotice")} label="Regra personalizada">
                            <Textarea id={inputId("companionNotice")} maxLength={2000} onChange={(event) => update({ companionNotice: event.target.value })} value={draft.companionNotice} />
                          </Field>
                        )}
                      </div>
                    )}
                    <div className="studio-checks">
                      <label><input checked={draft.allowRsvpChanges} onChange={(event) => update({ allowRsvpChanges: event.target.checked })} type="checkbox" />Permitir alterar a resposta</label>
                      <label><input checked={draft.allowOpenList} onChange={(event) => update({ allowOpenList: event.target.checked })} type="checkbox" />Receber pedidos na lista aberta</label>
                     </div>
                    <details className="studio-advanced">
                      <summary>Perguntas personalizadas · {draft.design.questions.length}/5</summary>
                      <div className="studio-advanced__body">
                        <Button disabled={draft.design.questions.length >= 5} onClick={addQuestion} size="sm" type="button" variant="outline">Adicionar pergunta</Button>
                        {draft.design.questions.map((question, index) => (
                          <div className="studio-repeatable" key={question.id}>
                            <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
                              <Field htmlFor={inputId(`question-${question.id}`)} label={`Pergunta ${index + 1}`}>
                                <Input id={inputId(`question-${question.id}`)} maxLength={160} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, prompt: event.target.value } : item) } })} value={question.prompt} />
                              </Field>
                              <Field htmlFor={inputId(`question-type-${question.id}`)} label="Resposta">
                                <Select id={inputId(`question-type-${question.id}`)} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, type: event.target.value as "text" | "choice", options: event.target.value === "choice" ? ["Sim", "Não"] : [] } : item) } })} value={question.type}>
                                  <option value="text">Texto livre</option>
                                  <option value="choice">Escolha</option>
                                </Select>
                              </Field>
                            </div>
                            {question.type === "choice" && (
                              <Field htmlFor={inputId(`question-options-${question.id}`)} label="Opções, separadas por vírgula">
                                <Input id={inputId(`question-options-${question.id}`)} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, options: event.target.value.split(",").map((value) => value.trim()).filter(Boolean).slice(0, 6) } : item) } })} value={question.options.join(", ")} />
                              </Field>
                            )}
                            <div className="flex items-center justify-between gap-3">
                              <label className="studio-toggle"><input checked={question.required} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, required: event.target.checked } : item) } })} type="checkbox" />Obrigatória</label>
                              <Button aria-label={`Remover pergunta ${index + 1}`} onClick={() => update({ design: { ...draft.design, questions: draft.design.questions.filter(({ id }) => id !== question.id) } })} size="icon" type="button" variant="ghost"><Trash2 /></Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                    <small className="text-app-ink-muted">Limites, permissões e demais regras continuam validados pelo servidor.</small>
                   </div>
                 </section>
               </>
             )}

            {step === 4 && (
              <>
                <div className="studio-heading"><p>Etapa 5 de 8 · Imagens</p><h1>Escolha a imagem do convite</h1><span>Use sua galeria ou uma foto disponível no ConvitePlus.</span></div>
                <section className="studio-details-panel">
                  <input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} />
                  {draft.localCoverPending && !isLocalCover(draft.image) ? (
                    <p role="alert" className="rounded-xl bg-app-danger-soft p-3 text-sm">A imagem local não está disponível neste navegador. Escolha a foto novamente ou selecione uma da biblioteca.</p>
                  ) : (
                    <div className="grid gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={draft.image || template.photo} alt="Imagem selecionada para o convite" className="mx-auto block max-h-72 w-full max-w-sm rounded-app-xl bg-app-surface-muted object-contain" />
                      <Button type="button" variant="outline" onClick={() => setCropFile(cropOriginal.current ?? (draft.image || template.photo))}><Pencil />Ajustar recorte</Button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => fileRef.current?.click()}><ImagePlus />Minha galeria</Button>
                    <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => setShowLibrary(value => !value)}><Upload />Imagens do sistema</Button>
                  </div>
                  {showLibrary && <div className="grid max-h-[45dvh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
                    {Array.from(new Map(INVITATION_TEMPLATE_CATALOG.map(item => [item.photo, item])).values()).map(item => <button type="button" key={item.photo} aria-pressed={draft.image === item.photo} onClick={() => chooseLibraryImage(item.photo)} className="overflow-hidden rounded-app-lg border border-app-line p-1 text-left"><span role="img" aria-label={item.label} className="block aspect-[4/3] rounded-lg bg-cover bg-center" style={{ backgroundImage: "url(" + JSON.stringify(item.photo) + ")" }} /><span className="block truncate px-1 py-1 text-xs">{item.label}</span></button>)}
                  </div>}
                  {(draft.image || draft.localCoverPending) && <Button type="button" variant="ghost" onClick={() => chooseLibraryImage("")}><Trash2 />Usar imagem padrão do modelo</Button>}
                  <p className="text-xs text-app-ink-muted">Fotos recortadas ficam neste navegador até a publicação. Imagens do sistema sem alterações não precisam de upload.</p>
                      <Field htmlFor={inputId("ornament")} label="Adornos">
                        <Select id={inputId("ornament")} value={draft.design.ornament} onChange={(event) => update({ design: { ...draft.design, ornament: event.target.value as InvitationDesign["ornament"] } })}>
                          {INVITATION_ORNAMENTS.map((value) => <option key={value} value={value}>{ornamentLabels[value]}</option>)}
                        </Select>
                      </Field>
                </section>
              </>
            )}

            {step === 5 && (
              <>
                <div className="studio-heading">
                  <p>Etapa 6 de 8 · Visual</p>
                  <h1>Deixe com a sua cara</h1>
                  <span>Ajuste apenas o visual e os blocos exibidos no convite.</span>
                </div>
                <div className="studio-tabs" aria-label="Áreas de personalização">
                  {([
                    ["appearance", "Aparência"],
                    ["content", "Blocos visíveis"],
                  ] as const).map(([value, label]) => (
                    <button
                      aria-pressed={customizeTab === value}
                      className="studio-tab"
                      key={value}
                      onClick={() => setCustomizeTab(value)}
                      type="button"
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {customizeTab === "appearance" && (
                  <div className="studio-tab-panel">
                    <Field htmlFor={inputId("subtitle")} label="Subtítulo (opcional)">
                      <Input id={inputId("subtitle")} maxLength={120} placeholder="Você está convidado" value={draft.design.subtitle} onChange={(event) => update({ design: { ...draft.design, subtitle: event.target.value } })} />
                    </Field>
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold">Paletas prontas</h2>
                        <Button onClick={() => update({ design: { ...draft.design, colors: { ...designForTemplate(draft.design, draft.design.template).colors } } })} size="sm" type="button" variant="ghost"><RotateCcw />Restaurar</Button>
                      </div>
                      <div className="studio-palettes">
                        {Object.entries(INVITATION_PALETTES).map(([name, colors]) => (
                          <button key={name} onClick={() => update({ design: { ...draft.design, colors: { ...colors } } })} type="button">
                            <span>{Object.values(colors).map((color,index) => <i key={index} style={{ backgroundColor: color }} />)}</span>
                            <strong>{name}</strong>
                          </button>
                        ))}
                      </div>
                    </div>
                    <fieldset className="grid gap-3 rounded-xl border border-app-line p-3 sm:grid-cols-2">
                      <legend className="px-2 text-sm font-semibold">Minha paleta de cores</legend>
                      {([["background","Fundo"],["card","Card"],["text","Texto"],["button","Botões"]] as const).map(([key,label]) => <label key={key} className="flex items-center gap-3 rounded-lg border border-app-line p-2 text-sm">
                        <input aria-label={label} type="color" className="h-10 w-12 cursor-pointer" value={draft.design.colors[key]} onChange={event => update({ design: { ...draft.design, colors: { ...draft.design.colors, [key]: event.target.value } } })} />
                        <span>{label}<small className="block font-mono text-app-ink-muted">{draft.design.colors[key].toUpperCase()}</small></span>
                      </label>)}
                    </fieldset>
                    <fieldset className="grid gap-3 rounded-xl border border-app-line p-3">
                      <legend className="px-2 text-sm font-semibold">Tipografia personalizada</legend>
                      {([["titleFont","Fonte do título"],["bodyFont","Fonte dos textos"]] as const).map(([key,label]) => <div key={key} className="space-y-2">
                        <p className="text-sm font-semibold">{label}</p>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{INVITATION_FONTS.map(font => <button type="button" key={font} aria-pressed={draft.design[key] === font} onClick={() => update({ design: { ...draft.design, [key]: font } })} className="invite-font-choice"><span style={{ fontFamily: INVITATION_FONT_OPTIONS[font].family }}>Celebre</span><small>{INVITATION_FONT_OPTIONS[font].label}</small></button>)}</div>
                      </div>)}
                    </fieldset>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field htmlFor={inputId("dateDisplay")} label="Apresentação da data">
                        <Select id={inputId("dateDisplay")} value={draft.design.dateDisplay} onChange={event => update({ design: { ...draft.design, dateDisplay: event.target.value as InvitationDesign["dateDisplay"] } })}><option value="date">Data tradicional</option><option value="countdown">Contagem regressiva</option><option value="both">Data e contagem regressiva</option></Select>
                      </Field>
                      <Field htmlFor={inputId("opening")} label="Abertura interativa">
                        <Select id={inputId("opening")} value={draft.design.opening} onChange={event => update({ design: { ...draft.design, opening: event.target.value as InvitationDesign["opening"] } })}><option value="none">Sem abertura</option><option value="envelope">Envelope para abrir</option><option value="magic">Revelação mágica</option></Select>
                      </Field>
                      <Field htmlFor={inputId("effect")} label="Efeito de confirmação">
                        <Select id={inputId("effect")} value={draft.design.effect} onChange={(event) => update({ design: { ...draft.design, effect: event.target.value as InvitationEffect } })}>
                          {INVITATION_EFFECTS.map((value) => <option key={value} value={value}>{effectLabels[value]}</option>)}
                        </Select>
                        <Button type="button" variant="outline" className="mt-2 w-fit max-w-full" disabled={draft.design.effect === "none"} onClick={() => {
                          setPreview(true);
                          setEffectRun(value => value + 1);
                          window.scrollTo({ top: 0, behavior: "instant" });
                        }}><Sparkles aria-hidden="true" />Testar efeito</Button>
                      </Field>
                    </div>
                    {draft.design.effect === "fireworks" && <Field label="Cores dos fogos" htmlFor={inputId("fireworksColor")}><Select id={inputId("fireworksColor")} value={draft.design.fireworksColor} onChange={event => update({ design: { ...draft.design, fireworksColor: event.target.value as InvitationDesign["fireworksColor"] } })}><option value="multi">Multicoloridos</option><option value="gold">Dourados</option><option value="palette">Cor da paleta</option></Select></Field>}
                    <p className={`studio-contrast ${contrast >= 4.5 ? "is-good" : "is-low"}`}>
                      {contrast >= 4.5 ? <Check /> : <CircleAlert />} Contraste {contrast.toFixed(1)}:1 · {contrast >= 4.5 ? "adequado" : "aumente o contraste"}
                    </p>
                    <p className="text-xs text-app-ink-muted">Teste o efeito na prévia, sem enviar nenhuma confirmação real.</p>
                  </div>
                )}

                {customizeTab === "content" && (
                  <div className="studio-tab-panel">
                    <fieldset className="studio-checks">
                      <legend>Blocos visíveis</legend>
                      {([
                        ["message", "Mensagem"],
                        ["schedule", "Data e horário"],
                        ["venue", "Local"],
                      ] as const).map(([block, label]) => (
                        <label key={block}>
                          <input
                            checked={draft.design.blocks.includes(block)}
                            disabled={draft.design.blocks.length === 1 && draft.design.blocks.includes(block)}
                            onChange={(event) => update({
                              design: {
                                ...draft.design,
                                blocks: event.target.checked
                                  ? [...draft.design.blocks, block]
                                  : draft.design.blocks.filter((item) => item !== block),
                              },
                            })}
                            type="checkbox"
                          />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                  </div>
                )}

              </>
            )}

            {step === 6 && (
              <>
                <div className="studio-heading"><p>Etapa 7 de 8 · Presentes</p><h1>Lista de presentes</h1><span>Opcional. Os convidados poderão escolher presentes para o evento.</span></div>
                <section className="studio-details-panel">
                  <label className="studio-toggle"><input checked={draft.design.giftsEnabled} onChange={event => update({ design: { ...draft.design, giftsEnabled: event.target.checked } })} type="checkbox" />Adicionar lista de presentes</label>
                    {draft.design.giftsEnabled && (
                      <div className="studio-advanced">
                        <h2 className="p-3">Presentes do convite · {draft.gifts.length}</h2>
                        <div className="studio-advanced__body">
                          <Button disabled={draft.gifts.length >= 100} onClick={() => update({ gifts: [...draft.gifts, { name: "", description: "", quantity: 1, url: "", image: "" }] })} size="sm" type="button" variant="outline">Adicionar presente</Button>
                          {draft.gifts.map((gift, index) => (
                            <div className="studio-repeatable" key={gift.id ?? index}>
                              <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
                                <Field htmlFor={inputId(`gift-name-${index}`)} label={`Presente ${index + 1}`}>
                                  <Input id={inputId(`gift-name-${index}`)} required maxLength={100} onChange={(event) => update({ gifts: draft.gifts.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item) })} value={gift.name} />
                                </Field>
                                <Field htmlFor={inputId(`gift-quantity-${index}`)} label="Quantidade">
                                  <Input
                                    id={inputId(`gift-quantity-${index}`)}
                                    max={100}
                                    min={Math.max(1, (gift.reserved ?? 0) + (gift.received ?? 0))}
                                    onChange={(event) => update({ gifts: draft.gifts.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) } : item) })}
                                    type="number"
                                    value={gift.quantity}
                                  />
                                </Field>
                              </div>
                              <Field htmlFor={inputId(`gift-description-${index}`)} label="Descrição (opcional)">
                                <Input id={inputId(`gift-description-${index}`)} maxLength={300} onChange={(event) => update({ gifts: draft.gifts.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item) })} value={gift.description} />
                              </Field>
                              {Boolean(gift.id && ((gift.reserved ?? 0) + (gift.received ?? 0) > 0)) && (
                                <small className="text-app-ink-muted">
                                  {gift.reserved ?? 0} reservado(s) · {gift.received ?? 0} recebido(s). A remoção fica bloqueada.
                                </small>
                              )}
                              <Button
                                disabled={Boolean(gift.id && ((gift.reserved ?? 0) + (gift.received ?? 0) > 0))}
                                onClick={() => update({ gifts: draft.gifts.filter((_, itemIndex) => itemIndex !== index) })}
                                size="sm"
                                type="button"
                                variant="ghost"
                              >
                                Remover
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  {!draft.design.giftsEnabled && <p className="text-sm text-app-ink-muted">Você pode pular esta etapa sem adicionar presentes.</p>}
                </section>
              </>
            )}

            {step === reviewStep && (
              <>
                <div className="studio-heading">
                  <p>Etapa 8 de 8 · Finalização</p>
                  <h1>{editing ? "Revise as alterações" : "Revise e crie seu convite"}</h1>
                  <span>
                    {editing
                      ? "Confira as informações antes de atualizar o evento."
                      : "Confira as informações antes de salvar o rascunho do evento."}
                  </span>
                </div>
                {missing.length ? (
                  <div className="studio-review-alert" role="alert">
                    <p className="font-semibold">Ainda faltam informações obrigatórias:</p>
                    <ul className="mt-2 list-disc pl-5">
                      {missing.map((item) => (
                        <li key={item}>
                          <button
                            className="underline underline-offset-2"
                            onClick={() => goTo(item === "Ocasião" ? 0 : item === "Modelo" ? 1 : item === "Imagem local" ? 4 : 2)}
                            type="button"
                          >
                            {item}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="studio-review-ready">
                    ✓ Dados essenciais preenchidos.
                  </div>
                )}
                <div className="studio-review-list">
                  {([
                    ["Ocasião", occasion.label, 0],
                    ["Evento", `${draft.eventName || "Pendente"} · ${draft.dateOfEvent || "Data pendente"}`, 2],
                    ["Modelo", template.label, 1],
                    ["Prazo de confirmação", draft.rsvpDeadline ? `${draft.rsvpDeadline.slice(0, 10).split("-").reverse().join("/")} às ${draft.rsvpDeadline.slice(11, 16)}` : "Sem prazo definido", 3],
                     ["Participação", draft.allowCompanions ? "Acompanhantes permitidos" : "Sem acompanhantes", 3],
                     ["Imagens", draft.localCoverPending ? "Foto local" : "Imagem do convite", 4],
                     ["Presentes", draft.design.giftsEnabled ? `${draft.gifts.length} presente(s)` : "Sem lista de presentes", 6],
                  ] as const).map(([label, value, target]) => (
                    <div key={label}>
                      <span><strong>{label}</strong><small>{value}</small></span>
                      <Button onClick={() => goTo(target)} size="sm" type="button" variant="outline">Editar</Button>
                    </div>
                  ))}
                </div>
                {initialEvent && (
                  <StudioExtras
                    eventId={initialEvent.id}
                    design={{ ...draft.design, attentionMessage: draft.attentionMessage }}
                    onApplyDesign={(applied) => update({ design: applied, attentionMessage: applied.attentionMessage })}
                  />
                )}
                <p className="studio-review-note">
                  {editing
                    ? "As alterações serão validadas pelo servidor e o histórico de versões do convite será preservado."
                    : "Criar e salvar é gratuito. A publicação continua sendo uma ação separada, conforme o direito do organizador confirmado pelo servidor."}
                </p>
              </>
            )}

            {error && <p role="alert" className="rounded-xl bg-app-danger-soft px-4 py-3 text-sm text-app-danger-ink">{error}</p>}
            <div className={`studio-navigation ${step === 5 ? "studio-navigation--visual" : ""}`}>
              {step > 0 ? <Button onClick={() => goTo(step - 1)} type="button" variant="outline"><ArrowLeft />Voltar</Button> : <span />}
              {step === 5 ? <Button type="button" variant="outline" onClick={() => { setPreview(true); window.scrollTo({ top: 0, behavior: "instant" }); }}><Eye />Prévia</Button> : <span className="studio-navigation__progress">{step + 1} de {steps.length}</span>}
              <Button disabled={saving || uploading || !ready || Boolean(createdEventId)} type={step === reviewStep ? "button" : "submit"} onClick={step === reviewStep ? openFinalization : undefined}>
                {saving ? "Salvando…" : step === reviewStep ? "Finalizar convite" : step === 6 && !draft.design.giftsEnabled ? "Pular etapa" : "Continuar"}
                {step < reviewStep && <ArrowRight />}
              </Button>
            </div>
          </fieldset>
        </form>

        {(step === reviewStep || (step === 5 && preview)) && (
          <aside className={`${preview ? "block" : "hidden lg:block"} studio-preview`}>
            <div className="studio-preview__header">
              <div>
                <p>Mesmo renderizador da página publicada</p>
                <h2>Prévia do convidado</h2>
              </div>
              <div className="studio-tabs studio-tabs--device studio-desktop-device-switch">
                <button aria-pressed={previewDevice === "mobile"} className="studio-tab" onClick={() => setPreviewDevice("mobile")} type="button">Celular</button>
                <button aria-pressed={previewDevice === "desktop"} className="studio-tab" onClick={() => setPreviewDevice("desktop")} type="button">Desktop</button>
              </div>
            </div>
            <div className="flex justify-center"><Button type="button" size="sm" variant="outline" disabled={draft.design.effect === "none"} onClick={() => setEffectRun(value => value + 1)}><Sparkles aria-hidden="true" />Experimentar efeito</Button></div>
            <div className="studio-preview__frame" data-device={previewDevice}>
              <InvitationView effectRun={effectRun} previewEvent={{ ...previewEvent, invitationDesign: { ...draft.design, attentionMessage: draft.attentionMessage } }} />
            </div>

            <small>Interações simuladas. Nenhuma autenticação ou RSVP é enviado nesta prévia.</small>
            {preview && <div className={`studio-preview-return studio-preview-return--active ${step === reviewStep ? "studio-preview-return--final" : ""}`}><Button type="button" variant={step === reviewStep ? "outline" : "default"} onClick={() => { setPreview(false); window.scrollTo({ top: 0, behavior: "instant" }); }}><Pencil />{step === 5 ? "Voltar à personalização" : "Voltar"}</Button>{step === reviewStep && <Button type="button" disabled={!ready || saving || uploading || Boolean(createdEventId)} onClick={openFinalization}>Finalizar convite <Check /></Button>}</div>}
          </aside>
        )}
      </div>

      <Dialog open={finalizeOpen} onOpenChange={(open) => !saving && setFinalizeOpen(open)}>
        <DialogContent className="studio-finalize-dialog">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Como deseja salvar as alterações?" : "Como deseja finalizar o convite?"}
            </DialogTitle>
            <DialogDescription>
              {initialEvent?.published
                ? "O evento está publicado: as alterações valem para o mesmo link, sem novo crédito. Para testar antes, despublique o convite."
                : "Seu convite está pronto para a próxima etapa. Escolha como deseja continuar."}
            </DialogDescription>
          </DialogHeader>
          <div className="studio-finalize-options">
            {!initialEvent?.published && <button disabled={saving} onClick={() => void createEventDraft(false)} type="button">
              <span>Salvar como rascunho</span>
              <small>Guarda o evento para continuar depois, sem consumir créditos.</small>
            </button>}
            <button disabled={saving} onClick={() => void createEventDraft(true)} type="button">
              <span>{initialEvent?.published ? "Salvar e atualizar convite" : "Publicar convite"}</span>
              <small>
                {initialEvent?.published
                  ? "Aplica dados, design e presentes de uma vez ao convite no ar, mantendo respostas e link."
                  : "Use seu plano ou créditos. Se não tiver saldo disponível, escolha uma opção de publicação."}
              </small>
            </button>
          </div>
          {uploading && <p role="status" className="text-sm">Enviando imagem · {uploadProgress}%</p>}
          {error && <p className="text-sm text-app-danger-ink" role="alert">{error}</p>}
          <small className="text-app-ink-muted">
            {initialEvent?.published
              ? "O histórico de versões do convite será preservado."
              : "A publicação só será concluída depois de a validação do servidor confirmar o direito correspondente."}
          </small>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(zoomedTemplate)} onOpenChange={(open) => !open && setZoomedTemplate(null)}>
        <DialogContent className="studio-template-dialog">
          {zoomedTemplate && (
            <>
              <DialogHeader>
                <DialogTitle>{getInvitationTemplate(zoomedTemplate).label}</DialogTitle>
                <DialogDescription>Ampliação fiel da composição selecionada.</DialogDescription>
              </DialogHeader>
              <InvitationAppearance
                design={designForTemplate(draft.design, zoomedTemplate)}
                event={{ ...previewEvent, image: undefined }}
              />
              <Button onClick={() => { selectTemplate(zoomedTemplate); setZoomedTemplate(null); }} type="button">
                Usar este modelo
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {cropFile && <StudioImageCrop file={cropFile} onClose={() => setCropFile(null)} onApply={applyCrop} />}
      {createdEventId && (
        <PublicationPaywall
          eventId={createdEventId}
          onOpenChange={(open) => {
            setPublishAfterCreation(open);
            if (!open) {
              setCreatedEventId("");
              router.replace(`/organizador/eventos/${createdEventId}`);
            }
          }}
          open={publishAfterCreation}
        />
      )}
    </section>
  );
}
