import { z } from "zod";
import { richDocumentSchema, richTextToPlain } from "@/lib/rich-text/document";

export const INVITATION_BLOCKS = ["message", "schedule", "venue"] as const;
export const INVITATION_OCCASIONS = [
  "casamento",
  "aniversario",
  "festa-infantil",
  "quinze-anos",
  "cha-de-bebe",
  "cha-revelacao",
  "formatura",
  "encontro",
  "outros",
] as const;
export const INVITATION_TEMPLATE_IDS = [
  "onda-de-seda",
  "retrato-em-arco",
  "votos-editoriais",
  "jardim-emoldurado",
  "corte-de-festa",
  "ingresso-da-noite",
  "varal-de-festa",
  "luar-de-brincar",
  "pista-de-estrelas",
  "album-dos-quinze",
  "colo-de-nuvem",
  "janela-do-quarto",
  "primeiro-capitulo",
  "dois-palpites",
  "envelope-surpresa",
  "dois-lados-da-historia",
  "diploma-de-honra",
  "cartaz-de-formatura",
  "lugar-a-mesa",
  "agenda-do-encontro",
  "aurora-de-cristal",
  "retrato-dividido",
  "poster-neon",
  "carta-dourada",
  "memorias-polaroid",
  "blocos-contemporaneos",
  "boteco-brasileiro",
  "noite-de-halloween",
  "natal-encantado",
  "princesa-real",
  "sereia-encantada",
  "jardim-das-fadas",
  "unicornio-magico",
  "fazendinha-musical",
  "galinha-pintadinha-quintal",
  "galinha-pintadinha-bolo",
  "spider-man-aventura",
  "onda-de-seda-v2",
  "retrato-em-arco-v2",
  "votos-editoriais-v2",
  "jardim-emoldurado-v2",
  "retrato-dividido-v2",
  "colo-de-nuvem-v2",
  "janela-do-quarto-v2",
  "primeiro-capitulo-v2",
  "dois-palpites-v2",
  "envelope-surpresa-v2",
  "dois-lados-da-historia-v2",
  "classic",
  "celebration",
  "garden",
] as const;
export const INVITATION_TEMPLATES = INVITATION_TEMPLATE_IDS;
export const INVITATION_EFFECTS = ["none", "confetti", "hearts", "petals", "stars", "fireworks", "reveal", "magic", "premium-confetti", "rising-hearts", "rising-petals"] as const;
export const INVITATION_OPENINGS = ["none", "envelope", "magic", "can", "pumpkin", "balloons", "christmas-star"] as const;
export const INVITATION_BACKGROUND_MOTIONS = ["none", "snow", "gold", "snow-gold", "petals", "neon", "stars", "bubbles", "fireflies", "hearts"] as const;
export const INVITATION_ORNAMENTS = ["none", "leaves", "flowers"] as const;

export type InvitationOccasion = (typeof INVITATION_OCCASIONS)[number];
export type InvitationTemplateId = (typeof INVITATION_TEMPLATE_IDS)[number];
export type InvitationEffect = (typeof INVITATION_EFFECTS)[number];
export type InvitationOrnament = (typeof INVITATION_ORNAMENTS)[number];
export const INVITATION_FONTS = ["model", "playfair", "cormorant", "dancing", "lora", "montserrat", "outfit", "geist"] as const;
export const INVITATION_FONT_OPTIONS: Record<(typeof INVITATION_FONTS)[number], { label: string; family: string }> = {
  model: { label: "Original do modelo", family: "inherit" },
  playfair: { label: "Playfair Display · elegante", family: "var(--font-invite-playfair), Georgia, serif" },
  cormorant: { label: "Cormorant Garamond · clássico", family: "var(--font-invite-cormorant), Georgia, serif" },
  dancing: { label: "Dancing Script · manuscrita", family: "var(--font-invite-dancing), cursive" },
  lora: { label: "Lora · editorial", family: "var(--font-invite-lora), Georgia, serif" },
  montserrat: { label: "Montserrat · moderno", family: "var(--font-heading), sans-serif" },
  outfit: { label: "Outfit · minimalista", family: "var(--font-sans), sans-serif" },
  geist: { label: "Geist · contemporâneo", family: "var(--font-geist-sans), sans-serif" },
};
export type InvitationColors = { background: string; card: string; text: string; button: string };

