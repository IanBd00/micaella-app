import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { calculateSM2, type ReviewQuality } from "@/lib/domain/sm2";
import { serializeFlashcard } from "@/lib/domain/serializers";

const answerSchema = z.object({
  sessionId: z.string().uuid().optional().nullable(),
  flashcardId: z.string().uuid(),
  qualityRating: z.union([z.literal(0), z.literal(3), z.literal(4), z.literal(5)]),
  responseTimeMs: z.number().int().min(0).max(600000).optional(),
  completeSession: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const data = answerSchema.parse(body);

    const card = await prisma.flashcard.findUnique({ where: { id: data.flashcardId } });
    if (!card) {
      return NextResponse.json({ error: "Flashcard não encontrado" }, { status: 404 });
    }

    const now = new Date();
    const nextState = calculateSM2(
      {
        easeFactor: card.easeFactor,
        intervalDays: card.intervalDays,
        repetitions: card.repetitions,
      },
      data.qualityRating as ReviewQuality,
      now
    );

    const updatedCard = await prisma.flashcard.update({
      where: { id: card.id },
      data: {
        easeFactor: nextState.easeFactor,
        intervalDays: nextState.intervalDays,
        repetitions: nextState.repetitions,
        nextReviewAt: nextState.nextReviewAt,
        lastReviewedAt: now,
      },
    });

    if (data.sessionId) {
      await prisma.reviewLog.create({
        data: {
          sessionId: data.sessionId,
          flashcardId: card.id,
          qualityRating: data.qualityRating,
          responseTimeMs: data.responseTimeMs ?? null,
        },
      });

      const isCorrect = data.qualityRating >= 3;
      await prisma.reviewSession.update({
        where: { id: data.sessionId },
        data: {
          ...(isCorrect ? { correctCount: { increment: 1 } } : {}),
          ...(data.completeSession ? { completedAt: now } : {}),
        },
      });
    }

    return NextResponse.json({
      flashcard: serializeFlashcard(updatedCard),
      shouldRequeueInSession: nextState.shouldRequeueInSession,
      nextIntervalDays: nextState.intervalDays,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/review/answer error:", error);
    return NextResponse.json({ error: "Erro ao registrar resposta" }, { status: 500 });
  }
}
