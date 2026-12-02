import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

const createWeekSchema = z.object({
  moduleId: z.string().uuid(),
  weekNumber: z.number().int().min(1).max(20).optional(),
  title: z.string().min(2).max(160),
  focusNote: z.string().max(600).optional().nullable(),
  startDate: z.string(),
  endDate: z.string(),
});

export async function GET(request: NextRequest) {
  try {
    const moduleId = request.nextUrl.searchParams.get("moduleId");
    const weeks = await prisma.studyWeek.findMany({
      where: moduleId ? { moduleId } : undefined,
      orderBy: [{ startDate: "asc" }, { weekNumber: "asc" }],
      include: {
        module: { select: { id: true, title: true, colorHex: true, isActive: true } },
        _count: { select: { lessons: true } },
      },
    });

    return NextResponse.json({ weeks });
  } catch (error) {
    console.error("GET /api/weeks error:", error);
    return NextResponse.json({ error: "Erro ao buscar semanas" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const data = createWeekSchema.parse(body);

    const existingWeeks = await prisma.studyWeek.count({
      where: { moduleId: data.moduleId },
    });

    const week = await prisma.studyWeek.create({
      data: {
        moduleId: data.moduleId,
        weekNumber: data.weekNumber ?? existingWeeks + 1,
        title: data.title.trim(),
        focusNote: data.focusNote?.trim() || null,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
      },
    });

    return NextResponse.json({ week }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/weeks error:", error);
    return NextResponse.json({ error: "Erro ao criar semana" }, { status: 500 });
  }
}