export const INVITATION_PALETTES: Record<string, InvitationColors> = {
  cinema: { background: "#332b25", card: "#29231f", text: "#fff6e7", button: "#e8c98d" },
  marfim: { background: "#e6d6cc", card: "#fff6ed", text: "#4c2933", button: "#833953" },
  salvia: { background: "#d7dfd4", card: "#fbf8ea", text: "#283f34", button: "#526a4d" },
  papel: { background: "#dcd8d0", card: "#fcf7ee", text: "#2c2f32", button: "#484c50" },
  coral: { background: "#f3d4c8", card: "#fff1dc", text: "#542b2b", button: "#ae4839" },
  noite: { background: "#323748", card: "#252b41", text: "#fff1d6", button: "#f4c779" },
  azul: { background: "#d0e0e7", card: "#edf5f5", text: "#2c414d", button: "#51718c" },
  mel: { background: "#e0d2b7", card: "#fff5dc", text: "#443b30", button: "#836331" },
  lilas: { background: "#e1d5e6", card: "#f8edf7", text: "#4f3851", button: "#815c82" },
  champagne: { background: "#eee2cd", card: "#fffaf1", text: "#493b31", button: "#8d6732" },
  aurora: { background: "#1b1634", card: "#292142", text: "#f6eaff", button: "#d6b5ff" },
  esmeralda: { background: "#102d29", card: "#183e37", text: "#f2f8e8", button: "#b8dfb5" },
  neon: { background: "#101323", card: "#1c2139", text: "#f2f5ff", button: "#79e6ef" },
  rosa: { background: "#f6dbe3", card: "#fff6f8", text: "#64344a", button: "#a33d66" },
  oceano: { background: "#142a43", card: "#203b56", text: "#edf7ff", button: "#a0d8f4" },
  boteco: { background: "#f5efdf", card: "#fff9ed", text: "#191919", button: "#f4c328" },
  halloween: { background: "#100a08", card: "#190e0a", text: "#ffdfba", button: "#ff843f" },
  princesa: { background: "#eee2fa", card: "#fff7ec", text: "#45264f", button: "#8756ab" },
  sereia: { background: "#c6ece9", card: "#eefdfa", text: "#205367", button: "#157988" },
  fadas: { background: "#dceacb", card: "#fffbed", text: "#344a32", button: "#637d47" },
  unicornio: { background: "#e9dff8", card: "#fff5fc", text: "#63446c", button: "#8e529c" },
  fazendinha: { background: "#ffe7ad", card: "#fff9dd", text: "#583a25", button: "#a34632" },
  pintadinhaQuintal: { background: "#c8ecff", card: "#edf9ff", text: "#183776", button: "#c41468" },
  pintadinhaBolo: { background: "#c4e8ff", card: "#fff5e4", text: "#25245f", button: "#5630a0" },
  spiderMan: { background: "#172b56", card: "#214579", text: "#ffffff", button: "#bc1531" },
  natal: { background: "#f5d5ae", card: "#fff0d8", text: "#85251f", button: "#345422" },
};

export type InvitationTemplateDefinition = {
  id: InvitationTemplateId;
  label: string;
  occasion: InvitationOccasion;
  layout: "curva" | "arco" | "margem" | "moldura" | "festa" | "bilhete" | "varal" | "lua" |
    "disco" | "polaroid" | "nuvem" | "janela" | "livro" | "dueto" | "envelope" | "palpite" |
    "diploma" | "cartaz" | "mesa" | "agenda" | "cristal" | "dividido" | "neon" | "carta" | "memorias" | "blocos" | "boteco" | "halloween" | "christmas";
  palette: keyof typeof INVITATION_PALETTES;
  photo: string;
  effect: InvitationEffect;
  ornament: InvitationOrnament;
  coverShape: "plain" | "wave" | "arch";
  opening?: (typeof INVITATION_OPENINGS)[number];
  backgroundMotion?: (typeof INVITATION_BACKGROUND_MOTIONS)[number];
  dateDisplay?: "date" | "countdown" | "both";
  childAudience?: readonly ("menino" | "menina")[];
  theme?: string;
  collectionEdition?: "spider-man-aventura" | "pintadinha-quintal" | "pintadinha-bolo" | "cinema" | "arch" | "editorial" | "botanical" | "collage" | "cloud" | "nursery" | "storybook" | "duet" | "letter" | "worlds";
  replaces?: InvitationTemplateId;
  modelTitleFont?: Exclude<(typeof INVITATION_FONTS)[number], "model">;
  modelBodyFont?: Exclude<(typeof INVITATION_FONTS)[number], "model">;
};

