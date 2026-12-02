import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { FLASHCARD_SOURCES, FLASHCARD_TYPES } from "@/lib/domain/constants";
import { serializeFlashcard } from "@/lib/domain/serializers";

const singleCardSchema = z.object({
  lessonId: z.string().uuid(),
  question: z.string().min(4).max(1200),
  answer: z.string().min(2).max(2500),
  hint: z.string().max(400).optional().nullable(),
  cardType: z.enum(FLASHCARD_TYPES).optional().default("PERGUNTA_DIRETA"),
  source: z.enum(FLASHCARD_SOURCES).optional().default("MANUAL"),
});

const batchSchema = z.object({
  cards: z.array(singleCardSchema).min(1).max(30),
});

export async function GET(request: NextRequest) {
  try {
    const lessonId = request.nextUrl.searchParams.get("lessonId");
    const weekId = request.nextUrl.searchParams.get("weekId");
    const moduleId = request.nextUrl.searchParams.get("moduleId");

    const cards = await prisma.flashcard.findMany({
      where: {
        ...(lessonId ? { lessonId } : {}),
        ...(weekId ? { lesson: { weekId } } : {}),
        ...(moduleId ? { lesson: { week: { moduleId } } } : {}),
      },
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            category: true,
            specialty: true,
            weekId: true,
          },
        },
      },
      orderBy: [{ nextReviewAt: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({
      flashcards: cards.map((c) => ({
        ...serializeFlashcard(c),
        lesson: c.lesson,
      })),
    });
  } catch (error) {
    console.error("GET /api/flashcards error:", error);
    return NextResponse.json({ error: "Erro ao buscar flashcards" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (Array.isArray(body?.cards)) {
      const parsed = batchSchema.parse(body);
      const created = await prisma.$transaction(
        parsed.cards.map((card) =>
          prisma.flashcard.create({
            data: {
              lessonId: card.lessonId,
              question: card.question.trim(),
              answer: card.answer.trim(),
              hint: card.hint?.trim() || null,
              cardType: card.cardType,
              source: card.source,
            },
          })
        )
      );
      return NextResponse.json(
        { flashcards: created.map(serializeFlashcard) },
        { status: 201 }
      );
    }

    const card = singleCardSchema.parse(body);
    const created = await prisma.flashcard.create({
      data: {
        lessonId: card.lessonId,
        question: card.question.trim(),
        answer: card.answer.trim(),
        hint: card.hint?.trim() || null,
        cardType: card.cardType,
        source: card.source,
      },
    });

    return NextResponse.json({ flashcard: serializeFlashcard(created) }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/flashcards error:", error);
    return NextResponse.json({ error: "Erro ao criar flashcard" }, { status: 500 });
  }
}
