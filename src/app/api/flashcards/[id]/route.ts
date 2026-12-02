import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { FLASHCARD_TYPES } from "@/lib/domain/constants";
import { serializeFlashcard } from "@/lib/domain/serializers";

const updateCardSchema = z.object({
  question: z.string().min(4).max(1200).optional(),
  answer: z.string().min(2).max(2500).optional(),
  hint: z.string().max(400).optional().nullable(),
  cardType: z.enum(FLASHCARD_TYPES).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const data = updateCardSchema.parse(body);

    const updated = await prisma.flashcard.update({
      where: { id },
      data: {
        ...(data.question !== undefined ? { question: data.question.trim() } : {}),
        ...(data.answer !== undefined ? { answer: data.answer.trim() } : {}),
        ...(data.hint !== undefined ? { hint: data.hint?.trim() || null } : {}),
        ...(data.cardType !== undefined ? { cardType: data.cardType } : {}),
      },
    });

    return NextResponse.json({ flashcard: serializeFlashcard(updated) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("PATCH /api/flashcards/[id] error:", error);
    return NextResponse.json({ error: "Erro ao atualizar flashcard" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.flashcard.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/flashcards/[id] error:", error);
    return NextResponse.json({ error: "Erro ao excluir flashcard" }, { status: 500 });
  }
}
