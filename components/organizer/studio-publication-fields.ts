import type { StudioDraft as Draft } from "@/lib/studio-draft-types";

export function inputId(field: string) {
  return `invitation-studio-${field}`;
}

export type StudioPublicationIssue = { path?: readonly (string | number | symbol)[]; message?: string };
export type DraftLimitDetails = {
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

export function publicationIssueTarget(issue: StudioPublicationIssue, draft: Draft) {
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

export function publicationIssueMessage(issue: StudioPublicationIssue, label?: string) {
  const [root, field, , questionField] = issue.path ?? [];
  if (root === "locationUrl") return "Informe um link HTTPS válido do Google Maps ou deixe o campo vazio.";
  if (root === "maxCompanionsPerGuest") return "Informe um limite total de pessoas entre 1 e 101, ou deixe o campo vazio.";
  if (root === "image" || root === "localCoverPending") return "Selecione uma imagem do catálogo ou envie uma foto válida.";
  if (root === "design" && field === "questions" && questionField === "prompt") return `${label ?? "Pergunta"}: preencha o texto (até 160 caracteres).`;
  if (root === "design" && field === "questions" && questionField === "options") return `${label ?? "Pergunta"}: revise as opções de resposta (até 6 opções de 80 caracteres).`;
  const detail = issue.message?.trim();
  return label ? `${label}: ${detail || "revise este campo."}` : detail || "Revise os dados do convite.";
}
