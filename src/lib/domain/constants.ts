export const LESSON_CATEGORIES = [
  "TUTORIA",
  "CASO_CLINICO",
  "FARMACOLOGIA",
  "HAC",
  "CLINICA_CIRURGICA",
  "CONFERENCIA",
  "AULA_AVULSA",
] as const;

export type LessonCategory = (typeof LESSON_CATEGORIES)[number];

export const LESSON_STATUSES = [
  "PENDENTE",
  "ESTUDANDO",
  "REVISAO",
  "CONCLUIDO",
] as const;

export type LessonStatus = (typeof LESSON_STATUSES)[number];

export const MANUAL_URGENCIES = [
  "AUTO",
  "CRITICA",
  "ALTA",
  "MEDIA",
  "BAIXA",
] as const;

export type ManualUrgency = (typeof MANUAL_URGENCIES)[number];

export type ComputedUrgencyLevel = "CRITICA" | "ALTA" | "MEDIA" | "BAIXA";

export const LESSON_SOURCES = [
  "MANUAL",
  "CANVA_API",
  "CANVA_LINK",
  "CANVA_PDF",
] as const;

export type LessonSource = (typeof LESSON_SOURCES)[number];

export const FLASHCARD_TYPES = [
  "PERGUNTA_DIRETA",
  "CASO_CLINICO",
  "FARMACOLOGIA",
  "DIAGNOSTICO_DIFERENCIAL",
] as const;

export type FlashcardType = (typeof FLASHCARD_TYPES)[number];

export const FLASHCARD_SOURCES = [
  "MANUAL",
  "AI_GENERATED",
  "HEURISTIC",
] as const;

export type FlashcardSource = (typeof FLASHCARD_SOURCES)[number];

export const CATEGORY_META: Record<
  LessonCategory,
  {
    label: string;
    shortLabel: string;
    description: string;
    accentColor: string;
    softBg: string;
    baseWeight: number;
  }
> = {
  TUTORIA: {
    label: "Tutoria",
    shortLabel: "Tutoria",
    description: "Fechamento obrigatório do caso clínico com apresentação e estudo dirigido",
    accentColor: "#B83B24",
    softBg: "#FDF1EE",
    baseWeight: 42,
  },
  CASO_CLINICO: {
    label: "Caso Clínico (ABL)",
    shortLabel: "Caso ABL",
    description: "Discussão ativa de caso clínico integrado",
    accentColor: "#0F5C52",
    softBg: "#EAF4F2",
    baseWeight: 32,
  },
  CLINICA_CIRURGICA: {
    label: "Clínica Cirúrgica",
    shortLabel: "Cirúrgica",
    description: "Avaliação cirúrgica, urgências abdominais e conduta operatória",
    accentColor: "#1F5673",
    softBg: "#EDF4F8",
    baseWeight: 24,
  },
  FARMACOLOGIA: {
    label: "Farmacologia",
    shortLabel: "Farmaco",
    description: "Mecanismos de ação, posologia, interações e efeitos adversos",
    accentColor: "#8C5214",
    softBg: "#FBF4EA",
    baseWeight: 22,
  },
  HAC: {
    label: "HAC",
    shortLabel: "HAC",
    description: "Habilidades e Atitudes Clínicas — semiologia, exames e prática",
    accentColor: "#2C6B4F",
    softBg: "#ECF6F1",
    baseWeight: 20,
  },
  CONFERENCIA: {
    label: "Conferência",
    shortLabel: "Conferência",
    description: "Palestra/aula magna de consolidação teórica do módulo",
    accentColor: "#4A5568",
    softBg: "#F1F3F6",
    baseWeight: 14,
  },
  AULA_AVULSA: {
    label: "Aula Avulsa",
    shortLabel: "Avulsa",
    description: "Conteúdo complementar ou leitura recomendada",
    accentColor: "#6B7280",
    softBg: "#F3F4F6",
    baseWeight: 8,
  },
};

export const STATUS_META: Record<
  LessonStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  PENDENTE: {
    label: "Pendente",
    shortLabel: "Pendente",
    description: "Ainda não iniciada",
  },
  ESTUDANDO: {
    label: "Estudando",
    shortLabel: "Estudando",
    description: "Em andamento / montando resumo",
  },
  REVISAO: {
    label: "Para Revisar",
    shortLabel: "Revisar",
    description: "Estudada — pronta para flashcards e fixação",
  },
  CONCLUIDO: {
    label: "Dominado",
    shortLabel: "Dominado",
    description: "Conteúdo consolidado",
  },
};

export const URGENCY_META: Record<
  ComputedUrgencyLevel,
  {
    label: string;
    badge: string;
    color: string;
    softBg: string;
  }
> = {
  CRITICA: {
    label: "Urgência Crítica",
    badge: "Crítica",
    color: "#B83B24",
    softBg: "#FDECE8",
  },
  ALTA: {
    label: "Prioridade Alta",
    badge: "Alta",
    color: "#B4690E",
    softBg: "#FEF5E6",
  },
  MEDIA: {
    label: "Prioridade Média",
    badge: "Média",
    color: "#22577A",
    softBg: "#EBF4FA",
  },
  BAIXA: {
    label: "Ritmo Normal",
    badge: "Baixa",
    color: "#4B5563",
    softBg: "#F2F4F7",
  },
};

export const MEDICAL_SPECIALTIES = [
  "Cardiologia",
  "Pneumologia",
  "Gastroenterologia",
  "Clínica Cirúrgica",
  "Farmacologia Clínica",
  "Semiologia & HAC",
  "Infectologia",
  "Neurologia",
  "Nefrologia",
  "Endocrinologia",
  "Ginecologia e Obstetrícia",
  "Pediatria",
  "Emergência & UTI",
  "Clínica Médica",
] as const;

export const DEFAULT_LOCAL_USER_EMAIL = "micaella@uvv.local";
export const DEFAULT_LOCAL_USER_NAME = "Micaella";
