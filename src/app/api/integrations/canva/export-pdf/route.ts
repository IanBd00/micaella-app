import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, prisma } from "@/lib/db/prisma";
import { exportCanvaDesignToPdf } from "@/lib/canva/client";
import { extractPdfContent } from "@/lib/pdf/extractor";
import { storageAdapter } from "@/lib/storage/adapter";
import { safeParseTopics, serializeLesson } from "@/lib/domain/serializers";

const exportSchema = z.object({
  lessonId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const { lessonId } = exportSchema.parse(body);

    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson || !lesson.canvaDesignId) {
      return NextResponse.json(
        { error: "Aula não possui um design do Canva vinculado." },
        { status: 400 }
      );
    }

    const pdfBuffer = await exportCanvaDesignToPdf(user.id, lesson.canvaDesignId);
    const stored = await storageAdapter.saveBuffer(pdfBuffer, `${lesson.title}.pdf`);
    const extracted = await extractPdfContent(pdfBuffer);

    await prisma.lessonAttachment.create({
      data: {
        lessonId: lesson.id,
        fileName: `${lesson.title} (Canva Export).pdf`,
        mimeType: "application/pdf",
        storageKey: stored.storageKey,
        sizeBytes: stored.sizeBytes,
        extractedText: extracted.text || null,
        pageCount: extracted.pageCount || null,
      },
    });

    const mergedTopics = Array.from(
      new Set([...safeParseTopics(lesson.keyTopicsJson), ...extracted.suggestedTopics])
    ).slice(0, 12);

    const updated = await prisma.lesson.update({
      where: { id: lesson.id },
      data: {
        extractedText: extracted.text || lesson.extractedText,
        keyTopicsJson: JSON.stringify(mergedTopics),
      },
      include: {
        flashcards: { orderBy: { createdAt: "desc" } },
        attachments: { orderBy: { createdAt: "desc" } },
      },
    });

    return NextResponse.json({
      lesson: serializeLesson(updated),
      pageCount: extracted.pageCount,
    });
  } catch (error) {
    console.error("POST /api/integrations/canva/export-pdf error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao exportar PDF do Canva";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
