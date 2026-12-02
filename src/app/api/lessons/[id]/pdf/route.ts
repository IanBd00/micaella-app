import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { storageAdapter } from "@/lib/storage/adapter";
import { extractPdfContent } from "@/lib/pdf/extractor";
import { safeParseTopics, serializeLesson } from "@/lib/domain/serializers";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const lesson = await prisma.lesson.findUnique({ where: { id } });
    if (!lesson) {
      return NextResponse.json({ error: "Aula não encontrada" }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Envie um arquivo PDF no campo 'file'." }, { status: 400 });
    }

    if (file.size > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "Arquivo excede o limite de 20 MB." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const stored = await storageAdapter.saveBuffer(buffer, file.name);
    let extracted = { text: "", pageCount: 0, suggestedTopics: [] as string[] };
    try {
      extracted = await extractPdfContent(buffer);
    } catch (pdfErr) {
      console.warn("Não foi possível extrair texto do PDF:", pdfErr);
    }

    await prisma.lessonAttachment.create({
      data: {
        lessonId: lesson.id,
        fileName: file.name,
        mimeType: file.type || "application/pdf",
        storageKey: stored.storageKey,
        sizeBytes: stored.sizeBytes,
        extractedText: extracted.text || null,
        pageCount: extracted.pageCount || null,
      },
    });

    const existingTopics = safeParseTopics(lesson.keyTopicsJson);
    const mergedTopics = Array.from(new Set([...existingTopics, ...extracted.suggestedTopics])).slice(0, 12);

    const updated = await prisma.lesson.update({
      where: { id: lesson.id },
      data: {
        extractedText: extracted.text
          ? [lesson.extractedText, extracted.text].filter(Boolean).join("\n\n---\n\n").slice(0, 35000)
          : lesson.extractedText,
        keyTopicsJson: JSON.stringify(mergedTopics),
        sourceType: lesson.sourceType === "MANUAL" ? "CANVA_PDF" : lesson.sourceType,
      },
      include: {
        flashcards: { orderBy: { createdAt: "desc" } },
        attachments: { orderBy: { createdAt: "desc" } },
      },
    });

    return NextResponse.json({
      lesson: serializeLesson(updated),
      extractedPages: extracted.pageCount,
      extractedChars: extracted.text.length,
    });
  } catch (error) {
    console.error("POST /api/lessons/[id]/pdf error:", error);
    return NextResponse.json({ error: "Erro ao processar PDF enviado" }, { status: 500 });
  }
}