export const OCCASION_CATALOG: {
  id: InvitationOccasion;
  label: string;
  example: { title: string; date: string; time: string; venue: string; message: string };
}[] = [
  { id: "casamento", label: "Casamento", example: { title: "Lia e Caio", date: "2027-06-12", time: "16:00", venue: "Jardim Aurora", message: "Esperamos você para a cerimônia e o jantar." } },
  { id: "aniversario", label: "Aniversário", example: { title: "Bia faz 30", date: "2027-09-18", time: "19:00", venue: "Casa das Flores", message: "Venha celebrar mais um ano com a gente." } },
  { id: "festa-infantil", label: "Festa infantil", example: { title: "Nina faz 5", date: "2027-05-08", time: "15:00", venue: "Quintal dos Sonhos", message: "Venha brincar e cantar parabéns com a Nina." } },
  { id: "quinze-anos", label: "15 anos", example: { title: "Os 15 da Isa", date: "2027-10-09", time: "19:00", venue: "Espaço Ipê", message: "Espero você para uma noite de festa." } },
  { id: "cha-de-bebe", label: "Chá de bebê", example: { title: "Chá da Helena", date: "2027-08-07", time: "15:00", venue: "Quintal da Vó", message: "Uma tarde para celebrar a chegada da Helena." } },
  { id: "cha-revelacao", label: "Chá revelação", example: { title: "Quem vem aí?", date: "2027-05-22", time: "15:00", venue: "Sítio Ipê", message: "Faça seu palpite quando chegar à festa." } },
  { id: "formatura", label: "Formatura", example: { title: "Turma de 2027", date: "2027-12-04", time: "20:00", venue: "Salão Horizonte", message: "A recepção começa após a colação." } },
  { id: "encontro", label: "Encontros e confraternizações", example: { title: "Mesa de domingo", date: "2027-03-14", time: "12:00", venue: "Casa do Lago", message: "Um encontro para reunir quem a gente ama." } },
  { id: "outros", label: "Outros", example: { title: "Uma celebração especial", date: "2027-06-12", time: "18:00", venue: "Local do evento", message: "Venha compartilhar este momento especial conosco." } },
];

