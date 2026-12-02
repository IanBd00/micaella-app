import { prisma } from "@/lib/db/prisma";
import { decryptSecret, encryptSecret, generatePkcePair } from "@/lib/security/crypto";

const CANVA_AUTH_BASE = "https://www.canva.com/api/oauth/authorize";
const CANVA_API_BASE = "https://api.canva.com/rest/v1";

export const CANVA_REQUIRED_SCOPES = [
  "profile:read",
  "design:meta:read",
  "design:content:read",
  "folder:read",
] as const;

export interface ParsedCanvaUrl {
  designId: string;
  viewUrl: string;
  editUrl: string;
  embedUrl: string;
}

export interface CanvaDesignItem {
  id: string;
  title: string;
  thumbnailUrl: string | null;
  editUrl: string | null;
  viewUrl: string | null;
  updatedAt: string | null;
  createdAt: string | null;
}

export interface CanvaFolderItem {
  id: string;
  name: string;
  thumbnailUrl: string | null;
  updatedAt: string | null;
}

// Mutex em memória para impedir race conditions na rotação de refresh tokens single-use do Canva
const refreshLocks = new Map<string, Promise<string>>();

export function getCanvaConfig() {
  const clientId = process.env.CANVA_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.CANVA_CLIENT_SECRET?.trim() || "";
  const redirectUri =
    process.env.CANVA_REDIRECT_URI?.trim() ||
    `${process.env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:3000"}/api/integrations/canva/callback`;

  return {
    clientId,
    clientSecret,
    redirectUri,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

/**
 * Fallback inteligente: interpreta links compartilháveis/de edição do Canva
 * (ex: https://www.canva.com/design/DAGAbc12345/xyz/view ou /edit)
 * e gera URL oficial de embed + link direto.
 */
export function parseCanvaShareUrl(rawUrl: string): ParsedCanvaUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname.includes("canva.com")) {
      return null;
    }

    const match = parsed.pathname.match(/\/design\/([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?/);
    if (!match) return null;

    const designId = match[1];
    const tokenPart = match[2] && !["view", "edit", "watch"].includes(match[2]) ? `/${match[2]}` : "";
    const base = `https://www.canva.com/design/${designId}${tokenPart}`;

    return {
      designId,
      viewUrl: `${base}/view`,
      editUrl: `${base}/edit`,
      embedUrl: `${base}/view?embed`,
    };
  } catch {
    return null;
  }
}

export function buildCanvaAuthorizationRequest() {
  const config = getCanvaConfig();
  if (!config.isConfigured) {
    throw new Error("Credenciais CANVA_CLIENT_ID e CANVA_CLIENT_SECRET não configuradas.");
  }

  const pkce = generatePkcePair();
  const params = new URLSearchParams({
    code_challenge_method: "S256",
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: CANVA_REQUIRED_SCOPES.join(" "),
    code_challenge: pkce.codeChallenge,
    state: pkce.state,
  });

  return {
    authorizeUrl: `${CANVA_AUTH_BASE}?${params.toString()}`,
    codeVerifier: pkce.codeVerifier,
    state: pkce.state,
  };
}

function buildBasicAuthHeader(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

export async function exchangeCanvaAuthCode(params: {
  code: string;
  codeVerifier: string;
  userId: string;
}) {
  const config = getCanvaConfig();
  if (!config.isConfigured) {
    throw new Error("Canva OAuth não configurado.");
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    code_verifier: params.codeVerifier,
    redirect_uri: config.redirectUri,
  });

  const tokenRes = await fetch(`${CANVA_API_BASE}/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: buildBasicAuthHeader(config.clientId, config.clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Falha ao trocar código OAuth do Canva (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope?: string;
  };

  // Busca perfil básico do usuário no Canva
  let canvaUserId: string | null = null;
  let canvaDisplayName: string | null = null;
  try {
    const meRes = await fetch(`${CANVA_API_BASE}/users/me/profile`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (meRes.ok) {
      const meJson = (await meRes.json()) as {
        profile?: { display_name?: string };
      };
      canvaDisplayName = meJson.profile?.display_name ?? null;
    }
    const idRes = await fetch(`${CANVA_API_BASE}/users/me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (idRes.ok) {
      const idJson = (await idRes.json()) as { team_user?: { user_id?: string } };
      canvaUserId = idJson.team_user?.user_id ?? null;
    }
  } catch {
    // Perfil opcional
  }

  const expiresAt = new Date(Date.now() + Math.max(60, tokenData.expires_in - 60) * 1000);

  return prisma.canvaConnection.upsert({
    where: { userId: params.userId },
    update: {
      canvaUserId,
      canvaDisplayName,
      accessTokenEnc: encryptSecret(tokenData.access_token),
      refreshTokenEnc: encryptSecret(tokenData.refresh_token),
      scopes: tokenData.scope || CANVA_REQUIRED_SCOPES.join(" "),
      expiresAt,
    },
    create: {
      userId: params.userId,
      canvaUserId,
      canvaDisplayName,
      accessTokenEnc: encryptSecret(tokenData.access_token),
      refreshTokenEnc: encryptSecret(tokenData.refresh_token),
      scopes: tokenData.scope || CANVA_REQUIRED_SCOPES.join(" "),
      expiresAt,
    },
  });
}

/**
 * Obtém um access_token válido. Se estiver expirado ou a menos de 2 min de expirar,
 * renova com lock atômico para proteger refresh tokens single-use do Canva.
 */
export async function getValidCanvaAccessToken(userId: string): Promise<string> {
  const connection = await prisma.canvaConnection.findUnique({ where: { userId } });
  if (!connection) {
    throw new Error("Conta Canva não conectada.");
  }

  const bufferMs = 2 * 60 * 1000;
  if (connection.expiresAt.getTime() - Date.now() > bufferMs) {
    return decryptSecret(connection.accessTokenEnc);
  }

  const existingRefresh = refreshLocks.get(userId);
  if (existingRefresh) {
    return existingRefresh;
  }

  const refreshPromise = (async () => {
    try {
      const latest = await prisma.canvaConnection.findUnique({ where: { userId } });
      if (!latest) throw new Error("Conexão Canva removida.");
      if (latest.expiresAt.getTime() - Date.now() > bufferMs) {
        return decryptSecret(latest.accessTokenEnc);
      }

      const config = getCanvaConfig();
      const refreshToken = decryptSecret(latest.refreshTokenEnc);

      const res = await fetch(`${CANVA_API_BASE}/oauth/token`, {
        method: "POST",
        headers: {
          Authorization: buildBasicAuthHeader(config.clientId, config.clientSecret),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: refreshToken,
        }).toString(),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Falha ao renovar token Canva (${res.status}): ${errText}`);
      }

      const refreshed = (await res.json()) as {
        access_token: string;
        refresh_token: string;
        expires_in: number;
      };

      const nextExpiresAt = new Date(Date.now() + Math.max(60, refreshed.expires_in - 60) * 1000);

      await prisma.canvaConnection.update({
        where: { userId },
        data: {
          accessTokenEnc: encryptSecret(refreshed.access_token),
          refreshTokenEnc: encryptSecret(refreshed.refresh_token),
          expiresAt: nextExpiresAt,
        },
      });

      return refreshed.access_token;
    } finally {
      refreshLocks.delete(userId);
    }
  })();

  refreshLocks.set(userId, refreshPromise);
  return refreshPromise;
}

export async function listCanvaFolders(userId: string, parentFolderId = "root"): Promise<CanvaFolderItem[]> {
  const token = await getValidCanvaAccessToken(userId);
  const url = `${CANVA_API_BASE}/folders/${encodeURIComponent(parentFolderId)}/items?item_types=folder`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao listar pastas do Canva (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      type: string;
      folder?: {
        id: string;
        name: string;
        thumbnail?: { url?: string };
        updated_at?: number;
      };
    }>;
  };

  return (data.items ?? [])
    .filter((item) => item.type === "folder" && item.folder)
    .map((item) => ({
      id: item.folder!.id,
      name: item.folder!.name,
      thumbnailUrl: item.folder!.thumbnail?.url ?? null,
      updatedAt: item.folder!.updated_at
        ? new Date(item.folder!.updated_at * 1000).toISOString()
        : null,
    }));
}

export async function listCanvaDesigns(
  userId: string,
  options?: { folderId?: string; query?: string }
): Promise<CanvaDesignItem[]> {
  const token = await getValidCanvaAccessToken(userId);

  if (options?.folderId && options.folderId !== "all") {
    const url = `${CANVA_API_BASE}/folders/${encodeURIComponent(options.folderId)}/items?item_types=design`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro ao listar designs da pasta no Canva (${res.status}): ${errText}`);
    }
    const data = (await res.json()) as {
      items?: Array<{
        type: string;
        design?: {
          id: string;
          title?: string;
          thumbnail?: { url?: string };
          urls?: { edit_url?: string; view_url?: string };
          updated_at?: number;
          created_at?: number;
        };
      }>;
    };

    const list = (data.items ?? [])
      .filter((i) => i.type === "design" && i.design)
      .map((i) => ({
        id: i.design!.id,
        title: i.design!.title || "Projeto sem título",
        thumbnailUrl: i.design!.thumbnail?.url ?? null,
        editUrl: i.design!.urls?.edit_url ?? `https://www.canva.com/design/${i.design!.id}/edit`,
        viewUrl: i.design!.urls?.view_url ?? `https://www.canva.com/design/${i.design!.id}/view`,
        updatedAt: i.design!.updated_at ? new Date(i.design!.updated_at * 1000).toISOString() : null,
        createdAt: i.design!.created_at ? new Date(i.design!.created_at * 1000).toISOString() : null,
      }));

    if (options.query) {
      const q = options.query.toLowerCase();
      return list.filter((d) => d.title.toLowerCase().includes(q));
    }
    return list;
  }

  const params = new URLSearchParams({ sort_by: "modified_descending" });
  if (options?.query) params.set("query", options.query);

  const res = await fetch(`${CANVA_API_BASE}/designs?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao listar designs do Canva (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      title?: string;
      thumbnail?: { url?: string };
      urls?: { edit_url?: string; view_url?: string };
      updated_at?: number;
      created_at?: number;
    }>;
  };

  return (data.items ?? []).map((d) => ({
    id: d.id,
    title: d.title || "Projeto sem título",
    thumbnailUrl: d.thumbnail?.url ?? null,
    editUrl: d.urls?.edit_url ?? `https://www.canva.com/design/${d.id}/edit`,
    viewUrl: d.urls?.view_url ?? `https://www.canva.com/design/${d.id}/view`,
    updatedAt: d.updated_at ? new Date(d.updated_at * 1000).toISOString() : null,
    createdAt: d.created_at ? new Date(d.created_at * 1000).toISOString() : null,
  }));
}

