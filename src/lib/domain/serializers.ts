import type { Flashcard, Lesson, LessonAttachment } from "@prisma/client";
import { evaluateLessonUrgency, type UrgencyEvaluation } from "./urgency";
import { parseCanvaShareUrl } from "@/lib/canva/client";

export interface SerializedLesson {
  id: string;
  weekId: string;
  title: string;
  category: string;
  specialty: string;
  clinicalCase: string | null;
  status: string;
  manualUrgency: string;
  dueDate: string | null;
  scheduledDate: string | null;
  summaryNotes: string | null;
  keyTopics: string[];
  extractedText: string | null;
  sourceType: string;
  canvaDesignId: string | null;
  canvaEditUrl: string | null;
  canvaViewUrl: string | null;
  canvaEmbedUrl: string | null;
  canvaThumbnailUrl: string | null;
  canvaFolderId: string | null;
  orderIndex: number;
  createdAt: string;
  updatedAt: string;
  urgency: UrgencyEvaluation;
  flashcardCount: number;
  dueFlashcardCount: number;
  attachmentCount: number;
  flashcards?: SerializedFlashcard[];
  attachments?: SerializedAttachment[];
}

export interface SerializedFlashcard {
  id: string;
  lessonId: string;
  question: string;
  answer: string;
  hint: string | null;
  cardType: string;
  source: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewAt: string;
  lastReviewedAt: string | null;
  createdAt: string;
}

export interface SerializedAttachment {
  id: string;
  lessonId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  createdAt: string;
}

export function safeParseTopics(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0);
    }
    return [];
  } catch {
    return [];
  }
}

export function serializeFlashcard(card: Flashcard): SerializedFlashcard {
  return {
    id: card.id,
    lessonId: card.lessonId,
    question: card.question,
    answer: card.answer,
    hint: card.hint,
    cardType: card.cardType,
    source: card.source,
    easeFactor: card.easeFactor,
    intervalDays: card.intervalDays,
    repetitions: card.repetitions,
    nextReviewAt: card.nextReviewAt.toISOString(),
    lastReviewedAt: card.lastReviewedAt ? card.lastReviewedAt.toISOString() : null,
    createdAt: card.createdAt.toISOString(),
  };
}

export function serializeAttachment(att: LessonAttachment): SerializedAttachment {
  return {
    id: att.id,
    lessonId: att.lessonId,
    fileName: att.fileName,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    pageCount: att.pageCount,
    createdAt: att.createdAt.toISOString(),
  };
}

export function serializeLesson(
  lesson: Lesson & {
    flashcards?: Flashcard[];
    attachments?: LessonAttachment[];
    _count?: { flashcards: number; attachments: number };
  },
  now: Date = new Date()
): SerializedLesson {
  const urgency = evaluateLessonUrgency({
    category: lesson.category,
    status: lesson.status,
    manualUrgency: lesson.manualUrgency,
    dueDate: lesson.dueDate,
    now,
  });

  const parsedCanva = lesson.canvaViewUrl
    ? parseCanvaShareUrl(lesson.canvaViewUrl)
    : lesson.canvaEditUrl
      ? parseCanvaShareUrl(lesson.canvaEditUrl)
      : null;

  const canvaEmbedUrl =
    parsedCanva?.embedUrl ??
    (lesson.canvaDesignId
      ? `https://www.canva.com/design/${lesson.canvaDesignId}/view?embed`
      : null);

  const flashcards = lesson.flashcards;
  const dueFlashcardCount = flashcards
    ? flashcards.filter((f) => f.nextReviewAt.getTime() <= now.getTime()).length
    : 0;

  return {
    id: lesson.id,
    weekId: lesson.weekId,
    title: lesson.title,
    category: lesson.category,
    specialty: lesson.specialty,
    clinicalCase: lesson.clinicalCase,
    status: lesson.status,
    manualUrgency: lesson.manualUrgency,
    dueDate: lesson.dueDate ? lesson.dueDate.toISOString() : null,
    scheduledDate: lesson.scheduledDate ? lesson.scheduledDate.toISOString() : null,
    summaryNotes: lesson.summaryNotes,
    keyTopics: safeParseTopics(lesson.keyTopicsJson),
    extractedText: lesson.extractedText,
    sourceType: lesson.sourceType,
    canvaDesignId: lesson.canvaDesignId,
    canvaEditUrl: lesson.canvaEditUrl,
    canvaViewUrl: lesson.canvaViewUrl,
    canvaEmbedUrl,
    canvaThumbnailUrl: lesson.canvaThumbnailUrl,
    canvaFolderId: lesson.canvaFolderId,
    orderIndex: lesson.orderIndex,
    createdAt: lesson.createdAt.toISOString(),
    updatedAt: lesson.updatedAt.toISOString(),
    urgency,
    flashcardCount: flashcards ? flashcards.length : lesson._count?.flashcards ?? 0,
    dueFlashcardCount,
    attachmentCount: lesson.attachments
      ? lesson.attachments.length
      : lesson._count?.attachments ?? 0,
    ...(flashcards ? { flashcards: flashcards.map(serializeFlashcard) } : {}),
    ...(lesson.attachments ? { attachments: lesson.attachments.map(serializeAttachment) } : {}),
  };
}