export const INVITATION_TEMPLATE_CATALOG: InvitationTemplateDefinition[] = [
  { id: "onda-de-seda", label: "Onda de seda", occasion: "casamento", layout: "curva", palette: "marfim", photo: "/invite-assets/casal.jpg", effect: "hearts", ornament: "leaves", coverShape: "wave" },
  { id: "retrato-em-arco", label: "Retrato em arco", occasion: "casamento", layout: "arco", palette: "salvia", photo: "/invite-assets/casal.jpg", effect: "petals", ornament: "none", coverShape: "arch" },
  { id: "votos-editoriais", label: "Votos editoriais", occasion: "casamento", layout: "margem", palette: "papel", photo: "/invite-assets/buque.jpg", effect: "none", ornament: "none", coverShape: "plain" },
  { id: "jardim-emoldurado", label: "Jardim emoldurado", occasion: "casamento", layout: "moldura", palette: "salvia", photo: "/invite-assets/buque.jpg", effect: "petals", ornament: "flowers", coverShape: "plain" },
  { id: "corte-de-festa", label: "Corte de festa", occasion: "aniversario", layout: "festa", palette: "coral", photo: "/invite-assets/bolo.jpg", effect: "confetti", ornament: "none", coverShape: "plain" },
  { id: "ingresso-da-noite", label: "Ingresso da noite", occasion: "aniversario", layout: "bilhete", palette: "noite", photo: "/invite-assets/festa.jpg", effect: "fireworks", ornament: "none", coverShape: "plain" },
  { id: "varal-de-festa", label: "Varal de festa", occasion: "festa-infantil", layout: "varal", palette: "salvia", photo: "/invite-assets/ursinho.jpg", effect: "confetti", ornament: "none", coverShape: "plain" },
  { id: "luar-de-brincar", label: "Luar de brincar", occasion: "festa-infantil", layout: "lua", palette: "noite", photo: "/invite-assets/baloes.jpg", effect: "stars", ornament: "none", coverShape: "arch" },
  { id: "pista-de-estrelas", label: "Pista de estrelas", occasion: "quinze-anos", layout: "disco", palette: "noite", photo: "/invite-assets/festa.jpg", effect: "stars", ornament: "none", coverShape: "plain" },
  { id: "album-dos-quinze", label: "Álbum dos quinze", occasion: "quinze-anos", layout: "polaroid", palette: "papel", photo: "/invite-assets/bolo.jpg", effect: "confetti", ornament: "none", coverShape: "plain" },
  { id: "colo-de-nuvem", label: "Colo de nuvem", occasion: "cha-de-bebe", layout: "nuvem", palette: "azul", photo: "/invite-assets/ursinho.jpg", effect: "hearts", ornament: "none", coverShape: "arch" },
  { id: "janela-do-quarto", label: "Janela do quarto", occasion: "cha-de-bebe", layout: "janela", palette: "mel", photo: "/invite-assets/ursinho.jpg", effect: "stars", ornament: "none", coverShape: "arch" },
  { id: "primeiro-capitulo", label: "Primeiro capítulo", occasion: "cha-de-bebe", layout: "livro", palette: "papel", photo: "/invite-assets/ursinho.jpg", effect: "petals", ornament: "leaves", coverShape: "plain" },
  { id: "dois-palpites", label: "Dois palpites", occasion: "cha-revelacao", layout: "dueto", palette: "lilas", photo: "/invite-assets/baloes.jpg", effect: "reveal", ornament: "none", coverShape: "plain" },
  { id: "envelope-surpresa", label: "Envelope surpresa", occasion: "cha-revelacao", layout: "envelope", palette: "marfim", photo: "/invite-assets/baloes.jpg", effect: "confetti", ornament: "none", coverShape: "plain" },
  { id: "dois-lados-da-historia", label: "Dois lados da história", occasion: "cha-revelacao", layout: "palpite", palette: "lilas", photo: "/invite-assets/baloes.jpg", effect: "reveal", ornament: "none", coverShape: "plain" },
  { id: "diploma-de-honra", label: "Diploma de honra", occasion: "formatura", layout: "diploma", palette: "mel", photo: "/invite-assets/formatura.jpg", effect: "stars", ornament: "none", coverShape: "plain" },
  { id: "cartaz-de-formatura", label: "Cartaz de formatura", occasion: "formatura", layout: "cartaz", palette: "noite", photo: "/invite-assets/formatura.jpg", effect: "fireworks", ornament: "none", coverShape: "plain" },
  { id: "lugar-a-mesa", label: "Lugar à mesa", occasion: "encontro", layout: "mesa", palette: "salvia", photo: "/invite-assets/mesa.jpg", effect: "petals", ornament: "leaves", coverShape: "plain" },
  { id: "agenda-do-encontro", label: "Agenda do encontro", occasion: "encontro", layout: "agenda", palette: "coral", photo: "/invite-assets/mesa.jpg", effect: "none", ornament: "none", coverShape: "plain" },
  { id: "aurora-de-cristal", label: "Aurora de cristal", occasion: "quinze-anos", layout: "cristal", palette: "aurora", photo: "/invite-assets/festa.jpg", effect: "magic", ornament: "none", coverShape: "plain" },
  { id: "retrato-dividido", label: "Retrato dividido", occasion: "casamento", layout: "dividido", palette: "champagne", photo: "/invite-assets/casal.jpg", effect: "rising-petals", ornament: "none", coverShape: "plain" },
  { id: "poster-neon", label: "Pôster neon", occasion: "aniversario", layout: "neon", palette: "neon", photo: "/invite-assets/festa.jpg", effect: "fireworks", ornament: "none", coverShape: "plain" },
  { id: "carta-dourada", label: "Carta dourada", occasion: "formatura", layout: "carta", palette: "esmeralda", photo: "/invite-assets/formatura.jpg", effect: "magic", ornament: "none", coverShape: "plain" },
  { id: "memorias-polaroid", label: "Memórias polaroid", occasion: "festa-infantil", layout: "memorias", palette: "rosa", photo: "/invite-assets/baloes.jpg", effect: "premium-confetti", ornament: "none", coverShape: "plain" },
  { id: "blocos-contemporaneos", label: "Blocos contemporâneos", occasion: "outros", layout: "blocos", palette: "oceano", photo: "/invite-assets/mesa.jpg", effect: "rising-hearts", ornament: "none", coverShape: "plain" },
  { id: "boteco-brasileiro", label: "Boteco brasileiro", occasion: "aniversario", layout: "boteco", palette: "boteco", photo: "/invite-assets/mesa.jpg", effect: "confetti", ornament: "none", coverShape: "plain", opening: "can", dateDisplay: "both" },
  { id: "noite-de-halloween", label: "Noite de Halloween", occasion: "outros", layout: "halloween", palette: "halloween", photo: "/invite-assets/festa.jpg", effect: "magic", ornament: "none", coverShape: "plain", opening: "pumpkin", dateDisplay: "both" },
  { id: "princesa-real", label: "Princesa Real", occasion: "festa-infantil", layout: "arco", palette: "princesa", photo: "/invite-assets/infantil/princesa-real.svg", effect: "magic", ornament: "none", coverShape: "arch", opening: "magic", backgroundMotion: "gold", dateDisplay: "both", childAudience: ["menina"], modelTitleFont: "cormorant", modelBodyFont: "lora" },
  { id: "sereia-encantada", label: "Sereia Encantada", occasion: "festa-infantil", layout: "curva", palette: "sereia", photo: "/invite-assets/infantil/sereia-encantada.svg", effect: "stars", ornament: "none", coverShape: "wave", opening: "magic", backgroundMotion: "bubbles", dateDisplay: "both", childAudience: ["menina"], modelTitleFont: "dancing", modelBodyFont: "outfit" },
  { id: "jardim-das-fadas", label: "Jardim das Fadas", occasion: "festa-infantil", layout: "moldura", palette: "fadas", photo: "/invite-assets/infantil/jardim-das-fadas.svg", effect: "rising-petals", ornament: "none", coverShape: "plain", opening: "magic", backgroundMotion: "fireflies", dateDisplay: "both", childAudience: ["menina"], modelTitleFont: "playfair", modelBodyFont: "lora" },
  { id: "unicornio-magico", label: "Unicórnio Mágico", occasion: "festa-infantil", layout: "nuvem", palette: "unicornio", photo: "/invite-assets/infantil/unicornio-magico.svg", effect: "premium-confetti", ornament: "none", coverShape: "arch", opening: "magic", backgroundMotion: "stars", dateDisplay: "both", childAudience: ["menina"], modelTitleFont: "outfit", modelBodyFont: "montserrat" },
  { id: "fazendinha-musical", label: "Fazendinha Musical", occasion: "festa-infantil", layout: "varal", palette: "fazendinha", photo: "/invite-assets/infantil/fazendinha-musical.svg", effect: "confetti", ornament: "none", coverShape: "plain", opening: "balloons", backgroundMotion: "none", dateDisplay: "both", childAudience: ["menino", "menina"], modelTitleFont: "montserrat", modelBodyFont: "outfit" },
  { id: "galinha-pintadinha-quintal", label: "Quintal da Festa", theme: "Galinha Pintadinha", occasion: "festa-infantil", layout: "nuvem", palette: "pintadinhaQuintal", photo: "/invite-assets/infantil/galinha-pintadinha-quintal.webp", effect: "confetti", ornament: "none", coverShape: "plain", opening: "none", backgroundMotion: "none", dateDisplay: "date", childAudience: ["menina"], collectionEdition: "pintadinha-quintal", modelTitleFont: "outfit", modelBodyFont: "outfit" },
  { id: "galinha-pintadinha-bolo", label: "Festa do Bolo", theme: "Galinha Pintadinha", occasion: "festa-infantil", layout: "festa", palette: "pintadinhaBolo", photo: "/invite-assets/infantil/galinha-pintadinha-bolo.webp", effect: "premium-confetti", ornament: "none", coverShape: "plain", opening: "none", backgroundMotion: "none", dateDisplay: "date", childAudience: ["menina"], collectionEdition: "pintadinha-bolo", modelTitleFont: "montserrat", modelBodyFont: "outfit" },
  { id: "spider-man-aventura", label: "Amiguinho da Vizinhança", theme: "Homem-Aranha", occasion: "festa-infantil", layout: "festa", palette: "spiderMan", photo: "/invite-assets/infantil/spider-man-aventura.webp", effect: "confetti", ornament: "none", coverShape: "plain", opening: "none", backgroundMotion: "none", dateDisplay: "date", childAudience: ["menino"], collectionEdition: "spider-man-aventura", modelTitleFont: "outfit", modelBodyFont: "outfit" },
  { id: "onda-de-seda-v2", label: "Onda de seda", occasion: "casamento", layout: "curva", palette: "cinema", photo: "/invite-assets/casal.jpg", effect: "hearts", ornament: "none", coverShape: "wave", collectionEdition: "cinema", replaces: "onda-de-seda", modelTitleFont: "dancing", modelBodyFont: "outfit" },
  { id: "retrato-em-arco-v2", label: "Retrato em arco", occasion: "casamento", layout: "arco", palette: "champagne", photo: "/invite-assets/colecao/arco-palaciano.svg", effect: "petals", ornament: "none", coverShape: "arch", collectionEdition: "arch", replaces: "retrato-em-arco", modelTitleFont: "cormorant", modelBodyFont: "lora" },
  { id: "votos-editoriais-v2", label: "Votos editoriais", occasion: "casamento", layout: "margem", palette: "papel", photo: "/invite-assets/casal.jpg", effect: "none", ornament: "none", coverShape: "plain", collectionEdition: "editorial", replaces: "votos-editoriais", modelTitleFont: "playfair", modelBodyFont: "outfit" },
  { id: "jardim-emoldurado-v2", label: "Jardim emoldurado", occasion: "casamento", layout: "moldura", palette: "salvia", photo: "/invite-assets/colecao/jardim-botanico.svg", effect: "petals", ornament: "none", coverShape: "plain", collectionEdition: "botanical", replaces: "jardim-emoldurado", modelTitleFont: "dancing", modelBodyFont: "lora" },
  { id: "retrato-dividido-v2", label: "Retrato dividido", occasion: "casamento", layout: "dividido", palette: "champagne", photo: "/invite-assets/casal.jpg", effect: "rising-petals", ornament: "none", coverShape: "plain", collectionEdition: "collage", replaces: "retrato-dividido", modelTitleFont: "cormorant", modelBodyFont: "outfit" },
  { id: "colo-de-nuvem-v2", label: "Colo de nuvem", occasion: "cha-de-bebe", layout: "nuvem", palette: "azul", photo: "/invite-assets/colecao/colo-de-nuvem.svg", effect: "hearts", ornament: "none", coverShape: "arch", collectionEdition: "cloud", replaces: "colo-de-nuvem", modelTitleFont: "dancing", modelBodyFont: "outfit" },
  { id: "janela-do-quarto-v2", label: "Janela do quarto", occasion: "cha-de-bebe", layout: "janela", palette: "mel", photo: "/invite-assets/colecao/janela-do-quarto.svg", effect: "stars", ornament: "none", coverShape: "arch", collectionEdition: "nursery", replaces: "janela-do-quarto", modelTitleFont: "playfair", modelBodyFont: "outfit" },
  { id: "primeiro-capitulo-v2", label: "Primeiro capítulo", occasion: "cha-de-bebe", layout: "livro", palette: "papel", photo: "/invite-assets/colecao/primeiro-capitulo.svg", effect: "petals", ornament: "none", coverShape: "plain", collectionEdition: "storybook", replaces: "primeiro-capitulo", modelTitleFont: "lora", modelBodyFont: "lora" },
  { id: "dois-palpites-v2", label: "Dois palpites", occasion: "cha-revelacao", layout: "dueto", palette: "lilas", photo: "/invite-assets/colecao/dois-palpites.svg", effect: "reveal", ornament: "none", coverShape: "plain", collectionEdition: "duet", replaces: "dois-palpites", modelTitleFont: "playfair", modelBodyFont: "outfit" },
  { id: "envelope-surpresa-v2", label: "Envelope surpresa", occasion: "cha-revelacao", layout: "envelope", palette: "marfim", photo: "/invite-assets/colecao/envelope-surpresa.svg", effect: "confetti", ornament: "none", coverShape: "plain", collectionEdition: "letter", replaces: "envelope-surpresa", modelTitleFont: "dancing", modelBodyFont: "lora", opening: "envelope" },
  { id: "dois-lados-da-historia-v2", label: "Dois lados da história", occasion: "cha-revelacao", layout: "palpite", palette: "lilas", photo: "/invite-assets/colecao/dois-lados-da-historia.svg", effect: "reveal", ornament: "none", coverShape: "plain", collectionEdition: "worlds", replaces: "dois-lados-da-historia", modelTitleFont: "cormorant", modelBodyFont: "outfit" },
  { id: "natal-encantado", label: "Natal encantado", occasion: "encontro", layout: "christmas", palette: "natal", photo: "/invite-assets/natal.svg", effect: "magic", ornament: "none", coverShape: "plain", opening: "christmas-star", backgroundMotion: "snow-gold", dateDisplay: "both" },
];

