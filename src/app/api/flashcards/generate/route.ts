import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { generateFlashcardsForLesson } from "@/lib/ai/flashcard-generator";
import { safeParseTopics } from "@/lib/domain/serializers";

const generateSchema = z.object({
  lessonId: z.string().uuid(),
  count: z.number().int().min(2).max(10).optional().default(5),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { lessonId, count } = generateSchema.parse(body);

    const lesson = await prisma.lesson.findUnique({ where: { id: lessonId } });
    if (!lesson) {
      return NextResponse.json({ error: "Aula não encontrada" }, { status: 404 });
    }

    const result = await generateFlashcardsForLesson({
      lessonTitle: lesson.title,
      category: lesson.category,
      specialty: lesson.specialty,
      clinicalCase: lesson.clinicalCase,
      summaryNotes: lesson.summaryNotes,
      extractedText: lesson.extractedText,
      keyTopics: safeParseTopics(lesson.keyTopicsJson),
      count,
    });

    return NextResponse.json({
      provider: result.provider,
      drafts: result.cards,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Parâmetros inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/flashcards/generate error:", error);
    return NextResponse.json({ error: "Erro ao gerar sugestões de flashcards" }, { status: 500 });
  }
}
