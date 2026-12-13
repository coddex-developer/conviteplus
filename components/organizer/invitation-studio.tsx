"use client";
import type { StudioDraft as Draft } from "@/lib/studio-draft-types";
import { StudioDraftToolbar } from "@/components/organizer/studio-draft-toolbar";
import { StudioPreviewModal } from "@/components/organizer/studio-preview-modal";
import { EventOverviewSkeleton } from "@/components/organizer/event-overview-skeleton";
import { fetchPublicationQuote, canPublishWithMonthlyPlan, type PublicationQuoteResponse } from "@/components/billing/publication-visual";
import { TemplateGallery } from "@/components/organizer/studio-template-gallery";
import { useStudioDraft } from "@/components/organizer/use-studio-draft";
import { useStudioHistory } from "@/components/organizer/use-studio-history";
import { effectLabels, ornamentLabels, occasionIcons, emptyDraft } from "@/components/organizer/studio-defaults";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {TimePicker} from "@/components/ui/time-picker";
import styles from "./invitation-studio.module.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  ImagePlus,
  LoaderCircle,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { PublicationPaywall } from "@/components/billing/publication-paywall";
import { StudioExperienceSelectors } from "@/components/organizer/studio-experience-selectors";
import { GiftEditor, giftPayload } from "@/components/organizer/gift-editor";
import { GiftItemSummary } from "@/components/gift-list";
import { StudioVisualSelectors } from "@/components/organizer/studio-visual-selectors";
import { StudioExtras } from "@/components/organizer/studio-extras";
import { StudioImageCrop } from "@/components/organizer/studio-image-crop";
import { isLocalCover, pendingCoverKey, readLocalCover, saveLocalCover, removeLocalCover, uploadStoredCover } from "@/lib/studio-local-cover";
import { EventSchema, validOrganizerImage } from "@/lib/event-schema";
import { isGoogleMapsUrl } from "@/lib/google-maps";
import {
  INVITATION_EFFECTS,
  INVITATION_ORNAMENTS,
  INVITATION_TEMPLATE_CATALOG,
  STUDIO_CATALOG_FILTERS,
  studioCatalogTemplates,
  type StudioCatalogFilter,
  OCCASION_CATALOG,
  designForTemplate,
  getInvitationTemplate,
  invitationContrastRatio,
  pintadinhaPortrait,
  invitationDesignForClient,
  invitationDesignSchema,
  type InvitationDesign,
  type InvitationEffect,
  type InvitationOccasion,
  type InvitationTemplateId,
} from "@/lib/invitation-design";
import { DatePicker } from "@/components/ui/date-picker";
import { RichTextEditor } from "@/components/ui/rich-text/rich-text-editor";
import { MarkdownTextarea } from "@/components/ui/markdown-textarea";
import { validateEventSchedule } from "@/lib/event-schedule";
import { dateStringInTimeZone, parseEventDateTime } from "@/lib/timezone";

const steps = ["Ocasião", "Modelo", "Evento", "Participação", "Imagens", "Visual", "Presentes", "Revisar"] as const;
const reviewStep = steps.length - 1;
const states = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];

export type InvitationStudioEvent = {
  id: string;
  invitationVersion: number;
  published: boolean;
  draft: Draft;
};




function inputId(field: string) {
  return `invitation-studio-${field}`;
}

type StudioPublicationIssue = { path?: readonly (string | number | symbol)[]; message?: string };
type DraftLimitDetails = {
  availableCredits: number;
  publicationCreditCost: number;
  draftCount: number;
  draftLimit: number;
  existingDrafts: { id: string; eventName: string; dateOfEvent?: string }[];
};

const eventIssueFields: Record<string, { step: number; label: string; input?: string }> = {
  eventName: { step: 2, label: "Nome do evento", input: "eventName" },
  dateOfEvent: { step: 2, label: "Data", input: "dateOfEvent" },
  timeOfEvent: { step: 2, label: "Horário", input: "timeOfEvent" },
  addressOfEvent: { step: 2, label: "Endereço", input: "addressOfEvent" },
  city: { step: 2, label: "Cidade", input: "city" },
  state: { step: 2, label: "Estado", input: "state" },
  locationUrl: { step: 2, label: "Link do Google Maps", input: "locationUrl" },
  rsvpDeadline: { step: 3, label: "Prazo de confirmação", input: "deadline-date" },
  allowCompanions: { step: 3, label: "Acompanhantes" },
  maxCompanionsPerGuest: { step: 3, label: "Limite total de pessoas", input: "companionLimit" },
  companionPolicy: { step: 3, label: "Quem pode acompanhar", input: "companionPolicy" },
  companionNotice: { step: 3, label: "Regra personalizada", input: "companionNotice" },
  allowRsvpChanges: { step: 3, label: "Alteração de resposta" },
  allowOpenList: { step: 3, label: "Lista aberta" },
  image: { step: 4, label: "Imagem do convite" },
  localCoverPending: { step: 4, label: "Imagem local" },
};

function publicationIssueTarget(issue: StudioPublicationIssue, draft: Draft) {
  const [root, field, index, questionField] = issue.path ?? [];
  if (typeof root !== "string") return null;
  if (root === "gifts") return { step: 6, label: typeof field === "number" ? `Presente ${field + 1}` : "Lista de presentes", input: undefined };
  if (root === "design") {
    if (field === "questions") {
      const question = typeof index === "number" ? draft.design.questions[index] : undefined;
      return { step: 3, label: typeof index === "number" ? `Pergunta ${index + 1}` : "Perguntas personalizadas", input: question ? (questionField === "options" ? `question-options-${question.id}` : questionField === "type" ? `question-type-${question.id}` : `question-${question.id}`) : undefined };
    }
    if (field === "blocks") return { step: 3, label: "Blocos visíveis", input: "visible-blocks" };
    if (field === "subtitle" || field === "ageValue" || field === "ageUnit") return { step: 2, label: field === "subtitle" ? "Subtítulo" : "Idade", input: field };
    if (field === "occasion") return { step: 0, label: "Ocasião", input: undefined };
    if (field === "template") return { step: 1, label: "Modelo", input: undefined };
    if (field === "attentionMessage") return { step: 2, label: "Orientações adicionais", input: "attentionMessage" };
    if (field === "message" || field === "messageRich") return { step: 2, label: "Mensagem aos convidados", input: "message" };
    if (field === "descriptionRich") return { step: 2, label: "Descrição do evento", input: "description" };
    if (field === "ornament" || field === "photoPositionX" || field === "photoPositionY" || field === "photoWidth" || field === "curvedCover") return { step: 4, label: "Ajustes da imagem", input: field === "ornament" ? "ornament" : undefined };
    return { step: 5, label: "Personalização visual", input: undefined };
  }
  return Object.hasOwn(eventIssueFields, root) ? eventIssueFields[root] : null;
}

function publicationIssueMessage(issue: StudioPublicationIssue, label?: string) {
  const [root, field, , questionField] = issue.path ?? [];
  if (root === "locationUrl") return "Informe um link HTTPS válido do Google Maps ou deixe o campo vazio.";
  if (root === "maxCompanionsPerGuest") return "Informe um limite total de pessoas entre 1 e 101, ou deixe o campo vazio.";
  if (root === "image" || root === "localCoverPending") return "Selecione uma imagem do catálogo ou envie uma foto válida.";
  if (root === "design" && field === "questions" && questionField === "prompt") return `${label ?? "Pergunta"}: preencha o texto (até 160 caracteres).`;
  if (root === "design" && field === "questions" && questionField === "options") return `${label ?? "Pergunta"}: revise as opções de resposta (até 6 opções de 80 caracteres).`;
  const detail = issue.message?.trim();
  return label ? `${label}: ${detail || "revise este campo."}` : detail || "Revise os dados do convite.";
}