// Catalog filters do not change persisted occasion or invalidate old designs.
export const STUDIO_CATALOG_FILTERS = [
  { id: "recommended", label: "Recomendados" },
  { id: "all", label: "Todos os estilos" },
  { id: "infantil-menino", label: "Infantil Menino" },
  { id: "infantil-menina", label: "Infantil Menina" },
] as const;
export type StudioCatalogFilter = (typeof STUDIO_CATALOG_FILTERS)[number]["id"];

export function curateInvitationTemplates(templates: readonly InvitationTemplateDefinition[]) {
  const seen = new Set<string>();
  const replacements = new Map(templates.filter(item => item.replaces).map(item => [item.replaces, item]));
  // Replace the catalog entry, never the persisted identifier of a previous invitation.
  return templates.map(item => replacements.get(item.id) ?? item).filter(template => {
    // A palette/font variant of the same composition and art is not a new model.
    const key = [template.occasion, template.collectionEdition ?? template.layout, template.photo, template.coverShape, [...(template.childAudience ?? [])].sort().join(",")].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function studioCatalogTemplates(filter: StudioCatalogFilter, occasion: InvitationOccasion, selected?: InvitationTemplateId | null) {
  const templates = curateInvitationTemplates(INVITATION_TEMPLATE_CATALOG);
  // Keep a currently selected legacy template available while editing.
  const existing = INVITATION_TEMPLATE_CATALOG.find(item => item.id === selected);
  if (existing && !templates.some(item => item.id === selected)) templates.push(existing);
  if (filter === "all") return templates;
  if (filter === "recommended") return occasion === "outros" ? templates : templates.filter(item => item.occasion === occasion);
  const audience = filter === "infantil-menino" ? "menino" : "menina";
  return templates.filter(item => item.occasion === "festa-infantil" && (!item.childAudience || item.childAudience.includes(audience)));
}

export function studioCatalogGroup(template: InvitationTemplateDefinition) {
  if (template.occasion === "festa-infantil") {
    return template.childAudience?.includes("menina") && !template.childAudience.includes("menino")
      ? "Infantil Menina" : "Infantil Menino";
  }
  return OCCASION_CATALOG.find(item => item.id === template.occasion)?.label ?? "Outros";
}

const legacyTemplates: Record<"classic" | "celebration" | "garden", { occasion: InvitationOccasion; palette: string }> = {
  classic: { occasion: "casamento", palette: "mel" },
  celebration: { occasion: "aniversario", palette: "coral" },
  garden: { occasion: "cha-de-bebe", palette: "salvia" },
};

const colorSchema = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/);
const colorsSchema = z.object({
  background: colorSchema,
  card: colorSchema,
  text: colorSchema,
  button: colorSchema,
}).strict();
const questionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  prompt: z.string().trim().min(1).max(160),
  type: z.enum(["text", "choice"]),
  options: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
  required: z.boolean().default(false),
}).strict();

