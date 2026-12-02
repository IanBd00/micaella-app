import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/db/prisma";
import { listCanvaFolders } from "@/lib/canva/client";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    const parentId = request.nextUrl.searchParams.get("parentId") || "root";
    const folders = await listCanvaFolders(user.id, parentId);
    return NextResponse.json({ folders });
  } catch (error) {
    console.error("GET /api/integrations/canva/folders error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao listar pastas do Canva";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
