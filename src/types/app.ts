import type { UrgencyEvaluation } from "@/lib/domain/urgency";

export interface StudyWeekSummary {
  id: string;
  moduleId: string;
  weekNumber: number;
  title: string;
  focusNote: string | null;
  startDate: string;
  endDate: string;
  lessons?: Array<{
    id: string;
    status: string;
    category: string;
    dueDate: string | null;
    manualUrgency: string;
    _count?: { flashcards: number };
  }>;
  _count?: { lessons: number };
}

export interface ModuleItem {
  id: string;
  userId: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  colorHex: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  orderIndex: number;
  weeks: StudyWeekSummary[];
}

export interface FlashcardItem {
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
  lesson?: {
    id: string;
    title: string;
    category: string;
    specialty: string;
    clinicalCase?: string | null;
    weekId?: string;
  };
  intervalPreview?: Record<number, string>;
}

export interface AttachmentItem {
  id: string;
  lessonId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  createdAt: string;
}

export interface LessonItem {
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
  flashcards?: FlashcardItem[];
  attachments?: AttachmentItem[];
}

export interface CanvaStatusResponse {
  oauthConfigured: boolean;
  redirectUri: string;
  requiredScopes: string[];
  aiProvider: "gemini" | "openai" | "heuristic";
  connected: boolean;
  connection: {
    canvaUserId: string | null;
    canvaDisplayName: string | null;
    defaultFolderId: string | null;
    defaultFolderName: string | null;
    lastSyncedAt: string | null;
    expiresAt: string;
    scopes: string;
  } | null;
}

export interface CanvaDesignPreview {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  editUrl: string | null;
  viewUrl: string | null;
  updatedAt: string | null;
  createdAt: string | null;
}

export interface CanvaFolderPreview {
  id: string;
  name: string;
  thumbnailUrl: string | null;
  updatedAt: string | null;
}