export const invitationDesignSchema = z.object({
  template: z.enum(INVITATION_TEMPLATE_IDS).default("onda-de-seda"),
  occasion: z.enum(INVITATION_OCCASIONS).default("casamento"),
  accent: z.enum(["classic", "celebration", "garden"]).optional(),
  subtitle: z.string().trim().max(120).default(""),
  ageValue: z.number().int().min(1).max(999).optional(),
  ageUnit: z.enum(["months", "years"]).optional(),
  message: z.string().trim().max(10000).default(""),
  messageRich: richDocumentSchema.optional(),
  descriptionRich: richDocumentSchema.optional(),
  attentionMessage: z.string().trim().max(500).default(""),
  blocks: z.array(z.enum(INVITATION_BLOCKS)).min(1).max(3).default([...INVITATION_BLOCKS]).refine(
    (items) => new Set(items).size === items.length, { message: "Cada bloco pode aparecer uma vez." },
  ),
  colors: colorsSchema.default(INVITATION_PALETTES.marfim),
  photoWidth: z.number().int().min(40).max(100).default(100),
  photoPositionX: z.number().min(0).max(100).default(50),
  photoPositionY: z.number().min(0).max(100).default(50),
  curvedCover: z.boolean().default(true),
  ornament: z.enum(INVITATION_ORNAMENTS).default("leaves"),
  effect: z.enum(INVITATION_EFFECTS).default("hearts"),
  titleFont: z.enum(INVITATION_FONTS).default("model"),
  bodyFont: z.enum(INVITATION_FONTS).default("model"),
  dateDisplay: z.enum(["date", "countdown", "both"]).default("date"),
  opening: z.enum(INVITATION_OPENINGS).default("none"),
  backgroundMotion: z.enum(INVITATION_BACKGROUND_MOTIONS).default("none"),
  fireworksColor: z.enum(["multi", "gold", "palette"]).default("multi"),
  giftsEnabled: z.boolean().default(false),
  questions: z.array(questionSchema).max(5).default([]),
}).strict().transform(design=>({...design,...(design.messageRich?{message:richTextToPlain(design.messageRich).slice(0,10000)}:{})}));