export function InvitationStudio({
  organizationId,
  initialEvent: serverEvent,
}: {
  organizationId: string;
  initialEvent?: InvitationStudioEvent;
}) {
  const router = useRouter();
  // Once a local creation becomes a server draft, keep this editor mounted.
  const [connectedEvent, setConnectedEvent] = useState<InvitationStudioEvent | null>(null);
  const initialEvent = connectedEvent ?? serverEvent;
  const editing = Boolean(initialEvent);
  const storageKey = `conviteplus:invitation-draft:${organizationId}:${initialEvent?.id ?? "new"}`;
  const imageStorageKey = initialEvent ? pendingCoverKey(initialEvent.id) : storageKey;
  const fileRef = useRef<HTMLInputElement>(null);
  const stepperRef = useRef<HTMLOListElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const restarting = useRef(false);
  const publicationInFlight = useRef(false);
  const issueInputRef = useRef<string | null>(null);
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
  const [localSavedAt, setLocalSavedAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [openingRun, setOpeningRun] = useState(0);
  const [effectRun, setEffectRun] = useState(0);
  const [publicationQuote, setPublicationQuote] = useState<PublicationQuoteResponse | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [draftLimitDetails, setDraftLimitDetails] = useState<DraftLimitDetails | null>(null);
  const [giftEditor, setGiftEditor] = useState<{ index?: number } | null>(null);
  const [savedTemplates, setSavedTemplates] = useState<{ id: string; name: string; design: InvitationDesign }[]>([]);
  const [catalogFilter, setCatalogFilter] = useState<StudioCatalogFilter>("recommended");
  const [createdEventId, setCreatedEventId] = useState("");
  const [preparedEvent, setPreparedEvent] = useState<InvitationStudioEvent | null>(null);
  const resumeReview = useRef(false);
  const sync = useStudioDraft({ eventId: initialEvent?.id, draft, ready, paused: saving || Boolean(createdEventId) });
  const { initialize: initializeDraft } = sync;
  const history = useStudioHistory();
  const published = sync.metadata?.published ?? initialEvent?.published ?? false;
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
  const fixedThemeArt = template.theme === "Galinha Pintadinha";
  const themedPortrait = pintadinhaPortrait(template, draft.image);
  const visibleTemplates = useMemo(
    () => studioCatalogTemplates(catalogFilter, draft.design.occasion, draft.templateSelected ? draft.design.template : null),
    [catalogFilter, draft.design.occasion, draft.design.template, draft.templateSelected],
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
      subtitle: draft.design.subtitle,
      message: draft.design.messageRich ? draft.design.message : draft.design.message || occasion.example.message,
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
  const locationIssue = draft.locationUrl.trim() && (draft.locationUrl.trim().length > 2048 || !isGoogleMapsUrl(draft.locationUrl.trim()))
    ? "Informe um link HTTPS válido do Google Maps ou deixe o campo vazio." : "";
  const companionIssue = draft.allowCompanions && draft.maxCompanionsPerGuest !== null &&
    (!Number.isInteger(draft.maxCompanionsPerGuest) || draft.maxCompanionsPerGuest < 0 || draft.maxCompanionsPerGuest > 100)
    ? "Informe um limite total de pessoas entre 1 e 101, ou deixe o campo vazio." : "";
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
    const body = document.body;
    const root = document.documentElement;
    const shell = contentRef.current?.closest<HTMLElement>('[data-app-shell="organizer"]');
    const viewport = window.visualViewport;
    const mobile = window.matchMedia("(max-width: 1023px), (pointer: coarse)");
    let frame = 0;
    let fullHeight = 0, previousWidth = 0;
    body.classList.add("invitation-studio-open");
    root.classList.add("invitation-studio-viewport");
    function measure() {
      frame = 0;
      if (shell) root.style.setProperty("--studio-viewport-background", getComputedStyle(shell).backgroundColor);
      if (!mobile.matches || !viewport) {
        root.style.removeProperty("--studio-viewport-height");
        root.style.removeProperty("--studio-viewport-top");
        body.classList.remove("studio-keyboard-open");
        return;
      }
      // Do not interfere with accessibility zoom.
      if (Math.abs(viewport.scale - 1) > .02) return;
      const width = Math.round(viewport.width), height = Math.round(viewport.height);
      const stage = contentRef.current;
      const active = document.activeElement;
      const editing = active instanceof HTMLElement && !!stage?.contains(active) &&
        (active.isContentEditable || active.matches('textarea, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]):not([type="range"]):not([type="color"])'));
      if (Math.abs(width - previousWidth) > 40) { fullHeight = 0; previousWidth = width; }
      fullHeight = Math.max(fullHeight, height, window.innerHeight, root.clientHeight);
      const keyboard = editing && fullHeight - height > 120;
      root.style.setProperty("--studio-viewport-height", height + "px");
      root.style.setProperty("--studio-viewport-top", Math.max(0, viewport.offsetTop) + "px");
      body.classList.toggle("studio-keyboard-open", keyboard);
      if (keyboard && stage && active instanceof HTMLElement) {
        const bounds = stage.getBoundingClientRect();
        let target = active.getBoundingClientRect();
        const selection = window.getSelection();
        if (active.isContentEditable && selection?.rangeCount && active.contains(selection.anchorNode)) {
          const caret = selection.getRangeAt(0).getBoundingClientRect();
          if (caret.height > 0) target = caret;
        }
        const inset = 12;
        if (target.bottom > bounds.bottom - inset && target.height < bounds.height - inset * 2) stage.scrollTop += target.bottom - bounds.bottom + inset;
        else if (target.top < bounds.top + inset) stage.scrollTop += target.top - bounds.top - inset;
      }
    }
    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(measure);
    }
    measure();
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("cp-app-theme-change", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("cp-app-theme-change", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      body.classList.remove("invitation-studio-open", "studio-keyboard-open");
      root.classList.remove("invitation-studio-viewport");
      for (const key of ["--studio-viewport-height", "--studio-viewport-top", "--studio-viewport-background"]) root.style.removeProperty(key);
    };
  }, []);

  useEffect(() => {
    if (createdEventId) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      let hydrated = false;
      try {
        let saved: { draft?: Draft; step?: number; furthestStep?: number; invitationVersion?: number; flowVersion?: number; draftVersion?: number; baseFingerprint?: string; resumeReview?: boolean } | null = null;
        try { saved = JSON.parse(localStorage.getItem(storageKey) ?? "null"); }
        catch { if (active) setSaveState("error"); }
        const design = invitationDesignForClient(saved?.draft?.design);
        const compatibleEdit = !initialEvent || saved?.invitationVersion === initialEvent.invitationVersion;
        const restored = saved?.draft && design && compatibleEdit
          ? { ...emptyDraft, ...saved.draft, occasionSelected: saved.draft.occasionSelected ?? true, templateSelected: saved.draft.templateSelected ?? true, design }
          : initialEvent?.draft ?? emptyDraft;
        const loaded = await initializeDraft(restored, saved, Boolean(saved?.draft && design && compatibleEdit));
        if ((loaded.recoveredElsewhere || !compatibleEdit) && saved?.draft) {
          try { localStorage.setItem(`${storageKey}:recovery`, JSON.stringify(saved)); } catch { /* Current server draft remains usable without browser storage. */ }
          if (JSON.stringify(saved.draft) !== JSON.stringify(loaded.draft)) toast.info("Carregamos o rascunho mais recente. A cópia anterior deste navegador foi preservada.");
        }
        // An unavailable local photo cannot discard recovered text. Keep the
        // photo pending so publication still requires choosing it again.
        const cover = loaded.draft.localCoverPending
          ? await readLocalCover(imageStorageKey).catch(() => undefined)
          : undefined;
        if (!active) return;
        setDraft({ ...loaded.draft, ...(loaded.draft.localCoverPending ? { image: cover?.dataUrl ?? "" } : {}) });
        if (loaded.draft.localCoverPending && !isLocalCover(cover?.dataUrl ?? "")) {
          setError("O texto do rascunho foi recuperado. A foto local não está disponível; escolha a imagem novamente antes de publicar.");
        }
        if (initialEvent && (resumeReview.current || saved?.resumeReview === true) && loaded.draft.occasionSelected && loaded.draft.templateSelected) {
          setStep(reviewStep);
          setFurthestStep(reviewStep);
          resumeReview.current = false;
        } else if (saved?.draft && design && compatibleEdit && !loaded.recoveredElsewhere) {
          const migrate = (value: number) => saved.flowVersion === 2 ? value : ([0, 2, 1, 5, 7][value] ?? 0);
          const restoredStep = Math.min(Math.max(migrate(saved.step ?? 0), 0), reviewStep);
          setStep(restoredStep);
          setFurthestStep(Math.max(restoredStep, Math.min(saved.flowVersion === 2 ? migrate(saved.furthestStep ?? 0) : ([0, 2, 3, 6, 7][saved.furthestStep ?? 0] ?? 0), reviewStep)));
        } else if (!loaded.draft.occasionSelected) {
          setStep(0); setFurthestStep(0);
        }
        hydrated = true;
      } catch {
        if (active) setSaveState("error");
      } finally {
        // Incomplete hydration cannot unlock edits or overwrite the local copy
        // and its CAS metadata with the initial content from the page props.
        if (active) setReady(hydrated);
      }
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [initialEvent, storageKey, imageStorageKey, initializeDraft, createdEventId]);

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
    if (!ready || saving || createdEventId) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify({
          draft: { ...draft, image: draft.localCoverPending ? "" : draft.image },
          flowVersion: 2,
          step,
          furthestStep,
          invitationVersion: sync.metadata?.invitationVersion ?? initialEvent?.invitationVersion ?? 0,
          draftVersion: sync.metadata?.version,
          baseFingerprint: sync.metadata?.baseFingerprint,
        }));
        setSaveState("saved");
        setLocalSavedAt(new Date().toISOString());
      } catch {
        setSaveState("error");
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, step, furthestStep, ready, saving, createdEventId, storageKey, initialEvent?.invitationVersion, sync.metadata]);

  function update(next: Partial<Draft>) {
    history.remember(draft, next);
    setSaveState("saving");
    setDraft((current) => ({ ...current, ...next }));
  }

  async function savePrivateDraft() {
    try {
      if (!initialEvent) localStorage.setItem(storageKey, JSON.stringify({ draft: { ...draft, image: draft.localCoverPending ? "" : draft.image }, step, furthestStep, flowVersion: 2 }));
      await sync.flush(draft); toast.success(initialEvent ? "Rascunho salvo. A publicação permanece igual." : "Rascunho guardado neste navegador.");
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível salvar o rascunho."); }
  }

  async function applyHistory(direction: "undo" | "redo") {
    if (!ready || saving || uploading || createdEventId || (direction === "undo" ? !history.canUndo : !history.canRedo)) return;
    const next = direction === "undo" ? history.undo(draft) : history.redo(draft);
    if (next === draft) return;
    if (next.localCoverPending && next.image !== draft.image && isLocalCover(next.image)) {
      setSaving(true);
      try { await saveLocalCover(imageStorageKey, { dataUrl: next.image }); }
      catch {
        if (direction === "undo") history.redo(next); else history.undo(next);
        const message = "Não foi possível recuperar a foto. Suas alterações foram mantidas.";
        setError(message); toast.error(message); return;
      }
      finally { setSaving(false); }
    }
    setError("");
    setSaveState("saving");
    setDraft(next);
  }

  async function restartStudio() {
    if (restarting.current || !ready || saving || uploading || createdEventId) return;
    restarting.current = true;
    setSaving(true);
    try {
      // Discard private edits only; preserve already reserved or received gifts.
      const { draft: next, metadata } = await sync.restart(current => {
        const protectedGifts = (current?.gifts ?? []).filter(gift => (gift.reserved ?? 0) + (gift.received ?? 0) > 0);
        return { ...structuredClone(emptyDraft), gifts: protectedGifts,
          ...(protectedGifts.length ? { design: { ...emptyDraft.design, giftsEnabled: true } } : {}) };
      });
      setDraft(next);
      setStep(0);
      setFurthestStep(0);
      setCatalogFilter("recommended");
      setShowLibrary(false);
      setPreviewOpen(false);
      setCropFile(null);
      cropOriginal.current = null;
      setGiftEditor(null);
      setError("");
      history.reset();
      setSaveState("saving");
      contentRef.current?.scrollTo({ top: 0, behavior: "instant" });
      try {
        localStorage.setItem(storageKey, JSON.stringify({
          draft: next, flowVersion: 2, step: 0, furthestStep: 0,
          invitationVersion: metadata?.invitationVersion ?? initialEvent?.invitationVersion ?? 0,
          draftVersion: metadata?.version, baseFingerprint: metadata?.baseFingerprint,
        }));
        localStorage.removeItem(`${storageKey}:recovery`);
      } catch { setSaveState("error"); }
      await removeLocalCover(imageStorageKey).catch(() => {});
    } finally { restarting.current = false; setSaving(false); }
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || saving || uploading || createdEventId || !ready) return;
      const target = event.target as HTMLElement | null;
      if (event.key.toLowerCase() === "s") { event.preventDefault(); void savePrivateDraft(); }
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      if (event.key.toLowerCase() === "z") { event.preventDefault(); void applyHistory(event.shiftKey ? "redo" : "undo"); }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });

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
    const nextTemplate = studioCatalogTemplates("recommended", value)[0]
      ?? INVITATION_TEMPLATE_CATALOG[0];
    update({
      occasionSelected: true,
      templateSelected: false,
      ...((draft.image === template.photo || (template.theme === "Galinha Pintadinha" && draft.image === template.photo.replace(/\.webp$/, ".svg"))) && !draft.localCoverPending ? { image: "" } : {}),
      design: { ...designForTemplate(draft.design, nextTemplate.id), occasion: value },
    });
    setCatalogFilter(value === "outros" ? "all" : "recommended");
  }

  function selectTemplate(value: InvitationTemplateId) {
    update({
      templateSelected: true,
      ...(value !== draft.design.template && (draft.image === template.photo || (template.theme === "Galinha Pintadinha" && draft.image === template.photo.replace(/\.webp$/, ".svg"))) && !draft.localCoverPending ? { image: "" } : {}),
      design: {
        ...designForTemplate(draft.design, value, draft.templateSelected),
        ...(value !== draft.design.template ? { titleFont: "model", bodyFont: "model" } as const : {}),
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

  useEffect(() => { contentRef.current?.scrollTo({ top: 0, behavior: "instant" }); }, [step]);
  useEffect(() => {
    if (!error || saving || uploading) return;
    const input = issueInputRef.current ? document.getElementById(inputId(issueInputRef.current)) : null;
    issueInputRef.current = null;
    if (input && contentRef.current?.contains(input)) {
      const details = input.closest("details");
      if (details) details.open = true;
      input.focus();
      input.scrollIntoView({ block: "nearest" });
    } else {
      contentRef.current?.querySelector("[data-studio-error]")?.scrollIntoView({ block: "nearest" });
    }
  }, [error, step, saving, uploading]);

  function goTo(nextStep: number) {
    setError("");
    setDraftLimitDetails(null);
    setSaveState("saving");
    setStep(nextStep);
    contentRef.current?.scrollTo({ top: 0, behavior: "instant" });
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
    if (step === 2 && locationIssue) { showPublicationIssue({ path: ["locationUrl"], message: locationIssue }); return; }
    if (step === 3 && companionIssue) { showPublicationIssue({ path: ["maxCompanionsPerGuest"], message: companionIssue }); return; }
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
    void preparePublication();
  }

  function showPublicationIssue(issue: StudioPublicationIssue) {
    const target = publicationIssueTarget(issue, draft);
    if (target) {
      goTo(target.step);
      issueInputRef.current = target.input ?? null;
    }
    setError(publicationIssueMessage(issue, target?.label));
  }

  async function preparePublication() {
    if (!ready || saving || uploading || createdEventId || publicationInFlight.current) return;
    setError("");
    setDraftLimitDetails(null);
    setPublicationQuote(null);
    if (invalidGifts) { goTo(6); setError("Confira o nome e a quantidade dos presentes."); return; }
    if (missing.length) {
      goTo(!draft.occasionSelected ? 0 : !draft.templateSelected ? 1 : detailMissing.length ? 2 : 4);
      setError(`Complete: ${missing.join(", ")}.`);
      return;
    }
    if (locationIssue) { showPublicationIssue({ path: ["locationUrl"], message: locationIssue }); return; }
    if (companionIssue) { showPublicationIssue({ path: ["maxCompanionsPerGuest"], message: companionIssue }); return; }
    if (draft.allowCompanions && draft.companionPolicy === "custom" && !draft.companionNotice.trim()) {
      showPublicationIssue({ path: ["companionNotice"], message: "Preencha a regra personalizada de acompanhantes." });
      return;
    }
    if (scheduleIssue) {
      showPublicationIssue({ path: [scheduleIssue.field], message: scheduleIssue.message });
      return;
    }
    const publishExistingDesign = Boolean(initialEvent && published);
    const image = draft.localCoverPending ? (initialEvent?.draft.image || template.photo) : (draft.image || template.photo);
    const eventFields = {
      eventName: draft.eventName,
      dateOfEvent: draft.dateOfEvent,
      timeOfEvent: draft.timeOfEvent,
      addressOfEvent: draft.addressOfEvent,
      city: draft.city,
      state: draft.state,
      image,
      localCoverPending: Boolean(draft.localCoverPending && !publishExistingDesign),
      locationUrl: draft.locationUrl.trim(),
      allowCompanions: draft.allowCompanions,
      maxCompanionsPerGuest: draft.allowCompanions ? draft.maxCompanionsPerGuest : null,
      allowRsvpChanges: draft.allowRsvpChanges,
      allowOpenList: draft.allowOpenList,
      companionPolicy: draft.allowCompanions ? draft.companionPolicy : "none",
      companionNotice: draft.allowCompanions ? draft.companionNotice : "",
      rsvpDeadline: scheduleDeadline,
    };
    const parsedFields = EventSchema.omit({ published: true }).safeParse(eventFields);
    if (!parsedFields.success) { showPublicationIssue(parsedFields.error.issues[0]); return; }
    if (!validOrganizerImage(image)) { showPublicationIssue({ path: ["image"] }); return; }
    const parsedDesign = invitationDesignSchema.safeParse({ ...draft.design, attentionMessage: draft.attentionMessage });
    if (!parsedDesign.success) {
      const issue = parsedDesign.error.issues[0];
      showPublicationIssue({ path: ["design", ...issue.path], message: issue.message });
      return;
    }

    publicationInFlight.current = true;
    setSaving(true);
    try {
      // A new draft is local until it receives an event ID. Save it immediately
      // before the request, without requiring a separate user action.
      if (!initialEvent) {
        try { localStorage.setItem(storageKey, JSON.stringify({ draft: { ...draft, image: draft.localCoverPending ? "" : draft.image }, step, furthestStep, flowVersion: 2 })); }
        catch { setSaveState("error"); }
      }
      const cover = draft.localCoverPending ? await readLocalCover(imageStorageKey) : undefined;
      if (draft.localCoverPending && (!cover || !isLocalCover(cover.dataUrl))) {
        showPublicationIssue({ path: ["localCoverPending"], message: "Selecione novamente a foto neste navegador." });
        return;
      }
      const privateState = initialEvent ? await sync.flush({ ...draft, locationUrl: eventFields.locationUrl }) : null;
      const endpoint = initialEvent
        ? `/api/organizador/eventos/${initialEvent.id}/studio`
        : "/api/organizador/eventos";
      let finalImage = image;
      if (publishExistingDesign && draft.localCoverPending) {
        setUploading(true);
        setUploadProgress(0);
        finalImage = await uploadStoredCover(imageStorageKey, setUploadProgress);
      }
      const response = await fetch(endpoint, {
        method: initialEvent ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsedFields.data,
          image: finalImage,
          design: parsedDesign.data,
          gifts: draft.gifts.filter(gift => draft.design.giftsEnabled || gift.id).map((gift) => ({
            ...(initialEvent && gift.id ? { id: gift.id } : {}),
            ...giftPayload(gift),
          })),
          ...(initialEvent ? {
            invitationVersion: privateState?.invitationVersion ?? initialEvent.invitationVersion,
            publishDesign: publishExistingDesign,
            ...(privateState ? { draftVersion: privateState.version, baseFingerprint: privateState.baseFingerprint } : {}),
          } : {}),
        }),
      });
      if (response.status === 401) {
        router.replace("/entrar");
        return;
      }
      const result = await response.json() as {
        event?: { _id: string; invitationVersion?: number };
        version?: number;
        message?: string;
        issues?: StudioPublicationIssue[];
        code?: string;
      } & Partial<DraftLimitDetails>;
      if (!response.ok || !result.event?._id) {
        if (result.code === "FREE_DRAFT_LIMIT_REACHED") {
          setDraftLimitDetails({
            availableCredits: result.availableCredits ?? 0,
            publicationCreditCost: result.publicationCreditCost ?? 1,
            draftCount: result.draftCount ?? 1,
            draftLimit: result.draftLimit ?? 1,
            existingDrafts: (result.existingDrafts ?? []).filter(item => /^[a-f0-9]{24}$/i.test(item.id)),
          });
          setError("O limite de rascunhos gratuitos foi atingido. Seu convite continua salvo neste navegador.");
          return;
        }
        if (result.issues?.length) { showPublicationIssue(result.issues[0]); return; }
        throw new Error(result.message ?? "Não foi possível salvar o convite.");
      }
      const id = result.event._id;
      setCreatedEventId(id);
      if (cover && !publishExistingDesign && imageStorageKey !== pendingCoverKey(id)) {
        try { await saveLocalCover(pendingCoverKey(id), cover); }
        catch {
          try { localStorage.removeItem(storageKey); } catch { /* A cópia anterior continua recuperável. */ }
          toast.error("Evento salvo, mas não foi possível transferir a foto local. Abra a edição e selecione novamente a imagem.");
          router.replace(`/organizador/eventos/${id}/editar`);
          return;
        }
      }
      if (!draft.localCoverPending || publishExistingDesign || imageStorageKey !== pendingCoverKey(id)) {
        await removeLocalCover(imageStorageKey).catch(() => {});
      }
      try { localStorage.removeItem(storageKey); } catch { /* O evento já foi salvo no servidor. */ }
      if (publishExistingDesign) {
        toast.success("Convite publicado atualizado.");
        setNavigating(true);
        router.replace(`/organizador/eventos/${id}`);
        return;
      }
      const persisted: InvitationStudioEvent = {
        id,
        invitationVersion: result.version ?? result.event.invitationVersion ?? (initialEvent ? initialEvent.invitationVersion + 1 : 0),
        published: false,
        draft: { ...draft, image: finalImage, locationUrl: eventFields.locationUrl },
      };
      setPreparedEvent(persisted);
      // This is navigation metadata, not a competing copy of the server draft.
      // It also preserves step 8 if the user refreshes the browser.
      try {
        localStorage.setItem(`conviteplus:invitation-draft:${organizationId}:${id}`, JSON.stringify({
          flowVersion: 2, step: reviewStep, furthestStep: reviewStep,
          invitationVersion: persisted.invitationVersion, resumeReview: true,
        }));
      } catch { /* The server draft is already committed. */ }
      if (!initialEvent) {
        // Give the saved event its canonical editing URL without a page load.
        window.history.replaceState(null, "", `/organizador/eventos/${id}/editar`);
      }
      // Only an authorized monthly slot is automatic; package publication still requires consent.
      let quote: PublicationQuoteResponse;
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      try { quote = await fetchPublicationQuote(id, controller.signal); }
      catch { return; } // Keep the saved draft; confirmation can retry the quote.
      finally { window.clearTimeout(timer); }
      setPublicationQuote(quote);
      if (quote.entitlements.existingPublicationRight && quote.event?.published) {
        setNavigating(true);
        router.replace(`/organizador/eventos/${id}`);
        return;
      }
      if (canPublishWithMonthlyPlan(quote.entitlements)) {
        try {
          if (draft.localCoverPending) { setUploading(true); setUploadProgress(0); }
          const monthlyImage = draft.localCoverPending ? await uploadStoredCover(pendingCoverKey(id), setUploadProgress) : undefined;
          const response = await fetch(`/api/organizador/eventos/${encodeURIComponent(id)}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ published: true, benefitKind: "monthly", ...(monthlyImage ? { image: monthlyImage } : {}) }),
          });
          if (response.status === 401) { router.replace("/entrar"); return; }
          const result = await response.json() as { message?: string; code?: string };
          if (!response.ok) throw new Error(result.code === "PLAN_LIMIT_REACHED" ? "Seu plano atingiu o limite de eventos ativos." : result.message || "Não foi possível publicar o convite.");
          if (monthlyImage) void removeLocalCover(pendingCoverKey(id)).catch(() => {});
          try { localStorage.removeItem(`conviteplus:invitation-draft:${organizationId}:${id}`); } catch { /* Published on the server. */ }
          window.dispatchEvent(new Event("conviteplus:billing-check"));
          toast.success("Convite publicado");
          setNavigating(true);
          router.replace(`/organizador/eventos/${id}`);
        } catch (cause) {
          // A retry must reuse the persisted draft, not create a duplicate.
          resumeReview.current = true;
          setReady(false);
          setConnectedEvent(persisted);
          setPreparedEvent(null);
          setCreatedEventId("");
          setStep(reviewStep);
          setFurthestStep(reviewStep);
          history.reset();
          setError(cause instanceof Error ? cause.message : "Não foi possível publicar o convite. Tente novamente.");
        }
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o convite.");
    } finally {
      publicationInFlight.current = false;
      setSaving(false);
      setUploading(false);
    }
  }

  function closePublication() {
    if (!preparedEvent) return;
    // Close immediately and keep the review visible. Reconnect to the saved
    // event's latest CAS metadata and assigned gift IDs before enabling edits.
    resumeReview.current = true;
    setReady(false);
    setConnectedEvent(preparedEvent);
    setPreparedEvent(null);
    setPublicationQuote(null);
    setCreatedEventId("");
    setStep(reviewStep);
    setFurthestStep(reviewStep);
    history.reset();
  }

  if (navigating) return <EventOverviewSkeleton />;

  return (
    <section className={`studio-shell ${styles.shell}`}>
      <h1 className="sr-only">Estúdio do convite</h1>
      <ol ref={stepperRef} aria-label="Etapas do convite" className="studio-stepper">
        {steps.map((label, index) => {
          const current = index === step;
          const completed = index < furthestStep && !current;
          return (
            <li key={label}>
              <ControlButton
                type="button"
                aria-current={current ? "step" : undefined}
                disabled={!ready || saving || Boolean(createdEventId) || index > furthestStep}
                onClick={() => goTo(index)}
                className={current ? "is-current" : completed ? "is-complete" : ""}
              >
                <span className="studio-stepper__number">
                  {completed ? <Check aria-hidden="true" className="size-4" /> : index + 1}
                </span>
                <span>{label}</span>
              </ControlButton>
            </li>
          );
        })}
      </ol>

      <StudioDraftToolbar editing={editing} status={!ready && sync.status !== "error" ? "loading" : !editing && saveState === "saving" ? "saving" : sync.status}
        message={sync.message} savedAt={sync.metadata?.updatedAt ?? localSavedAt}
        busy={!ready || saving || uploading || Boolean(createdEventId)} localError={saveState === "error"}
        onRestart={restartStudio}
        onPreview={() => { setEffectRun(0); setOpeningRun(run => run + 1); setPreviewOpen(true); }}
        needsReconnect={(!ready && saveState === "error") || (editing && sync.status === "error" && !sync.metadata)} />

      <div className="studio-workspace">
        <form onSubmit={submit} className="studio-panel">
          <div className="studio-stage-content" ref={contentRef} tabIndex={0} role="region" aria-label={steps[step]}>
            <fieldset disabled={!ready || saving || uploading || Boolean(createdEventId)} className="studio-stage-fields">
            {step === 0 && (
              <>
                <div className="studio-occasion-grid">
                  {OCCASION_CATALOG.map(({ id, label }) => (
                    <ControlButton
                      aria-pressed={draft.occasionSelected && draft.design.occasion === id}
                      className="studio-occasion-card"
                      key={id}
                      onClick={() => selectOccasion(id)}
                      type="button"
                    >
                      <span aria-hidden="true" className="studio-occasion-card__icon">{occasionIcons[id] ?? "🎉"}</span>
                      <strong>{label}</strong>
                    </ControlButton>
                  ))}
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="studio-catalog-toolbar">
                  <Select aria-label="Filtro de modelos" value={catalogFilter} className="studio-catalog-filter" onChange={event => {
                    const value = STUDIO_CATALOG_FILTERS.find(item => item.id === event.target.value);
                    if (value) setCatalogFilter(value.id);
                  }}>
                    {STUDIO_CATALOG_FILTERS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </Select>
                  <Button onClick={fillExample} size="sm" type="button" variant="ghost">Usar exemplo</Button>
                </div>
                <div className="min-w-0" aria-label="Modelos de convite"><TemplateGallery
                  templates={visibleTemplates}
                  groupByCategory={catalogFilter === "all" || (catalogFilter === "recommended" && draft.design.occasion === "outros")}
                  selected={draft.templateSelected ? draft.design.template : null}
                  onSelect={selectTemplate}
                /></div>
                {savedTemplates.length > 0 && (
                  <div className="studio-saved-models">
                    <h2 className="text-sm font-semibold">Meus modelos salvos</h2>
                    <p className="text-xs text-app-ink-muted">
                      Reutiliza somente visual, textos e perguntas. Os dados deste evento permanecem intactos.
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {savedTemplates.map((item) => (
                        <ControlButton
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
                        </ControlButton>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 2 && (
              <>
                <section className="studio-details-panel">
                  <h2>Informações principais</h2>
                  <Field htmlFor={inputId("eventName")} label="Nome do evento" required>
                    <Input id={inputId("eventName")} maxLength={120} required value={draft.eventName} onChange={(event) => update({ eventName: event.target.value })} placeholder={occasion.example.title} />
                  </Field>
                  <Field htmlFor={inputId("subtitle")} label="Subtítulo (opcional)">
                    <Input id={inputId("subtitle")} maxLength={120} placeholder="Você está convidado" value={draft.design.subtitle} onChange={(event) => update({ design: { ...draft.design, subtitle: event.target.value } })} />
                  </Field>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 [&>*]:min-w-0">
                    <Field htmlFor={inputId("ageValue")} label="Idade (opcional)">
                      <Input id={inputId("ageValue")} type="number" inputMode="numeric" min={1} max={999} step={1} placeholder="Ex.: 2" value={draft.design.ageValue ?? ""} onChange={event => { const raw = event.target.value; const age = Number(raw); if (raw === "" || (Number.isInteger(age) && age >= 1 && age <= 999)) update({ design: { ...draft.design, ageValue: raw === "" ? undefined : age } }); }} />
                    </Field>
                    <Field htmlFor={inputId("ageUnit")} label="Unidade da idade">
                      <Select id={inputId("ageUnit")} value={draft.design.ageUnit ?? "years"} onChange={event => update({ design: { ...draft.design, ageUnit: event.target.value === "months" ? "months" : "years" } })}>
                        <option value="years">Anos</option>
                        <option value="months">Meses</option>
                      </Select>
                    </Field>
                  </div>
                  <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] [&>*]:min-w-0 [&_input]:min-w-0">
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
                      <TimePicker
                        aria-invalid={scheduleIssue?.field === "timeOfEvent"}
                        id={inputId("timeOfEvent")}
                        min={draft.dateOfEvent === today ? currentTime : undefined}
                        onValueChange={updateEventTime}
                        required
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
                  <Field htmlFor={inputId("locationUrl")} label="Link do Google Maps" error={locationIssue || undefined} hint="Opcional. Adiciona o botão de localização ao convite.">
                    <Input id={inputId("locationUrl")} type="url" maxLength={2048} aria-invalid={Boolean(locationIssue)} value={draft.locationUrl} onChange={(event) => update({ locationUrl: event.target.value })} />
                  </Field>

                  <h2>Textos e orientações</h2>
                  <RichTextEditor disabled={!ready || saving || uploading} id={inputId("message")} label="Mensagem aos convidados (opcional)" value={draft.design.messageRich} fallback={draft.design.message} placeholder={occasion.example.message} onChange={(messageRich,message)=>update({design:{...draft.design,messageRich,message:message.slice(0,10000)}})} />
                  <RichTextEditor disabled={!ready || saving || uploading} id={inputId("description")} label="Descrição do evento (opcional)" value={draft.design.descriptionRich} onChange={descriptionRich=>update({design:{...draft.design,descriptionRich}})} />

                    <Field htmlFor={inputId("attentionMessage")} label="Orientações adicionais (opcional)" hint="Traje, entrada, estacionamento ou outra orientação.">
                      <Textarea id={inputId("attentionMessage")} rows={2} className="min-h-20" placeholder="Ex.: Traje social, estacionamento disponível." maxLength={500} value={draft.attentionMessage} onChange={(event) => update({ attentionMessage: event.target.value })} />
                    </Field>

                 </section>
               </>
             )}

            {step === 3 && (
              <>
                <section className="studio-details-panel">
                  <label className="studio-toggle"><ControlInput type="checkbox" checked={Boolean(draft.rsvpDeadline)} onChange={event => event.target.checked ? updateDeadlineDate(draft.dateOfEvent) : update({ rsvpDeadline: "" })} disabled={!draft.dateOfEvent} /><span><span className="block">Definir prazo de resposta</span><span className="block text-xs font-normal text-app-ink-muted">Limita até quando os convidados podem responder ao convite.</span></span></label>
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
                        <TimePicker
                          aria-invalid={scheduleIssue?.field === "rsvpDeadline"}
                          disabled={!draft.rsvpDeadline}
                          id={inputId("deadline-time")}
                          min={draft.rsvpDeadline.slice(0, 10) === today ? currentTime : undefined}
                          max={draft.rsvpDeadline.slice(0, 10) === draft.dateOfEvent ? draft.timeOfEvent || undefined : undefined}
                          onValueChange={updateDeadlineTime}
                          className="min-w-0 px-2 h-11" value={draft.rsvpDeadline.slice(11, 16)}
                        />
                      </Field>
                    </div>)}
                </section>
                <section className="studio-details-panel">
                  <h2>Participação dos convidados</h2>
                  <div className="studio-tab-panel">
                    <label className="studio-toggle">
                      <ControlInput checked={draft.allowCompanions} onChange={(event) => update({ allowCompanions: event.target.checked })} type="checkbox" />
                      <span><span className="block">Permitir acompanhantes</span><span className="block text-xs font-normal text-app-ink-muted">Autoriza convidados a informar outras pessoas que irão com eles.</span></span>
                    </label>
                    {draft.allowCompanions && (
                      <div className="studio-participation-box">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field htmlFor={inputId("companionLimit")} label="Limite total de pessoas" error={companionIssue || undefined} hint="Inclui o convidado principal, adultos e crianças.">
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
                            <MarkdownTextarea id={inputId("companionNotice")} label="Regra personalizada" hideLabel maxLength={2000} onChange={companionNotice => update({ companionNotice })} value={draft.companionNotice} />
                          </Field>
                        )}
                      </div>
                    )}
                    <div className="studio-checks">
                      <label><ControlInput checked={draft.allowRsvpChanges} onChange={(event) => update({ allowRsvpChanges: event.target.checked })} type="checkbox" /><span><span className="block">Permitir alterar a resposta</span><span className="block text-xs font-normal text-app-ink-muted">Permite revisar uma confirmação de presença já enviada.</span></span></label>
                      <label><ControlInput checked={draft.allowOpenList} onChange={(event) => update({ allowOpenList: event.target.checked })} type="checkbox" /><span><span className="block">Receber pedidos na lista aberta</span><span className="block text-xs font-normal text-app-ink-muted">Permite receber solicitações de pessoas que ainda não estão na lista de convidados.</span></span></label>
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
                              <label className="studio-toggle"><ControlInput checked={question.required} onChange={(event) => update({ design: { ...draft.design, questions: draft.design.questions.map((item) => item.id === question.id ? { ...item, required: event.target.checked } : item) } })} type="checkbox" />Obrigatória</label>
                              <Button aria-label={`Remover pergunta ${index + 1}`} onClick={() => update({ design: { ...draft.design, questions: draft.design.questions.filter(({ id }) => id !== question.id) } })} size="icon" type="button" variant="ghost"><Trash2 /></Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </details>
                    <small className="text-app-ink-muted">Limites, permissões e demais regras continuam validados pelo servidor.</small>
                   </div>
                 </section>
                 <section className="studio-details-panel">
                   <h2>Blocos visíveis no convite</h2>
                   <p className="text-sm text-app-ink-muted">Escolha quais informações serão exibidas aos convidados. Desativar um bloco não apaga os dados preenchidos.</p>
                   <fieldset id={inputId("visible-blocks")} tabIndex={-1} className="grid min-w-0 gap-3">
                     <legend className="sr-only">Informações exibidas no convite</legend>
                     {([
                       ["message", "Mensagem e descrição", "Exibe a mensagem aos convidados e a descrição do evento, quando preenchidas."],
                       ["schedule", "Data e horário", "Exibe a data, o horário e a contagem regressiva conforme o modo de data escolhido."],
                       ["venue", "Local do evento", "Exibe o endereço e, quando disponível, o link de localização."],
                     ] as const).map(([block, label, description]) => (
                       <label key={block} className="flex min-w-0 items-start gap-3 rounded-app-xl border border-app-line p-3">
                         <ControlInput
                           className="mt-1 shrink-0"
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
                         <span className="min-w-0">
                           <span className="block text-sm font-semibold">{label}</span>
                           <span className="mt-1 block text-xs leading-relaxed text-app-ink-muted">{description}</span>
                         </span>
                       </label>
                     ))}
                   </fieldset>
                   <p className="text-xs text-app-ink-muted">Mantenha pelo menos um bloco visível. As opções de participação e confirmação de presença não são alteradas por estes seletores.</p>
                 </section>
               </>
             )}

            {step === 4 && (
              <>
                <section className="studio-details-panel">
                  <ControlInput ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} />
                  {fixedThemeArt && <p className="text-sm text-app-ink-muted">A capa da Galinha Pintadinha permanece em largura total. A foto opcional aparece centralizada, em uma moldura circular própria acima do título.</p>}
                  {draft.localCoverPending && !isLocalCover(draft.image) ? (
                    <p role="alert" className="rounded-xl bg-app-danger-soft p-3 text-sm">A imagem local não está disponível neste navegador. Escolha a foto novamente ou selecione uma da biblioteca.</p>
                  ) : (
                    <div className="grid gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fixedThemeArt ? (themedPortrait || template.photo) : (draft.image || template.photo)} alt={fixedThemeArt ? (themedPortrait ? "Foto da criança selecionada" : "Arte fixa do tema Galinha Pintadinha") : "Imagem selecionada para o convite"} className="mx-auto block max-h-72 w-full max-w-sm rounded-app-xl bg-app-surface-muted object-contain" />
                      {(!fixedThemeArt || themedPortrait) && <Button type="button" variant="outline" onClick={() => setCropFile(cropOriginal.current ?? (fixedThemeArt ? (themedPortrait || template.photo) : (draft.image || template.photo)))}><Pencil />Ajustar recorte</Button>}
                    </div>
                  )}
                  <div className={fixedThemeArt ? "grid gap-2" : "grid grid-cols-2 gap-2"}>
                    <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => fileRef.current?.click()}><ImagePlus />{fixedThemeArt ? (themedPortrait ? "Trocar foto da criança" : "Adicionar foto da criança") : "Minha galeria"}</Button>
                    {!fixedThemeArt && <Button type="button" variant="outline" className="h-auto min-h-12 whitespace-normal" onClick={() => setShowLibrary(value => !value)}><Upload />Imagens do sistema</Button>}
                  </div>
                  {!fixedThemeArt && showLibrary && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {Array.from(new Map(INVITATION_TEMPLATE_CATALOG.map(item => [item.photo, item])).values()).map(item => <ControlButton type="button" key={item.photo} aria-pressed={draft.image === item.photo} onClick={() => chooseLibraryImage(item.photo)} className="overflow-hidden rounded-app-lg border border-app-line p-1 text-left"><span role="img" aria-label={item.label} className="block aspect-[4/3] rounded-lg bg-cover bg-center" style={{ backgroundImage: "url(" + JSON.stringify(item.photo) + ")" }} /><span className="block truncate px-1 py-1 text-xs">{item.label}</span></ControlButton>)}
                  </div>}
                  {(fixedThemeArt ? (themedPortrait || draft.localCoverPending) : (draft.image || draft.localCoverPending)) && <Button type="button" variant="ghost" onClick={() => chooseLibraryImage("")}><Trash2 />{fixedThemeArt ? "Remover foto" : "Usar imagem padrão do modelo"}</Button>}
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
                  <div className="studio-tab-panel">
                    <StudioVisualSelectors design={draft.design} onChange={design => update({ design })} />
                    {<StudioExperienceSelectors design={draft.design} onChange={design => {
                      update({ design });
                    }} />}
                    {<div className="grid min-w-0 gap-3">
                      <Field htmlFor={inputId("effect")} label="Efeito de confirmação">
                        <Select id={inputId("effect")} value={draft.design.effect} onChange={(event) => update({ design: { ...draft.design, effect: event.target.value as InvitationEffect } })}>
                          {INVITATION_EFFECTS.map((value) => <option key={value} value={value}>{effectLabels[value]}</option>)}
                        </Select>
                      </Field>
                      {draft.design.effect === "fireworks" && (
                        <Field label="Cores dos fogos" htmlFor={inputId("fireworksColor")}>
                          <Select id={inputId("fireworksColor")} value={draft.design.fireworksColor} onChange={event => update({ design: { ...draft.design, fireworksColor: event.target.value as InvitationDesign["fireworksColor"] } })}>
                            <option value="multi">Multicoloridos</option>
                            <option value="gold">Dourados</option>
                            <option value="palette">Cor da paleta</option>
                          </Select>
                        </Field>
                      )}
                    </div>}
                    <p className={`studio-contrast ${contrast >= 4.5 ? "is-good" : "is-low"}`}>
                      {contrast >= 4.5 ? <Check /> : <CircleAlert />} Contraste {contrast.toFixed(1)}:1 · {contrast >= 4.5 ? "adequado" : "aumente o contraste"}
                    </p>
                  </div>

              </>
            )}

            {step === 6 && (
              <>
                <section className="studio-details-panel">
                  <label className="studio-toggle"><ControlInput checked={draft.design.giftsEnabled} onChange={event => update({ design: { ...draft.design, giftsEnabled: event.target.checked } })} type="checkbox" />Adicionar lista de presentes</label>
                    {draft.design.giftsEnabled && (
                      <div className="studio-advanced">
                        <h2 className="p-3">Presentes do convite · {draft.gifts.length}</h2>
                        <div className="studio-advanced__body">
                          <Button disabled={draft.gifts.length >= 100} onClick={()=>setGiftEditor({})} type="button">+ Adicionar presente</Button>
                          {!draft.gifts.length&&<p className="rounded-xl border border-dashed border-app-line p-4 text-sm text-app-ink-muted">Adicione presentes físicos ou contribuições via Pix.</p>}
                          <div className="grid gap-3 sm:grid-cols-2">
                          {draft.gifts.map((gift,index)=><div className="studio-repeatable" key={gift.id??index}>
                            <GiftItemSummary item={gift}/>
                            <div className="flex flex-wrap gap-2"><Button size="sm" type="button" variant="outline" onClick={()=>setGiftEditor({index})}>Editar</Button><Button size="sm" type="button" variant="ghost" disabled={Boolean((gift.reserved??0)+(gift.received??0))} onClick={()=>update({gifts:draft.gifts.filter((_,i)=>i!==index)})}>Remover</Button></div>
                          </div>)}
                          </div>
                        </div>
                      </div>
                    )}
                  {!draft.design.giftsEnabled && <p className="text-sm text-app-ink-muted">Você pode pular esta etapa sem adicionar presentes.</p>}
                </section>
              </>
            )}

            {step === reviewStep && (
              <>
                {missing.length ? (
                  <div className="studio-review-alert" role="alert">
                    <p className="font-semibold">Ainda faltam informações obrigatórias:</p>
                    <ul className="mt-2 list-disc pl-5">
                      {missing.map((item) => (
                        <li key={item}>
                          <ControlButton
                            className="underline underline-offset-2"
                            onClick={() => goTo(item === "Ocasião" ? 0 : item === "Modelo" ? 1 : item === "Imagem local" ? 4 : 2)}
                            type="button"
                          >
                            {item}
                          </ControlButton>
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
                  {published
                    ? "As alterações são salvas em privado. Atualizar mantém o mesmo link."
                    : "Seu rascunho é salvo automaticamente. Publique quando estiver pronto."}
                </p>
              </>
            )}

            {uploading && <p role="status" className="text-sm text-app-ink-muted">Enviando imagem · {uploadProgress}%</p>}
            {error && !draftLimitDetails && <p data-studio-error role="alert" className="rounded-xl bg-app-danger-soft px-4 py-3 text-sm text-app-danger-ink">{error}</p>}
            {error && draftLimitDetails && (
              <section data-studio-error className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-4">
                <p role="alert" className="font-semibold text-app-danger-ink">Limite de rascunhos gratuitos</p>
                <p className="text-sm text-app-ink-muted">Não há nenhum campo do convite para corrigir. Você já possui {draftLimitDetails.draftCount} rascunho(s) na conta (limite gratuito: {draftLimitDetails.draftLimit}). As alterações desta criação continuam neste navegador.</p>
                <dl className="grid gap-2 rounded-xl bg-app-surface-muted p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2"><dt>Saldo disponível</dt><dd className="font-semibold">{draftLimitDetails.availableCredits} crédito(s)</dd></div>
                  <div className="flex flex-wrap justify-between gap-2"><dt>Custo para publicar</dt><dd className="font-semibold">{draftLimitDetails.publicationCreditCost} crédito(s)</dd></div>
                  <div className="flex flex-wrap justify-between gap-2"><dt>Créditos que faltam</dt><dd className="font-semibold">{Math.max(0, draftLimitDetails.publicationCreditCost - draftLimitDetails.availableCredits)}</dd></div>
                </dl>
                {draftLimitDetails.existingDrafts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold">Continuar um rascunho da sua conta</p>
                    {draftLimitDetails.existingDrafts.map(item => (
                      <Link key={item.id} href={`/organizador/eventos/${item.id}/editar`} className="flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-app-line px-3 py-2 text-sm font-medium">
                        <span className="min-w-0 break-words">{item.eventName || "Convite sem nome"}</span><span className="shrink-0 text-app-brand-ink">Editar <ArrowRight className="inline size-4" aria-hidden="true" /></span>
                      </Link>
                    ))}
                  </div>
                )}
                <Link href="/organizador/assinatura/ofertas?tipo=creditos" className="flex min-h-11 items-center justify-center rounded-xl bg-app-brand px-3 py-2 text-center text-sm font-semibold text-app-brand-fg">Adicionar créditos</Link>
                <Link href="/organizador/eventos" className="block py-2 text-center text-sm font-semibold text-app-brand-ink">Ver meus eventos</Link>
                <p className="text-xs text-app-ink-muted">Após resolver, retorne à criação neste mesmo navegador e clique em Publicar convite. Nenhum crédito foi consumido.</p>
              </section>
            )}
            </fieldset>
            </div>
            <div className="studio-navigation">
              {step > 0 ? <Button disabled={!ready || saving || uploading || Boolean(createdEventId)} onClick={() => goTo(step - 1)} type="button" variant="outline"><ArrowLeft />Voltar</Button> : <span />}
              <span className="studio-navigation__progress">{step + 1} de {steps.length}</span>
              <Button disabled={saving || uploading || !ready || Boolean(createdEventId)} type={step === reviewStep ? "button" : "submit"} onClick={step === reviewStep ? () => void preparePublication() : undefined}>
                {saving && <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
                {saving ? (step === reviewStep ? (published ? "Atualizando…" : "Publicando…") : "Aguarde…") : step === reviewStep ? (published ? "Atualizar convite" : "Publicar convite") : step === 6 && !draft.design.giftsEnabled ? "Pular etapa" : "Continuar"}
                {!saving && step < reviewStep && <ArrowRight />}
              </Button>
            </div>
        </form>

      </div>

      {giftEditor&&<GiftEditor item={giftEditor.index===undefined?undefined:draft.gifts[giftEditor.index]} onClose={()=>setGiftEditor(null)} onSave={gift=>{update({gifts:giftEditor.index===undefined?[...draft.gifts,gift]:draft.gifts.map((item,index)=>index===giftEditor.index?gift:item)});}}/>}
      {cropFile && <StudioImageCrop file={cropFile} squareOnly={fixedThemeArt} onClose={() => setCropFile(null)} onApply={applyCrop} />}
      {previewOpen && <StudioPreviewModal open={previewOpen} onOpenChange={setPreviewOpen} event={previewEvent}
        openingRun={openingRun} effectRun={effectRun} canTestEffect={draft.design.effect !== "none"}
        canReplay={Boolean(draft.design.opening && draft.design.opening !== "none")}
        onTestEffect={() => setEffectRun(run => run + 1)} onReplay={() => { setEffectRun(0); setOpeningRun(run => run + 1); }} />}
      {createdEventId && preparedEvent && !published && !saving && (
        <PublicationPaywall
          eventId={createdEventId}
          initialQuote={publicationQuote}
          onOpenChange={(open) => { if (!open) closePublication(); }}
          onPublished={() => {
            try { localStorage.removeItem(`conviteplus:invitation-draft:${organizationId}:${createdEventId}`); } catch { /* Published on the server. */ }
            setNavigating(true);
            router.replace(`/organizador/eventos/${createdEventId}`);
          }}
          cancelLabel="Voltar à edição"
          open
        />
      )}
    </section>
  );
}
