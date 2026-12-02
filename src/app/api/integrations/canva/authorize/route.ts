import { NextResponse } from "next/server";
import { buildCanvaAuthorizationRequest, getCanvaConfig } from "@/lib/canva/client";

export async function GET() {
  try {
    const config = getCanvaConfig();
    if (!config.isConfigured) {
      return NextResponse.json(
        {
          error:
            "Credenciais CANVA_CLIENT_ID e CANVA_CLIENT_SECRET não configuradas no .env.",
        },
        { status: 400 }
      );
    }

    const { authorizeUrl, codeVerifier, state } = buildCanvaAuthorizationRequest();
    const response = NextResponse.redirect(authorizeUrl);

    const cookieOptions = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600, // 10 minutos
    };

    response.cookies.set("canva_pkce_verifier", codeVerifier, cookieOptions);
    response.cookies.set("canva_oauth_state", state, cookieOptions);

    return response;
  } catch (error) {
    console.error("GET /api/integrations/canva/authorize error:", error);
    return NextResponse.json({ error: "Erro ao iniciar autenticação com Canva" }, { status: 500 });
  }
}