export type InvitationDesign = z.infer<typeof invitationDesignSchema>;

export const DEFAULT_INVITATION_DESIGN: InvitationDesign = invitationDesignSchema.parse({});

export function invitationAgeLabel(design: Pick<InvitationDesign, "ageValue" | "ageUnit">): string {
  const age = design.ageValue;
  if (age == null || !Number.isInteger(age) || age < 1 || age > 999) return "";
  return `${age} ${design.ageUnit === "months" ? (age === 1 ? "mês" : "meses") : (age === 1 ? "ano" : "anos")}`;
}

export function getInvitationTemplate(id: InvitationTemplateId): InvitationTemplateDefinition {
  const current = INVITATION_TEMPLATE_CATALOG.find((template) => template.id === id);
  if (current) return current;
  const legacy = legacyTemplates[id as keyof typeof legacyTemplates];
  if (!legacy) return INVITATION_TEMPLATE_CATALOG[0];
  return {
    id,
    label: id === "classic" ? "Clássico" : id === "celebration" ? "Celebração" : "Jardim",
    ...legacy,
    layout: id === "celebration" ? "festa" as const : id === "garden" ? "moldura" as const : "margem" as const,
    palette: legacy.palette,
    photo: id === "garden" ? "/invite-assets/ursinho.jpg" : id === "celebration" ? "/invite-assets/bolo.jpg" : "/invite-assets/casal.jpg",
    effect: id === "celebration" ? "confetti" as const : id === "garden" ? "petals" as const : "none" as const,
    ornament: id === "garden" ? "leaves" as const : "none" as const,
    coverShape: "plain" as const,
  } satisfies InvitationTemplateDefinition;
}

