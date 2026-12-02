export type ReviewQuality = 0 | 3 | 4 | 5;

export interface SM2CardState {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface SM2Result extends SM2CardState {
  nextReviewAt: Date;
  shouldRequeueInSession: boolean;
}

/**
 * Implementação do algoritmo SuperMemo-2 (SM-2) adaptada para 4 botões de estudo ativo:
 * - 0 (Errei): zera repetições, agenda revisão imediata (e re-enfileira na sessão atual)
 * - 3 (Difícil): mantém progresso com intervalo conservador e leve redução do easeFactor
 * - 4 (Bom): progressão padrão SM-2 (1d -> 6d -> interval * EF)
 * - 5 (Fácil): progressão acelerada com bônus no easeFactor
 */
export function calculateSM2(
  state: SM2CardState,
  quality: ReviewQuality,
  now: Date = new Date()
): SM2Result {
  const prevEF = Number.isFinite(state.easeFactor) ? Math.max(1.3, state.easeFactor) : 2.5;
  const prevInterval = Math.max(0, state.intervalDays || 0);
  const prevReps = Math.max(0, state.repetitions || 0);

  let repetitions = prevReps;
  let intervalDays = prevInterval;
  let easeFactor = prevEF;
  let shouldRequeueInSession = false;

  if (quality < 3) {
    // Errou: volta ao início da curva de fixação
    repetitions = 0;
    intervalDays = 0;
    easeFactor = Math.max(1.3, Number((prevEF - 0.2).toFixed(2)));
    shouldRequeueInSession = true;
  } else {
    // Fórmula clássica SM-2 para Ease Factor
    const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
    easeFactor = Math.max(1.3, Number((prevEF + delta).toFixed(2)));

    if (repetitions === 0) {
      intervalDays = quality === 5 ? 3 : quality === 4 ? 1 : 1;
    } else if (repetitions === 1) {
      intervalDays = quality === 5 ? 8 : quality === 4 ? 6 : 3;
    } else {
      const multiplier = quality === 3 ? Math.max(1.2, easeFactor * 0.8) : quality === 5 ? easeFactor * 1.25 : easeFactor;
      intervalDays = Math.max(1, Math.round(prevInterval * multiplier));
    }

    repetitions += 1;
  }

  const nextReviewAt = new Date(now.getTime());
  if (intervalDays === 0) {
    // Revisar novamente em 15 minutos se errou
    nextReviewAt.setMinutes(nextReviewAt.getMinutes() + 15);
  } else {
    nextReviewAt.setDate(nextReviewAt.getDate() + intervalDays);
  }

  return {
    easeFactor,
    intervalDays,
    repetitions,
    nextReviewAt,
    shouldRequeueInSession,
  };
}

export function previewSM2Intervals(state: SM2CardState): Record<ReviewQuality, string> {
  const qualities: ReviewQuality[] = [0, 3, 4, 5];
  const result = {} as Record<ReviewQuality, string>;
  for (const q of qualities) {
    const next = calculateSM2(state, q);
    if (next.intervalDays === 0) {
      result[q] = "Agora";
    } else if (next.intervalDays === 1) {
      result[q] = "1 dia";
    } else {
      result[q] = `${next.intervalDays} dias`;
    }
  }
  return result;
}

export interface DeckCardCandidate {
  id: string;
  lessonId: string;
  lessonCategory?: string;
  nextReviewAt: Date | string;
  repetitions: number;
  easeFactor: number;
}

/**
 * Embaralha de forma estratificada (Fisher-Yates por disciplina/aula + intercalação aleatória)
 * para que a Revisão da Semana alterne entre Tutoria, Farmacologia, HAC, Clínica Cirúrgica e Conferência
 * em vez de agrupar todas as perguntas da mesma matéria seguidas.
 */
export function buildWeeklyReviewDeck<T extends DeckCardCandidate>(
  cards: T[],
  options?: {
    limit?: number;
    dueOnly?: boolean;
    now?: Date;
    rng?: () => number;
  }
): T[] {
  const now = options?.now ?? new Date();
  const rng = options?.rng ?? Math.random;

  const filtered = options?.dueOnly
    ? cards.filter((c) => new Date(c.nextReviewAt).getTime() <= now.getTime())
    : [...cards];

  if (filtered.length <= 1) return filtered;

  // Agrupa por lessonId (cada aula/tema da semana)
  const buckets = new Map<string, T[]>();
  for (const card of filtered) {
    const list = buckets.get(card.lessonId) ?? [];
    list.push(card);
    buckets.set(card.lessonId, list);
  }

  // Dentro de cada aula: prioriza atrasados/novos, mas mantém aleatoriedade entre pares equivalentes
  for (const [key, list] of buckets.entries()) {
    const due: T[] = [];
    const upcoming: T[] = [];
    for (const item of list) {
      if (new Date(item.nextReviewAt).getTime() <= now.getTime() || item.repetitions === 0) {
        due.push(item);
      } else {
        upcoming.push(item);
      }
    }
    buckets.set(key, [...shuffleArray(due, rng), ...shuffleArray(upcoming, rng)]);
  }

  // Intercala aleatoriamente entre as diferentes matérias da semana (round-robin embaralhado)
  const result: T[] = [];
  const keys = Array.from(buckets.keys());

  while (buckets.size > 0) {
    const roundKeys = shuffleArray(Array.from(buckets.keys()), rng);
    for (const k of roundKeys) {
      const bucket = buckets.get(k);
      if (!bucket || bucket.length === 0) {
        buckets.delete(k);
        continue;
      }
      const nextCard = bucket.shift()!;
      result.push(nextCard);
      if (bucket.length === 0) {
        buckets.delete(k);
      }
    }
    if (keys.length === 0) break;
  }

  if (options?.limit && options.limit > 0) {
    return result.slice(0, options.limit);
  }

  return result;
}

export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
