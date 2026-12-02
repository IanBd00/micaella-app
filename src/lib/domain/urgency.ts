import {
  CATEGORY_META,
  type ComputedUrgencyLevel,
  type LessonCategory,
  type LessonStatus,
  type ManualUrgency,
} from "./constants";

export interface UrgencyInput {
  category: string;
  status: string;
  manualUrgency?: string | null;
  dueDate?: Date | string | null;
  now?: Date;
}

export interface UrgencyEvaluation {
  score: number; // 0..100
  level: ComputedUrgencyLevel;
  reason: string;
  hoursUntilDue: number | null;
  isOverdue: boolean;
  isManualOverride: boolean;
}

const MANUAL_SCORES: Record<ComputedUrgencyLevel, number> = {
  CRITICA: 95,
  ALTA: 75,
  MEDIA: 50,
  BAIXA: 20,
};

function normalizeCategory(category: string): LessonCategory {
  if (category in CATEGORY_META) {
    return category as LessonCategory;
  }
  return "AULA_AVULSA";
}

function formatRemainingTime(hours: number): string {
  if (hours < 0) {
    const absH = Math.abs(hours);
    if (absH < 24) return `atrasada há ${Math.max(1, Math.round(absH))}h`;
    return `atrasada há ${Math.round(absH / 24)}d`;
  }
  if (hours < 1) return "em menos de 1h";
  if (hours < 24) return `em ${Math.round(hours)}h`;
  const days = Math.round(hours / 24);
  return days === 1 ? "amanhã" : `em ${days} dias`;
}

/**
 * Calcula a urgência pedagógica de uma aula no método ABL:
 * - Tutorias e Casos Clínicos possuem peso intrínseco elevado por exigirem preparo antes do fechamento.
 * - Prazos próximos (<= 24h, <= 72h, <= 7d) elevam progressivamente a prioridade.
 * - Aulas já concluídas vão automaticamente para baixa prioridade.
 * - Permite sobrescrita manual (CRITICA / ALTA / MEDIA / BAIXA).
 */
export function evaluateLessonUrgency(input: UrgencyInput): UrgencyEvaluation {
  const now = input.now ?? new Date();
  const category = normalizeCategory(input.category);
  const status = (input.status || "PENDENTE") as LessonStatus;
  const manual = (input.manualUrgency || "AUTO") as ManualUrgency;

  let hoursUntilDue: number | null = null;
  let isOverdue = false;

  if (input.dueDate) {
    const due = input.dueDate instanceof Date ? input.dueDate : new Date(input.dueDate);
    if (!Number.isNaN(due.getTime())) {
      hoursUntilDue = (due.getTime() - now.getTime()) / (1000 * 60 * 60);
      isOverdue = hoursUntilDue < 0 && status !== "CONCLUIDO";
    }
  }

  if (status === "CONCLUIDO") {
    return {
      score: 5,
      level: "BAIXA",
      reason: "Conteúdo já dominado",
      hoursUntilDue,
      isOverdue: false,
      isManualOverride: false,
    };
  }

  if (manual !== "AUTO" && manual in MANUAL_SCORES) {
    const level = manual as ComputedUrgencyLevel;
    return {
      score: MANUAL_SCORES[level],
      level,
      reason: "Prioridade definida manualmente",
      hoursUntilDue,
      isOverdue,
      isManualOverride: true,
    };
  }

  const catMeta = CATEGORY_META[category];
  let score = catMeta.baseWeight;

  // Fator de prazo / fechamento
  let dueReason = "";
  if (hoursUntilDue !== null) {
    if (hoursUntilDue < 0) {
      score += 48;
      dueReason = `${catMeta.shortLabel} ${formatRemainingTime(hoursUntilDue)}`;
    } else if (hoursUntilDue <= 24) {
      score += 42;
      dueReason =
        category === "TUTORIA"
          ? `Fechamento da Tutoria ${formatRemainingTime(hoursUntilDue)}`
          : `Prazo ${formatRemainingTime(hoursUntilDue)}`;
    } else if (hoursUntilDue <= 48) {
      score += 32;
      dueReason =
        category === "TUTORIA"
          ? `Fechamento da Tutoria ${formatRemainingTime(hoursUntilDue)}`
          : `Prazo ${formatRemainingTime(hoursUntilDue)}`;
    } else if (hoursUntilDue <= 72) {
      score += 24;
      dueReason = `${catMeta.shortLabel} prevista ${formatRemainingTime(hoursUntilDue)}`;
    } else if (hoursUntilDue <= 168) {
      score += 14;
      dueReason = `Na programação da semana (${formatRemainingTime(hoursUntilDue)})`;
    } else {
      score += 5;
      dueReason = `Agendada ${formatRemainingTime(hoursUntilDue)}`;
    }
  }

  // Fator de progresso de estudo
  if (status === "PENDENTE") {
    score += 10;
  } else if (status === "ESTUDANDO") {
    score += 4;
  } else if (status === "REVISAO") {
    score -= 8;
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)));

  let level: ComputedUrgencyLevel;
  if (clamped >= 78 || (category === "TUTORIA" && hoursUntilDue !== null && hoursUntilDue <= 36)) {
    level = "CRITICA";
  } else if (clamped >= 56) {
    level = "ALTA";
  } else if (clamped >= 34) {
    level = "MEDIA";
  } else {
    level = "BAIXA";
  }

  const reason =
    dueReason ||
    (category === "TUTORIA"
      ? "Tutoria tem prioridade sobre aulas avulsas"
      : category === "CASO_CLINICO"
        ? "Preparo de caso clínico ABL"
        : `${catMeta.label} pendente na semana`);

  return {
    score: clamped,
    level,
    reason,
    hoursUntilDue,
    isOverdue,
    isManualOverride: false,
  };
}

export function sortLessonsByUrgency<T extends { urgency: UrgencyEvaluation; dueDate?: string | Date | null }>(
  lessons: T[]
): T[] {
  return [...lessons].sort((a, b) => {
    if (b.urgency.score !== a.urgency.score) {
      return b.urgency.score - a.urgency.score;
    }
    const aDue = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
    return aDue - bDue;
  });
}
