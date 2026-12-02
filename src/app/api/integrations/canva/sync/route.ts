import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, prisma } from "@/lib/db/prisma";
import { listCanvaDesigns } from "@/lib/canva/client";
import { LESSON_CATEGORIES } from "@/lib/domain/constants";
import { serializeLesson } from "@/lib/domain/serializers";

const syncSchema = z.object({
  weekId: z.string().uuid(),
  folderId: z.string().optional(),
  query: z.string().optional(),
  designIds: z.array(z.string()).optional(),
  category: z.enum(LESSON_CATEGORIES).optional().default("TUTORIA"),
  specialty: z.string().min(2).max(100).optional().default("Clínica Médica"),
  dueDate: z.string().optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const data = syncSchema.parse(body);

    const allDesigns = await listCanvaDesigns(user.id, {
      folderId: data.folderId,
      query: data.query,
    });

    const selected =
      data.designIds && data.designIds.length > 0
        ? allDesigns.filter((d) => data.designIds!.includes(d.id))
        : allDesigns.slice(0, 12);

    const imported = [];
    let createdCount = 0;
    let updatedCount = 0;

    for (const design of selected) {
      const existing = await prisma.lesson.findUnique({
        where: {
          weekId_canvaDesignId: {
            weekId: data.weekId,
            canvaDesignId: design.id,
          },
        },
      });

      if (existing) {
        const updated = await prisma.lesson.update({
          where: { id: existing.id },
          data: {
            title: design.title,
            canvaEditUrl: design.editUrl,
            canvaViewUrl: design.viewUrl,
            canvaThumbnailUrl: design.thumbnailUrl,
            canvaFolderId: data.folderId || existing.canvaFolderId,
          },
          include: { flashcards: true, attachments: true },
        });
        imported.push(serializeLesson(updated));
        updatedCount++;
      } else {
        const created = await prisma.lesson.create({
          data: {
            weekId: data.weekId,
            title: design.title,
            category: data.category,
            specialty: data.specialty,
            status: "PENDENTE",
            manualUrgency: "AUTO",
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            sourceType: "CANVA_API",
            canvaDesignId: design.id,
            canvaEditUrl: design.editUrl,
            canvaViewUrl: design.viewUrl,
            canvaThumbnailUrl: design.thumbnailUrl,
            canvaFolderId: data.folderId || null,
          },
          include: { flashcards: true, attachments: true },
        });
        imported.push(serializeLesson(created));
        createdCount++;
      }
    }

    await prisma.canvaConnection.update({
      where: { userId: user.id },
      data: { lastSyncedAt: new Date() },
    });

    return NextResponse.json({
      createdCount,
      updatedCount,
      lessons: imported,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Parâmetros inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/integrations/canva/sync error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao sincronizar projetos do Canva";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
