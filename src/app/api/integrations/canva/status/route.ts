import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, prisma } from "@/lib/db/prisma";
import { CANVA_REQUIRED_SCOPES, getCanvaConfig } from "@/lib/canva/client";
import { getConfiguredAIProvider } from "@/lib/ai/flashcard-generator";

const updatePrefsSchema = z.object({
  defaultFolderId: z.string().nullable().optional(),
  defaultFolderName: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const config = getCanvaConfig();
    const connection = await prisma.canvaConnection.findUnique({
      where: { userId: user.id },
    });

    return NextResponse.json({
      oauthConfigured: config.isConfigured,
      redirectUri: config.redirectUri,
      requiredScopes: CANVA_REQUIRED_SCOPES,
      aiProvider: getConfiguredAIProvider(),
      connected: Boolean(connection),
      connection: connection
        ? {
            canvaUserId: connection.canvaUserId,
            canvaDisplayName: connection.canvaDisplayName,
            defaultFolderId: connection.defaultFolderId,
            defaultFolderName: connection.defaultFolderName,
            lastSyncedAt: connection.lastSyncedAt?.toISOString() ?? null,
            expiresAt: connection.expiresAt.toISOString(),
            scopes: connection.scopes,
          }
        : null,
    });
  } catch (error) {
    console.error("GET /api/integrations/canva/status error:", error);
    return NextResponse.json({ error: "Erro ao consultar status do Canva" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await request.json();
    const data = updatePrefsSchema.parse(body);

    const updated = await prisma.canvaConnection.update({
      where: { userId: user.id },
      data: {
        ...(data.defaultFolderId !== undefined ? { defaultFolderId: data.defaultFolderId } : {}),
        ...(data.defaultFolderName !== undefined
          ? { defaultFolderName: data.defaultFolderName }
          : {}),
      },
    });

    return NextResponse.json({
      defaultFolderId: updated.defaultFolderId,
      defaultFolderName: updated.defaultFolderName,
    });
  } catch (error) {
    console.error("PATCH /api/integrations/canva/status error:", error);
    return NextResponse.json({ error: "Erro ao salvar pasta padrão" }, { status: 500 });
  }
}

export async function DELETE() {
  try {
    const user = await getCurrentUser();
    await prisma.canvaConnection.deleteMany({ where: { userId: user.id } });
    return NextResponse.json({ disconnected: true });
  } catch (error) {
    console.error("DELETE /api/integrations/canva/status error:", error);
    return NextResponse.json({ error: "Erro ao desconectar conta Canva" }, { status: 500 });
  }
}
