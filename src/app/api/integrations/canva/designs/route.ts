import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/db/prisma";
import { listCanvaDesigns } from "@/lib/canva/client";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const folderId = request.nextUrl.searchParams.get("folderId") || undefined;
    const query = request.nextUrl.searchParams.get("q") || undefined;
    const designs = await listCanvaDesigns(user.id, { folderId, query });
    return NextResponse.json({ designs });
  } catch (error) {
    console.error("GET /api/integrations/canva/designs error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao listar projetos do Canva";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
