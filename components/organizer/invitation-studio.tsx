"use client";
import type { StudioDraft as Draft } from "@/lib/studio-draft-types";
import { StudioDraftToolbar } from "@/components/organizer/studio-draft-toolbar";
import { TemplateGallery } from "@/components/organizer/studio-template-gallery";
import { useStudioDraft } from "@/components/organizer/use-studio-draft";
import { useStudioHistory } from "@/components/organizer/use-studio-history";
import { effectLabels, ornamentLabels, occasionIcons, emptyDraft } from "@/components/organizer/studio-defaults";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import {TimePicker} from "@/components/ui/time-picker";
import styles from "./invitation-studio.module.css";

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
import { fetchPublicationQuote, type PublicationQuoteResponse } from "@/components/billing/publication-visual";
import { StudioExperienceSelectors } from "@/components/organizer/studio-experience-selectors";
import { GiftEditor, giftPayload } from "@/components/organizer/gift-editor";
import { GiftItemSummary } from "@/components/gift-list";
import { StudioVisualSelectors } from "@/components/organizer/studio-visual-selectors";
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
  INVITATION_EFFECTS,
  INVITATION_ORNAMENTS,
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
import { RichTextEditor } from "@/components/ui/rich-text/rich-text-editor";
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
  const [recoveryAvailable, setRecoveryAvailable] = useState(false);
  const [saveState, setSaveState] = useState<"saving" | "saved" | "error">("saved");
  const [localSavedAt, setLocalSavedAt] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState("");
  const [giftEditor, setGiftEditor] = useState<{ index?: number } | null>(null);
  const [effectRun, setEffectRun] = useState(0);
  const [openingRun, setOpeningRun] = useState(0);
  const [previewAction, setPreviewAction] = useState<"opening" | "effect">("opening");
  function replayOpening() { setPreviewAction("opening"); setOpeningRun(value => value + 1); }
  function testEffect() { setPreviewAction("effect"); setEffectRun(value => value + 1); }
  const [savedTemplates, setSavedTemplates] = useState<{ id: string; name: string; design: InvitationDesign }[]>([]);
  const [customizeTab, setCustomizeTab] = useState<"appearance" | "content">("appearance");
  const [catalogFilter, setCatalogFilter] = useState<"recommended" | "all">("recommended");
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop">("mobile");
  const [zoomedTemplate, setZoomedTemplate] = useState<InvitationTemplateId | null>(null);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [createdEventId, setCreatedEventId] = useState("");
  const [publishAfterCreation, setPublishAfterCreation] = useState(false);
  const [preparedQuote, setPreparedQuote] = useState<Promise<PublicationQuoteResponse>>();
  const finalizing = useRef(false);
  const sync = useStudioDraft({ eventId: initialEvent?.id, draft, ready, paused: saving });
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
      let hydrated = false;
      try {
        let saved: { draft?: Draft; step?: number; furthestStep?: number; invitationVersion?: number; flowVersion?: number; draftVersion?: number; baseFingerprint?: string } | null = null;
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
          if (active) setRecoveryAvailable(true);
          if (JSON.stringify(saved.draft) !== JSON.stringify(loaded.draft)) toast.info("Carregamos o rascunho mais recente. A cópia anterior deste navegador foi preservada.");
        }
        if (active) { try { setRecoveryAvailable(Boolean(localStorage.getItem(`${storageKey}:recovery`))); } catch { /* Storage is optional. */ } }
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
        if (saved?.draft && design && compatibleEdit) {
          const migrate = (value: number) => saved.flowVersion === 2 ? value : ([0, 2, 1, 5, 7][value] ?? 0);
          const restoredStep = Math.min(Math.max(migrate(saved.step ?? 0), 0), reviewStep);
          setStep(restoredStep);
          setFurthestStep(Math.max(restoredStep, Math.min(saved.flowVersion === 2 ? migrate(saved.furthestStep ?? 0) : ([0, 2, 3, 6, 7][saved.furthestStep ?? 0] ?? 0), reviewStep)));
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
  }, [initialEvent, storageKey, imageStorageKey, initializeDraft]);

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
  }, [draft, step, furthestStep, ready, storageKey, initialEvent?.invitationVersion, sync.metadata]);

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
    if (!ready || saving || uploading || (direction === "undo" ? !history.canUndo : !history.canRedo)) return;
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
    if (next.design.opening !== draft.design.opening) replayOpening();
  }

  function downloadRecovery() {
    const copy = localStorage.getItem(`${storageKey}:recovery`); if (!copy) return;
    const url = URL.createObjectURL(new Blob([copy], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = "copia-do-rascunho.json"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function restoreCurrent() {
    setSaving(true);
    try {
      const restored = await sync.restore();
      if (restored) { setDraft(restored); history.reset(); setError(""); localStorage.removeItem(storageKey); }
    } finally { setSaving(false); }
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((!event.ctrlKey && !event.metaKey) || event.altKey || saving || uploading || !ready) return;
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
        ...designForTemplate(draft.design, value, draft.templateSelected),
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
    if (finalizing.current || saving || uploading || createdEventId) return;
    finalizing.current = true;
    setSaving(true);
    setError("");
    try {
      const privateState = initialEvent ? await sync.flush(draft) : null;
      if (initialEvent && !publishAfter) {
        router.replace(`/organizador/eventos/${initialEvent.id}`);
        toast.success("Rascunho salvo. Publique quando terminar de revisar.");
        return;
      }
      const endpoint = initialEvent
        ? `/api/organizador/eventos/${initialEvent.id}/studio`
        : "/api/organizador/eventos";
      const publishExistingDesign = Boolean(
        initialEvent && published && publishAfter,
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
        event?: { _id: string };
        message?: string;
        issues?: { message: string }[];
      };
      if (!response.ok || !result.event?._id) {
        throw new Error(result.message ?? result.issues?.[0]?.message ?? "Não foi possível salvar o convite.");
      }
      const quoteRequest = publishAfter && !publishExistingDesign ? fetchPublicationQuote(result.event._id) : undefined;
      // The quote can arrive while the browser transfers the local cover.
      void quoteRequest?.catch(() => {});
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
        void removeLocalCover(imageStorageKey).catch(() => {});
      }
      try { localStorage.removeItem(storageKey); } catch { /* Server already saved the event. */ }
      setFinalizeOpen(false);
      if (initialEvent && publishExistingDesign) {
        router.replace(`/organizador/eventos/${initialEvent.id}`);
        toast.success("Convite publicado atualizado.");
        return;
      }
      if (publishAfter) {
        setPreparedQuote(quoteRequest);
        setCreatedEventId(result.event._id);
        setPublishAfterCreation(true);
        return;
      }
      router.replace(`/organizador/eventos/${result.event._id}`);
      toast.success(editing ? "Alterações salvas." : "Convite salvo como rascunho.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o convite.");
    } finally {
      finalizing.current = false;
      setSaving(false);
      setUploading(false);
    }
  }

  return (
    <section className={`studio-shell ${styles.shell}`}>
      <ol ref={stepperRef} aria-label="Etapas do convite" className="studio-stepper">
        {steps.map((label, index) => {
          const current = index === step;
          const completed = index < furthestStep && !current;
          return (
            <li key={label}>
              <ControlButton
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
              </ControlButton>
            </li>
          );
        })}
      </ol>

      <StudioDraftToolbar editing={editing} published={published} status={!ready && sync.status !== "error" ? "loading" : !editing && saveState === "saving" ? "saving" : sync.status}
        message={sync.message} savedAt={sync.metadata?.updatedAt ?? localSavedAt} hasChanges={sync.hasChanges} busy={!ready || saving || uploading}
        localError={saveState === "error"} localCover={draft.localCoverPending ?? false}
        canUndo={history.canUndo} canRedo={history.canRedo} onUndo={() => void applyHistory("undo")}
        onRedo={() => void applyHistory("redo")} onSave={savePrivateDraft} onRestore={restoreCurrent} recoveryAvailable={recoveryAvailable} onDownloadRecovery={downloadRecovery}
        needsReconnect={(!ready && saveState === "error") || (editing && sync.status === "error" && !sync.metadata)}
        viewControls={<div className="studio-mobile-preview-switch">
          <Button type="button" size="sm" className="min-h-11 px-2" disabled={!ready || saving || uploading} variant={!preview ? "default" : "outline"} aria-pressed={!preview} onClick={() => setPreview(false)}><Pencil aria-hidden="true" />Editar</Button>
          <Button type="button" size="sm" className="min-h-11 px-2" disabled={!ready || saving || uploading} variant={preview ? "default" : "outline"} aria-pressed={preview} onClick={() => { replayOpening(); setPreview(true); }}><Eye aria-hidden="true" />Prévia</Button>
        </div>} />

      <div className={`studio-workspace ${!preview ? "studio-workspace--split" : ""} ${preview ? "studio-workspace--preview" : ""}`}>
        <form onSubmit={submit} className={`${preview ? "hidden" : ""}`}>
          <fieldset disabled={!ready || saving || uploading} className="studio-panel">
            {step === 0 && (
              <>
                <div className="studio-heading">
                  <p>Etapa 1 de 8 · Começar</p>
                  <h1>Qual é a celebração?</h1>
                  <span>Escolha a ocasião. Você poderá definir o estilo depois.</span>
                </div>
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
                <div>
                  <div className="studio-heading">
                    <p>Etapa 2 de 8 · Galeria</p>
                    <h1>Encontre seu estilo</h1>
                    <span>Cada modelo tem uma composição própria, não apenas outra cor.</span>
                  </div>
                </div>
                <div className="studio-catalog-toolbar">
                  <div className="studio-tabs" role="tablist" aria-label="Filtro de modelos">
                    <ControlButton aria-pressed={catalogFilter === "recommended"} className="studio-tab" onClick={() => setCatalogFilter("recommended")} type="button">Recomendados</ControlButton>
                    <ControlButton aria-pressed={catalogFilter === "all"} className="studio-tab" onClick={() => setCatalogFilter("all")} type="button">Todos os estilos</ControlButton>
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
                  <Field htmlFor={inputId("locationUrl")} label="Link do Google Maps" hint="Opcional. Adiciona o botão de localização ao convite.">
                    <Input id={inputId("locationUrl")} type="url" value={draft.locationUrl} onChange={(event) => update({ locationUrl: event.target.value })} />
                  </Field>

                  <h2>Textos e orientações</h2>
                  <RichTextEditor id={inputId("message")} label="Mensagem aos convidados (opcional)" value={draft.design.messageRich} fallback={draft.design.message} placeholder={occasion.example.message} onChange={(messageRich,message)=>update({design:{...draft.design,messageRich,message:message.slice(0,10000)}})} />
                  <RichTextEditor id={inputId("description")} label="Descrição do evento (opcional)" value={draft.design.descriptionRich} onChange={descriptionRich=>update({design:{...draft.design,descriptionRich}})} />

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
                  <label className="studio-toggle"><ControlInput type="checkbox" checked={Boolean(draft.rsvpDeadline)} onChange={event => event.target.checked ? updateDeadlineDate(draft.dateOfEvent) : update({ rsvpDeadline: "" })} disabled={!draft.dateOfEvent} />Definir prazo de resposta</label>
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
                      <label><ControlInput checked={draft.allowRsvpChanges} onChange={(event) => update({ allowRsvpChanges: event.target.checked })} type="checkbox" />Permitir alterar a resposta</label>
                      <label><ControlInput checked={draft.allowOpenList} onChange={(event) => update({ allowOpenList: event.target.checked })} type="checkbox" />Receber pedidos na lista aberta</label>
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
               </>
             )}

            {step === 4 && (
              <>
                <div className="studio-heading"><p>Etapa 5 de 8 · Imagens</p><h1>Escolha a imagem do convite</h1><span>Use sua galeria ou uma foto disponível no ConvitePlus.</span></div>
                <section className="studio-details-panel">
                  <ControlInput ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} />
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
                    {Array.from(new Map(INVITATION_TEMPLATE_CATALOG.map(item => [item.photo, item])).values()).map(item => <ControlButton type="button" key={item.photo} aria-pressed={draft.image === item.photo} onClick={() => chooseLibraryImage(item.photo)} className="overflow-hidden rounded-app-lg border border-app-line p-1 text-left"><span role="img" aria-label={item.label} className="block aspect-[4/3] rounded-lg bg-cover bg-center" style={{ backgroundImage: "url(" + JSON.stringify(item.photo) + ")" }} /><span className="block truncate px-1 py-1 text-xs">{item.label}</span></ControlButton>)}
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
                    <ControlButton
                      aria-pressed={customizeTab === value}
                      className="studio-tab"
                      key={value}
                      onClick={() => setCustomizeTab(value)}
                      type="button"
                    >
                      {label}
                    </ControlButton>
                  ))}
                </div>

                {customizeTab === "appearance" && (
                  <div className="studio-tab-panel">
                    <Field htmlFor={inputId("subtitle")} label="Subtítulo (opcional)">
                      <Input id={inputId("subtitle")} maxLength={120} placeholder="Você está convidado" value={draft.design.subtitle} onChange={(event) => update({ design: { ...draft.design, subtitle: event.target.value } })} />
                    </Field>
                    <StudioVisualSelectors design={draft.design} onChange={design => update({ design })} />
                    {<StudioExperienceSelectors design={draft.design} onChange={design => {
                      update({ design });
                      if (design.opening !== draft.design.opening) replayOpening();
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
                      <Button type="button" variant="outline" className="w-full sm:w-fit" disabled={draft.design.effect === "none"} onClick={() => {
                        setPreview(true);
                        testEffect();
                        window.scrollTo({ top: 0, behavior: "instant" });
                      }}><Sparkles aria-hidden="true" />Testar efeito</Button>
                    </div>}
                    <p className={`studio-contrast ${contrast >= 4.5 ? "is-good" : "is-low"}`}>
                      {contrast >= 4.5 ? <Check /> : <CircleAlert />} Contraste {contrast.toFixed(1)}:1 · {contrast >= 4.5 ? "adequado" : "aumente o contraste"}
                    </p>
                    {<p className="text-xs text-app-ink-muted">Teste o efeito na prévia, sem enviar nenhuma confirmação real.</p>}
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
                          <ControlInput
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
                  {editing
                    ? "O rascunho é salvo automaticamente. Confira a prévia antes de atualizar o convite."
                    : "Criar e salvar é gratuito. Você poderá publicar com seu plano ou créditos depois da revisão."}
                </p>
              </>
            )}

            {error && <p role="alert" className="rounded-xl bg-app-danger-soft px-4 py-3 text-sm text-app-danger-ink">{error}</p>}
            <div className="studio-navigation">
              {step > 0 ? <Button onClick={() => goTo(step - 1)} type="button" variant="outline"><ArrowLeft />Voltar</Button> : <span />}
              <span className="studio-navigation__progress">{step + 1} de {steps.length}</span>
              <Button disabled={saving || uploading || !ready || Boolean(createdEventId)} type={step === reviewStep ? "button" : "submit"} onClick={step === reviewStep ? openFinalization : undefined}>
                {saving ? "Salvando…" : step === reviewStep ? "Finalizar convite" : step === 6 && !draft.design.giftsEnabled ? "Pular etapa" : "Continuar"}
                {step < reviewStep && <ArrowRight />}
              </Button>
            </div>
          </fieldset>
        </form>

        {(
          <aside className={`${preview ? "block" : "hidden lg:block"} studio-preview`}>
            <div className="studio-preview__header">
              <div>
                <p>Confira o convite antes de publicar</p>
                <h2>Prévia do convidado</h2>
              </div>
              <div className="studio-tabs studio-tabs--device studio-desktop-device-switch">
                <ControlButton aria-pressed={previewDevice === "mobile"} className="studio-tab" onClick={() => setPreviewDevice("mobile")} type="button">Celular</ControlButton>
                <ControlButton aria-pressed={previewDevice === "desktop"} className="studio-tab" onClick={() => setPreviewDevice("desktop")} type="button">Desktop</ControlButton>
              </div>
            </div>
            <div className="flex flex-wrap justify-center gap-2"><Button type="button" size="sm" variant="outline" disabled={draft.design.effect === "none"} onClick={testEffect}><Sparkles aria-hidden="true" />Experimentar efeito</Button>{draft.design.opening !== "none" && <Button type="button" size="sm" variant="outline" onClick={replayOpening}>Repetir abertura</Button>}</div>
            <div className="studio-preview__frame" data-device={previewDevice}>
              {<InvitationView key={openingRun} effectRun={previewAction === "effect" ? effectRun : 0} previewEvent={{ ...previewEvent, ...(draft.design.dateDisplay !== "date" ? { dateOfEvent: draft.dateOfEvent, timeOfEvent: draft.timeOfEvent } : {}), invitationDesign: { ...draft.design, attentionMessage: draft.attentionMessage } }} />}
            </div>

            <small>Esta é uma prévia. Suas interações aqui não confirmam presença no evento.</small>
            {preview && <div className={`studio-preview-return studio-preview-return--active ${step === reviewStep ? "studio-preview-return--final" : ""}`}><Button type="button" variant={step === reviewStep ? "outline" : "default"} onClick={() => { setPreview(false); window.scrollTo({ top: 0, behavior: "instant" }); }}><Pencil />{step === 5 ? "Voltar à personalização" : "Voltar"}</Button>{step === reviewStep && <Button type="button" disabled={!ready || saving || uploading || Boolean(createdEventId)} onClick={openFinalization}>Finalizar convite <Check /></Button>}</div>}
          </aside>
        )}
      </div>

      {giftEditor&&<GiftEditor item={giftEditor.index===undefined?undefined:draft.gifts[giftEditor.index]} onClose={()=>setGiftEditor(null)} onSave={gift=>{update({gifts:giftEditor.index===undefined?[...draft.gifts,gift]:draft.gifts.map((item,index)=>index===giftEditor.index?gift:item)});}}/>}
      <Dialog open={finalizeOpen} onOpenChange={(open) => !saving && setFinalizeOpen(open)}>
        <DialogContent className="studio-finalize-dialog">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Como deseja salvar as alterações?" : "Como deseja finalizar o convite?"}
            </DialogTitle>
            <DialogDescription>
              {published
                ? "O rascunho é privado. Atualizar o convite aplica as alterações ao mesmo link, sem consumir outro crédito."
                : "Seu convite está pronto para a próxima etapa. Escolha como deseja continuar."}
            </DialogDescription>
          </DialogHeader>
          <div className="studio-finalize-options">
            {<ControlButton disabled={saving} onClick={() => void createEventDraft(false)} type="button">
              <span>{saving ? "Salvando…" : "Salvar como rascunho"}</span>
              <small>Guarda o evento para continuar depois, sem consumir créditos.</small>
            </ControlButton>}
            {<ControlButton disabled={saving} onClick={() => void createEventDraft(true)} type="button">
              <span>{saving ? "Processando…" : published ? "Salvar e atualizar convite" : "Publicar convite"}</span>
              <small>
                {published
                  ? "Aplica dados, design e presentes de uma vez ao convite no ar, mantendo respostas e link."
                  : "Use seu plano ou créditos. Se não tiver saldo disponível, escolha uma opção de publicação."}
              </small>
            </ControlButton>}
          </div>
          {uploading && <p role="status" className="text-sm">Enviando imagem · {uploadProgress}%</p>}
          {error && <p className="text-sm text-app-danger-ink" role="alert">{error}</p>}
          <small className="text-app-ink-muted">
            {published
              ? "O histórico de versões do convite será preservado."
              : "Você verá o plano ou crédito utilizado antes de confirmar a publicação."}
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
                event={{ ...previewEvent, ...(draft.design.dateDisplay !== "date" ? { dateOfEvent: draft.dateOfEvent, timeOfEvent: draft.timeOfEvent } : {}), image: undefined }}
                previewMode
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
          key={createdEventId}
          eventId={createdEventId}
          initialEvent={{eventName:draft.eventName,image:draft.image||template.photo,localCoverPending:draft.localCoverPending}}
          preparedQuote={preparedQuote}
          onPublished={() => router.replace(`/organizador/eventos/${createdEventId}`)}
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
