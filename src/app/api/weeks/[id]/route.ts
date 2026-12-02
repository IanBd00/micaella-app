import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";

const updateWeekSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  focusNote: z.string().max(600).optional().nullable(),
  weekNumber: z.number().int().min(1).max(20).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const data = updateWeekSchema.parse(body);

    const week = await prisma.studyWeek.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.focusNote !== undefined ? { focusNote: data.focusNote?.trim() || null } : {}),
        ...(data.weekNumber !== undefined ? { weekNumber: data.weekNumber } : {}),
        ...(data.startDate !== undefined ? { startDate: new Date(data.startDate) } : {}),
        ...(data.endDate !== undefined ? { endDate: new Date(data.endDate) } : {}),
      },
    });

    return NextResponse.json({ week });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("PATCH /api/weeks/[id] error:", error);
    return NextResponse.json({ error: "Erro ao atualizar semana" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.studyWeek.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/weeks/[id] error:", error);
    return NextResponse.json({ error: "Erro ao excluir semana" }, { status: 500 });
  }
}