/**
 * Solicita a exportação assíncrona de um design do Canva em PDF, aguarda conclusão
 * com polling limitado e retorna o Buffer do PDF baixado.
 */
export async function exportCanvaDesignToPdf(userId: string, designId: string): Promise<Buffer> {
  const token = await getValidCanvaAccessToken(userId);

  const createRes = await fetch(`${CANVA_API_BASE}/exports`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      design_id: designId,
      format: { type: "pdf" },
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Erro ao iniciar exportação PDF no Canva (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as {
    job?: { id: string; status: string; urls?: string[] };
  };

  const jobId = created.job?.id;
  if (!jobId) {
    throw new Error("Resposta inesperada da Canva Exports API: job.id ausente.");
  }

  let downloadUrl: string | null = created.job?.urls?.[0] ?? null;

  for (let attempt = 0; attempt < 20 && !downloadUrl; attempt++) {
    await new Promise((r) => setTimeout(r, 1500));
    const pollRes = await fetch(`${CANVA_API_BASE}/exports/${encodeURIComponent(jobId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!pollRes.ok) continue;
    const pollData = (await pollRes.json()) as {
      job?: { status: string; urls?: string[]; error?: { message?: string } };
    };
    if (pollData.job?.status === "success" && pollData.job.urls?.[0]) {
      downloadUrl = pollData.job.urls[0];
      break;
    }
    if (pollData.job?.status === "failed") {
      throw new Error(pollData.job.error?.message || "Exportação PDF falhou no Canva.");
    }
  }

  if (!downloadUrl) {
    throw new Error("Tempo limite excedido aguardando exportação PDF do Canva.");
  }

  const pdfRes = await fetch(downloadUrl);
  if (!pdfRes.ok) {
    throw new Error(`Falha ao baixar PDF exportado do Canva (${pdfRes.status}).`);
  }

  const arr = await pdfRes.arrayBuffer();
  return Buffer.from(arr);
}
