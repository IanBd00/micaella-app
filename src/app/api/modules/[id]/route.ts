import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, prisma } from "@/lib/db/prisma";

const updateModuleSchema = z.object({
  title: z.string().min(2).max(160).optional(),
  subtitle: z.string().max(160).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await getCurrentUser();
    const body = await request.json();
    const data = updateModuleSchema.parse(body);

    const existing = await prisma.module.findFirst({ where: { id, userId: user.id } });
    if (!existing) {
      return NextResponse.json({ error: "Módulo não encontrado" }, { status: 404 });
    }

    if (data.isActive) {
      await prisma.module.updateMany({
        where: { userId: user.id, id: { not: id } },
        data: { isActive: false },
      });
    }

    const updated = await prisma.module.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.subtitle !== undefined ? { subtitle: data.subtitle?.trim() || null } : {}),
        ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
        ...(data.colorHex !== undefined ? { colorHex: data.colorHex } : {}),
        ...(data.startDate !== undefined ? { startDate: new Date(data.startDate) } : {}),
        ...(data.endDate !== undefined ? { endDate: new Date(data.endDate) } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
      include: { weeks: { orderBy: { weekNumber: "asc" } } },
    });

    return NextResponse.json({ module: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Dados inválidos", details: error.flatten() }, { status: 400 });
    }
    console.error("PATCH /api/modules/[id] error:", error);
    return NextResponse.json({ error: "Erro ao atualizar módulo" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await getCurrentUser();

    const existing = await prisma.module.findFirst({ where: { id, userId: user.id } });
    if (!existing) {
      return NextResponse.json({ error: "Módulo não encontrado" }, { status: 404 });
    }

    await prisma.module.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/modules/[id] error:", error);
    return NextResponse.json({ error: "Erro ao excluir módulo" }, { status: 500 });
  }
}
