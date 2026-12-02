import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, prisma } from "@/lib/db/prisma";

const createSessionSchema = z.object({
  weekId: z.string().uuid().optional().nullable(),
  mode: z.enum(["WEEKLY_RANDOM", "MODULE_ALL", "DUE_SM2", "CUSTOM"]).optional().default("WEEKLY_RANDOM"),
  totalCards: z.number().int().min(1).max(200),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const sessions = await prisma.reviewSession.findMany({
      where: { userId: user.id },
      orderBy: { startedAt: "desc" },
      take: 15,
      include: {
        _count: { select: { logs: true } },
      },
    });

    return NextResponse.json({ sessions });
  } catch (error) {
    console.error("GET /api/review/sessions error:", error);
    return NextResponse.json({ error: "Erro ao carregar histórico de revisões" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const data = createSessionSchema.parse(body);

    const session = await prisma.reviewSession.create({
      data: {
        userId: user.id,
        weekId: data.weekId ?? null,
        mode: data.mode,
        totalCards: data.totalCards,
        correctCount: 0,
      },
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/review/sessions error:", error);
    return NextResponse.json({ error: "Erro ao iniciar sessão de revisão" }, { status: 500 });
  }
}