/**
 * Galinha Pintadinha keeps the bundled character scene independently of the
 * organizer's optional portrait. Old drafts may still contain a bundled SVG
 * or WebP in the event image field; none of these is a child portrait.
 */
export function hasFixedChildThemeArt(template: InvitationTemplateDefinition): boolean {
  return template.theme === "Galinha Pintadinha" || template.id === "spider-man-aventura";
}

// Keep the existing helper exported for compatibility with current callers/tests.
export function pintadinhaPortrait(template: InvitationTemplateDefinition, image?: string | null): string | null {
  if (!hasFixedChildThemeArt(template) || !image || image.startsWith("/invite-assets/")) return null;
  return image;
}

/** First selection suggests a preset. Subsequent model changes may preserve independently chosen experiences. */
export function designForTemplate(design: InvitationDesign, templateId: InvitationTemplateId, preserveExperience = false): InvitationDesign {
  const template = getInvitationTemplate(templateId);
  const next: InvitationDesign = {
    ...design,
    template: templateId,
    occasion: template.occasion,
    colors: { ...INVITATION_PALETTES[template.palette] },
    ornament: template.ornament,
    effect: preserveExperience ? design.effect : template.effect,
    curvedCover: template.coverShape === "wave",
    ...(!preserveExperience && "opening" in template && template.opening ? { opening: template.opening } : {}),
    ...(!preserveExperience && "backgroundMotion" in template && template.backgroundMotion ? { backgroundMotion: template.backgroundMotion } : {}),
    ...(!preserveExperience && "dateDisplay" in template && template.dateDisplay ? { dateDisplay: template.dateDisplay } : {}),
  };
  delete next.accent;
  return next;
}

export function invitationDesignForClient(value: unknown): InvitationDesign | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const legacyTemplate = typeof input.template === "string" && input.template in legacyTemplates
    ? input.template as keyof typeof legacyTemplates
    : null;
  const template = legacyTemplate ? getInvitationTemplate(legacyTemplate) : getInvitationTemplate(
    typeof input.template === "string" && INVITATION_TEMPLATE_IDS.includes(input.template as InvitationTemplateId)
      ? input.template as InvitationTemplateId
      : "onda-de-seda",
  );
  const legacyAccent = typeof input.accent === "string" && input.accent in legacyTemplates
    ? legacyTemplates[input.accent as keyof typeof legacyTemplates].palette
    : template.palette;
  const normalized = {
    template: template.id,
    occasion: template.occasion,
    colors: INVITATION_PALETTES[legacyAccent] ?? INVITATION_PALETTES[template.palette],
    ornament: template.ornament,
    effect: template.effect,
    curvedCover: template.coverShape === "wave",
    ...( "opening" in template && template.opening ? { opening: template.opening } : {}),
    ...( "backgroundMotion" in template && template.backgroundMotion ? { backgroundMotion: template.backgroundMotion } : {}),
    ...( "dateDisplay" in template && template.dateDisplay ? { dateDisplay: template.dateDisplay } : {}),
    ...input,
  };
  const parsed = invitationDesignSchema.safeParse(normalized);
  if (!parsed.success) return null;
  return parsed.data;
}

export function invitationContrastRatio(foreground: string, background: string) {
  const luminance = (hex: string) => {
    const values = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
  };
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function invitationReadableInk(background: string) {
  return invitationContrastRatio("#ffffff", background) >= invitationContrastRatio("#000000", background) ? "#ffffff" : "#000000";
}
