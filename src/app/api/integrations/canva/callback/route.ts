import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/db/prisma";
import { exchangeCanvaAuthCode } from "@/lib/canva/client";

export async function GET(request: NextRequest) {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000";
  const redirectWith = (params: Record<string, string>) => {
    const url = new URL("/canva", baseUrl);
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
    const res = NextResponse.redirect(url);
    res.cookies.delete("canva_pkce_verifier");
    res.cookies.delete("canva_oauth_state");
    return res;
  };

  try {
    const code = request.nextUrl.searchParams.get("code");
    const state = request.nextUrl.searchParams.get("state");
    const oauthError = request.nextUrl.searchParams.get("error");

    if (oauthError) {
      return redirectWith({ error: `Autorização Canva cancelada: ${oauthError}` });
    }

    const expectedState = request.cookies.get("canva_oauth_state")?.value;
    const codeVerifier = request.cookies.get("canva_pkce_verifier")?.value;

    if (!code || !state || !expectedState || state !== expectedState || !codeVerifier) {
      return redirectWith({ error: "Sessão OAuth inválida ou expirada. Tente conectar novamente." });
    }

    const user = await getCurrentUser();
    await exchangeCanvaAuthCode({
      code,
      codeVerifier,
      userId: user.id,
    });

    return redirectWith({ connected: "1" });
  } catch (error) {
    console.error("GET /api/integrations/canva/callback error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao finalizar conexão com Canva";
    return redirectWith({ error: msg.slice(0, 180) });
  }
}
