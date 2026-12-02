import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, prisma } from "@/lib/db/prisma";

const createModuleSchema = z.object({
  title: z.string().min(2).max(160),
  subtitle: z.string().max(160).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default("#0F5C52"),
  startDate: z.string(),
  endDate: z.string(),
  isActive: z.boolean().optional().default(true),
  createDefaultWeeks: z.boolean().optional().default(true),
  weeksCount: z.number().int().min(1).max(8).optional().default(4),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const modules = await prisma.module.findMany({
      where: { userId: user.id },
      orderBy: [{ isActive: "desc" }, { orderIndex: "asc" }, { startDate: "asc" }],
      include: {
        weeks: {
          orderBy: { weekNumber: "asc" },
          include: {
            lessons: {
              select: {
                id: true,
                status: true,
                category: true,
                dueDate: true,
                manualUrgency: true,
                _count: { select: { flashcards: true } },
              },
            },
          },
        },
      },
    });

    return NextResponse.json({ user, modules });
  } catch (error) {
    console.error("GET /api/modules error:", error);
    return NextResponse.json({ error: "Erro ao carregar módulos" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const data = createModuleSchema.parse(body);

    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return NextResponse.json({ error: "Datas inválidas" }, { status: 400 });
    }

    if (data.isActive) {
      await prisma.module.updateMany({
        where: { userId: user.id },
        data: { isActive: false },
      });
    }

    const existingCount = await prisma.module.count({ where: { userId: user.id } });

    const created = await prisma.module.create({
      data: {
        userId: user.id,
        title: data.title.trim(),
        subtitle: data.subtitle?.trim() || null,
        description: data.description?.trim() || null,
        colorHex: data.colorHex,
        startDate,
        endDate,
        isActive: data.isActive,
        orderIndex: existingCount,
        weeks: data.createDefaultWeeks
          ? {
              create: Array.from({ length: data.weeksCount }, (_, idx) => {
                const wStart = new Date(startDate.getTime() + idx * 7 * 24 * 60 * 60 * 1000);
                const wEnd = new Date(wStart.getTime() + 6 * 24 * 60 * 60 * 1000);
                return {
                  weekNumber: idx + 1,
                  title: `Semana ${idx + 1}`,
                  startDate: wStart,
                  endDate: wEnd,
                };
              }),
            }
          : undefined,
      },
      include: {
        weeks: { orderBy: { weekNumber: "asc" } },
      },
    });

    return NextResponse.json({ module: created }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("POST /api/modules error:", error);
    return NextResponse.json({ error: "Erro ao criar módulo" }, { status: 500 });
  }
}
