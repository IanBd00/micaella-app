import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import {
  LESSON_CATEGORIES,
  LESSON_STATUSES,
  MANUAL_URGENCIES,
} from "@/lib/domain/constants";
import { serializeLesson } from "@/lib/domain/serializers";
import { parseCanvaShareUrl } from "@/lib/canva/client";

const updateLessonSchema = z.object({
  weekId: z.string().uuid().optional(),
  title: z.string().min(2).max(200).optional(),
  category: z.enum(LESSON_CATEGORIES).optional(),
  specialty: z.string().min(2).max(100).optional(),
  clinicalCase: z.string().max(400).optional().nullable(),
  status: z.enum(LESSON_STATUSES).optional(),
  manualUrgency: z.enum(MANUAL_URGENCIES).optional(),
  dueDate: z.string().optional().nullable(),
  scheduledDate: z.string().optional().nullable(),
  summaryNotes: z.string().max(20000).optional().nullable(),
  keyTopics: z.array(z.string().max(120)).optional(),
  canvaUrl: z.string().optional().nullable(),
  orderIndex: z.number().int().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const lesson = await prisma.lesson.findUnique({
      where: { id },
      include: {
        flashcards: { orderBy: { createdAt: "desc" } },
        attachments: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!lesson) {
      return NextResponse.json({ error: "Aula não encontrada" }, { status: 404 });
    }

    return NextResponse.json({ lesson: serializeLesson(lesson) });
  } catch (error) {
    console.error("GET /api/lessons/[id] error:", error);
    return NextResponse.json({ error: "Erro ao buscar aula" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const data = updateLessonSchema.parse(body);

    const canvaUpdate: Record<string, string | null> = {};
    if (data.canvaUrl !== undefined) {
      if (!data.canvaUrl?.trim()) {
        canvaUpdate.canvaViewUrl = null;
        canvaUpdate.canvaEditUrl = null;
        canvaUpdate.canvaDesignId = null;
      } else {
        const parsed = parseCanvaShareUrl(data.canvaUrl);
        if (parsed) {
          canvaUpdate.canvaDesignId = parsed.designId;
          canvaUpdate.canvaViewUrl = parsed.viewUrl;
          canvaUpdate.canvaEditUrl = parsed.editUrl;
          canvaUpdate.sourceType = "CANVA_LINK";
        } else {
          canvaUpdate.canvaViewUrl = data.canvaUrl.trim();
        }
      }
    }

    const updated = await prisma.lesson.update({
      where: { id },
      data: {
        ...(data.weekId !== undefined ? { weekId: data.weekId } : {}),
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.specialty !== undefined ? { specialty: data.specialty.trim() } : {}),
        ...(data.clinicalCase !== undefined ? { clinicalCase: data.clinicalCase?.trim() || null } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.manualUrgency !== undefined ? { manualUrgency: data.manualUrgency } : {}),
        ...(data.dueDate !== undefined
          ? { dueDate: data.dueDate ? new Date(data.dueDate) : null }
          : {}),
        ...(data.scheduledDate !== undefined
          ? { scheduledDate: data.scheduledDate ? new Date(data.scheduledDate) : null }
          : {}),
        ...(data.summaryNotes !== undefined ? { summaryNotes: data.summaryNotes } : {}),
        ...(data.keyTopics !== undefined
          ? { keyTopicsJson: JSON.stringify(data.keyTopics.map((t) => t.trim()).filter(Boolean)) }
          : {}),
        ...(data.orderIndex !== undefined ? { orderIndex: data.orderIndex } : {}),
        ...canvaUpdate,
      },
      include: {
        flashcards: { orderBy: { createdAt: "desc" } },
        attachments: { orderBy: { createdAt: "desc" } },
      },
    });

    return NextResponse.json({ lesson: serializeLesson(updated) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("PATCH /api/lessons/[id] error:", error);
    return NextResponse.json({ error: "Erro ao atualizar aula" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.lesson.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/lessons/[id] error:", error);
    return NextResponse.json({ error: "Erro ao excluir aula" }, { status: 500 });
  }
}
