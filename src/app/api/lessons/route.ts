import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import {
  LESSON_CATEGORIES,
  LESSON_SOURCES,
  LESSON_STATUSES,
  MANUAL_URGENCIES,
} from "@/lib/domain/constants";
import { serializeLesson } from "@/lib/domain/serializers";
import { sortLessonsByUrgency } from "@/lib/domain/urgency";
import { parseCanvaShareUrl } from "@/lib/canva/client";

const createLessonSchema = z.object({
  weekId: z.string().uuid(),
  title: z.string().min(2).max(200),
  category: z.enum(LESSON_CATEGORIES).optional().default("AULA_AVULSA"),
  specialty: z.string().min(2).max(100).optional().default("Clínica Médica"),
  clinicalCase: z.string().max(400).optional().nullable(),
  status: z.enum(LESSON_STATUSES).optional().default("PENDENTE"),
  manualUrgency: z.enum(MANUAL_URGENCIES).optional().default("AUTO"),
  dueDate: z.string().optional().nullable(),
  scheduledDate: z.string().optional().nullable(),
  summaryNotes: z.string().max(15000).optional().nullable(),
  keyTopics: z.array(z.string().max(120)).optional().default([]),
  sourceType: z.enum(LESSON_SOURCES).optional().default("MANUAL"),
  canvaUrl: z.string().optional().nullable(),
  canvaDesignId: z.string().optional().nullable(),
  canvaThumbnailUrl: z.string().optional().nullable(),
});

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams;
    const weekId = search.get("weekId");
    const moduleId = search.get("moduleId");
    const status = search.get("status");
    const category = search.get("category");
    const query = search.get("q")?.trim().toLowerCase();

    const lessons = await prisma.lesson.findMany({
      where: {
        ...(weekId ? { weekId } : {}),
        ...(moduleId ? { week: { moduleId } } : {}),
        ...(status ? { status } : {}),
        ...(category ? { category } : {}),
      },
      include: {
        flashcards: true,
        attachments: true,
      },
    });

    const now = new Date();
    let serialized = lessons.map((l) => serializeLesson(l, now));

    if (query) {
      serialized = serialized.filter(
        (l) =>
          l.title.toLowerCase().includes(query) ||
          l.specialty.toLowerCase().includes(query) ||
          (l.clinicalCase?.toLowerCase().includes(query) ?? false) ||
          l.keyTopics.some((t) => t.toLowerCase().includes(query))
      );
    }

    const sorted = sortLessonsByUrgency(serialized);
    return NextResponse.json({ lessons: sorted });
  } catch (error) {
    console.error("GET /api/lessons error:", error);
    return NextResponse.json({ error: "Erro ao listar aulas" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const data = createLessonSchema.parse(body);

    const parsedCanva = data.canvaUrl ? parseCanvaShareUrl(data.canvaUrl) : null;
    const sourceType =
      data.sourceType !== "MANUAL"
        ? data.sourceType
        : parsedCanva
          ? "CANVA_LINK"
          : "MANUAL";

    const existingCount = await prisma.lesson.count({ where: { weekId: data.weekId } });

    const created = await prisma.lesson.create({
      data: {
        weekId: data.weekId,
        title: data.title.trim(),
        category: data.category,
        specialty: data.specialty.trim(),
        clinicalCase: data.clinicalCase?.trim() || null,
        status: data.status,
        manualUrgency: data.manualUrgency,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        scheduledDate: data.scheduledDate ? new Date(data.scheduledDate) : null,
        summaryNotes: data.summaryNotes?.trim() || null,
        keyTopicsJson: JSON.stringify(data.keyTopics.map((t) => t.trim()).filter(Boolean)),
        sourceType,
        canvaDesignId: data.canvaDesignId || parsedCanva?.designId || null,
        canvaViewUrl: parsedCanva?.viewUrl || (data.canvaUrl?.trim() || null),
        canvaEditUrl: parsedCanva?.editUrl || null,
        canvaThumbnailUrl: data.canvaThumbnailUrl || null,
        orderIndex: existingCount,
      },
      include: {
        flashcards: true,
        attachments: true,
      },
    });

    return NextResponse.json({ lesson: serializeLesson(created) }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/lessons error:", error);
    return NextResponse.json({ error: "Erro ao criar aula" }, { status: 500 });
  }
}
