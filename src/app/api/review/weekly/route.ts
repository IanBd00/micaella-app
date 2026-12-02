import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { buildWeeklyReviewDeck, previewSM2Intervals } from "@/lib/domain/sm2";
import { serializeFlashcard } from "@/lib/domain/serializers";

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const weekId = params.get("weekId");
    const moduleId = params.get("moduleId");
    const mode = params.get("mode") || "WEEKLY_RANDOM";
    const categoriesParam = params.get("categories");
    const limitParam = params.get("limit");

    const categories = categoriesParam
      ? categoriesParam.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const cards = await prisma.flashcard.findMany({
      where: {
        lesson: {
          ...(weekId ? { weekId } : {}),
          ...(moduleId && !weekId ? { week: { moduleId } } : {}),
          ...(categories.length > 0 ? { category: { in: categories } } : {}),
        },
      },
      include: {
        lesson: {
          select: {
            id: true,
            title: true,
            category: true,
            specialty: true,
            clinicalCase: true,
            weekId: true,
          },
        },
      },
    });

    const now = new Date();
    const limit = limitParam ? Math.min(60, Math.max(1, Number(limitParam))) : undefined;
    const dueOnly = mode === "DUE_SM2";

    const deck = buildWeeklyReviewDeck(
      cards.map((c) => ({
        ...c,
        lessonCategory: c.lesson.category,
      })),
      { dueOnly, limit, now }
    );

    // Resumo de distribuição por categoria na semana
    const distribution: Record<string, number> = {};
    for (const item of deck) {
      distribution[item.lesson.category] = (distribution[item.lesson.category] || 0) + 1;
    }

    const dueCount = cards.filter((c) => c.nextReviewAt.getTime() <= now.getTime()).length;

    return NextResponse.json({
      totalAvailable: cards.length,
      dueCount,
      distribution,
      deck: deck.map((c) => ({
        ...serializeFlashcard(c),
        lesson: c.lesson,
        intervalPreview: previewSM2Intervals({
          easeFactor: c.easeFactor,
          intervalDays: c.intervalDays,
          repetitions: c.repetitions,
        }),
      })),
    });
  } catch (error) {
    console.error("GET /api/review/weekly error:", error);
    return NextResponse.json({ error: "Erro ao montar baralho de revisão semanal" }, { status: 500 });
  }
}
