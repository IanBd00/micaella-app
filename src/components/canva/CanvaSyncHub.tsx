"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Link2,
  RefreshCw,
  Unlink,
  Upload,
} from "lucide-react";
import {
  CATEGORY_META,
  LESSON_CATEGORIES,
  MEDICAL_SPECIALTIES,
  type LessonCategory,
} from "@/lib/domain/constants";
import type {
  CanvaDesignPreview,
  CanvaFolderPreview,
  CanvaStatusResponse,
  ModuleItem,
} from "@/types/app";
import styles from "./CanvaSyncHub.module.css";

export function CanvaSyncHub() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<CanvaStatusResponse | null>(null);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [targetWeekId, setTargetWeekId] = useState("");
  const [targetCategory, setTargetCategory] = useState<LessonCategory>("TUTORIA");
  const [targetSpecialty, setTargetSpecialty] = useState("Cardiologia");
  const [targetDueDate, setTargetDueDate] = useState("");

  // OAuth conectado: pastas & designs
  const [folders, setFolders] = useState<CanvaFolderPreview[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState("all");
  const [designs, setDesigns] = useState<CanvaDesignPreview[]>([]);
  const [selectedDesignIds, setSelectedDesignIds] = useState<string[]>([]);
  const [loadingDesigns, setLoadingDesigns] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Fallback imediato (Link + PDF)
  const [quickTitle, setQuickTitle] = useState("");
  const [quickUrl, setQuickUrl] = useState("");
  const [quickPdfFile, setQuickPdfFile] = useState<File | null>(null);
  const [importingFallback, setImportingFallback] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3800);
  }, []);

  useEffect(() => {
    const connectedFlag = searchParams.get("connected");
    const errFlag = searchParams.get("error");
    if (connectedFlag === "1") showToast("Conta Canva conectada com sucesso!");
    if (errFlag) showToast(errFlag);
  }, [searchParams, showToast]);

  const loadBase = useCallback(async () => {
    const [stRes, modRes] = await Promise.all([
      fetch("/api/integrations/canva/status"),
      fetch("/api/modules"),
    ]);
    const stJson = await stRes.json();
    const modJson = await modRes.json();

    if (stRes.ok) {
      setStatus(stJson);
      if (stJson.connection?.defaultFolderId) {
        setSelectedFolderId(stJson.connection.defaultFolderId);
      }
    }
    if (modRes.ok && Array.isArray(modJson.modules)) {
      const list = modJson.modules as ModuleItem[];
      setModules(list);
      const activeMod = list.find((m) => m.isActive) ?? list[0];
      if (activeMod?.weeks?.[0]) {
        setTargetWeekId((prev) => prev || activeMod.weeks[0].id);
      }
    }
  }, []);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const loadCanvaCatalog = useCallback(async (folderId: string) => {
    setLoadingDesigns(true);
    try {
      const [fRes, dRes] = await Promise.all([
        fetch("/api/integrations/canva/folders"),
        fetch(`/api/integrations/canva/designs?folderId=${encodeURIComponent(folderId)}`),
      ]);
      const fJson = await fRes.json();
      const dJson = await dRes.json();
      if (fRes.ok && Array.isArray(fJson.folders)) setFolders(fJson.folders);
      if (dRes.ok && Array.isArray(dJson.designs)) setDesigns(dJson.designs);
    } finally {
      setLoadingDesigns(false);
    }
  }, []);

  useEffect(() => {
    if (status?.connected) {
      loadCanvaCatalog(selectedFolderId);
    }
  }, [status?.connected, selectedFolderId, loadCanvaCatalog]);

  const allWeeks = useMemo(
    () =>
      modules.flatMap((m) =>
        m.weeks.map((w) => ({
          id: w.id,
          label: `${m.title.split("·")[0].trim()} · ${w.title}`,
        }))
      ),
    [modules]
  );

  const toggleDesign = (id: string) => {
    setSelectedDesignIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSyncOfficial = async () => {
    if (!targetWeekId) {
      showToast("Selecione uma semana de destino.");
      return;
    }
    setSyncing(true);
    try {
      const res = await fetch("/api/integrations/canva/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weekId: targetWeekId,
          folderId: selectedFolderId === "all" ? undefined : selectedFolderId,
          designIds: selectedDesignIds.length > 0 ? selectedDesignIds : undefined,
          category: targetCategory,
          specialty: targetSpecialty,
          dueDate: targetDueDate ? new Date(targetDueDate).toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro na sincronização");
      setSelectedDesignIds([]);
      showToast(
        `Sincronizado! ${json.createdCount} nova(s) aula(s) e ${json.updatedCount} atualizada(s).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao sincronizar com Canva");
    } finally {
      setSyncing(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm("Desconectar sua conta do Canva?")) return;
    const res = await fetch("/api/integrations/canva/status", { method: "DELETE" });
    if (res.ok) {
      setDesigns([]);
      setFolders([]);
      await loadBase();
      showToast("Conta Canva desconectada.");
    }
  };

  const handleFallbackImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetWeekId) {
      showToast("Selecione a semana de destino.");
      return;
    }
    if (!quickTitle.trim() && !quickPdfFile) {
      showToast("Informe o título da tutoria ou anexe um PDF do Canva.");
      return;
    }

    setImportingFallback(true);
    try {
      const resolvedTitle =
        quickTitle.trim() ||
        (quickPdfFile ? quickPdfFile.name.replace(/\.pdf$/i, "") : "Tutoria do Canva");

      const createRes = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weekId: targetWeekId,
          title: resolvedTitle,
          category: targetCategory,
          specialty: targetSpecialty,
          dueDate: targetDueDate ? new Date(targetDueDate).toISOString() : null,
          canvaUrl: quickUrl.trim() || null,
          sourceType: quickUrl.trim() ? "CANVA_LINK" : "CANVA_PDF",
        }),
      });
      const createJson = await createRes.json();
      if (!createRes.ok) throw new Error(createJson.error || "Erro ao criar aula");

      let extraMsg = "";
      if (quickPdfFile && createJson.lesson?.id) {
        const form = new FormData();
        form.append("file", quickPdfFile);
        const pdfRes = await fetch(`/api/lessons/${createJson.lesson.id}/pdf`, {
          method: "POST",
          body: form,
        });
        const pdfJson = await pdfRes.json();
        if (pdfRes.ok) {
          extraMsg = ` + PDF extraído (${pdfJson.extractedPages || 0} págs)`;
        }
      }

      setQuickTitle("");
      setQuickUrl("");
      setQuickPdfFile(null);
      showToast(`"${resolvedTitle}" importada para a semana${extraMsg}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao importar do Canva");
    } finally {
      setImportingFallback(false);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <span
            className="font-mono"
            style={{ fontSize: "0.74rem", color: "var(--brand)", fontWeight: 600 }}
          >
            INTEGRAÇÃO DE PROJETOS · TUTORIAS NO CANVA
          </span>
          <h1 className={styles.title}>Projetos do Canva</h1>
          <p className={styles.subtitle}>
            Sincronize automaticamente sua pasta de tutorias pela API oficial do Canva (OAuth 2.0)
            ou importe instantaneamente colando o link / PDF do seu projeto.
          </p>
        </div>
      </div>

      {/* Configuração comum de destino da importação */}
      <section className={styles.panel}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "12px",
          }}
        >
          <div className="field-group">
            <label className="field-label">Semana de Destino</label>
            <select
              className="select"
              value={targetWeekId}
              onChange={(e) => setTargetWeekId(e.target.value)}
            >
              {allWeeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">Tipo de Aula ao Importar</label>
            <select
              className="select"
              value={targetCategory}
              onChange={(e) => setTargetCategory(e.target.value as LessonCategory)}
            >
              {LESSON_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">Especialidade Padrão</label>
            <select
              className="select"
              value={targetSpecialty}
              onChange={(e) => setTargetSpecialty(e.target.value)}
            >
              {MEDICAL_SPECIALTIES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">Data do Fechamento (opcional)</label>
            <input
              type="datetime-local"
              className="input"
              value={targetDueDate}
              onChange={(e) => setTargetDueDate(e.target.value)}
            />
          </div>
        </div>
      </section>

      <div className={styles.splitGrid}>
        {/* Coluna 1: Integração Oficial OAuth 2.0 */}
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>
            <FolderKanban size={20} style={{ color: "var(--brand)" }} />
            Sincronização Automática (Canva REST API)
          </h2>

          <div className={styles.statusRow}>
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>
                {status?.connected
                  ? `Conectado como ${status.connection?.canvaDisplayName || "Conta Canva"}`
                  : status?.oauthConfigured
                    ? "Credenciais prontas — aguardando login no Canva"
                    : "Aguardando credenciais no Canva Developer Portal"}
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--ink-secondary)", marginTop: "2px" }}>
                {status?.connected && status.connection?.lastSyncedAt
                  ? `Última sincronização: ${new Date(status.connection.lastSyncedAt).toLocaleString("pt-BR")}`
                  : "OAuth 2.0 com PKCE + rotação segura de tokens"}
              </div>
            </div>

            {status?.connected ? (
              <button type="button" className="btn btn-danger btn-sm" onClick={handleDisconnect}>
                <Unlink size={14} /> Desconectar
              </button>
            ) : status?.oauthConfigured ? (
              <a href="/api/integrations/canva/authorize" className="btn btn-primary btn-sm">
                <ExternalLink size={14} /> Conectar Canva
              </a>
            ) : (
              <span className="badge" style={{ background: "var(--high-soft)", color: "var(--high)" }}>
                Configurar .env
              </span>
            )}
          </div>

          {status?.connected ? (
            <>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                <select
                  className="select"
                  style={{ flex: 1, minWidth: "200px" }}
                  value={selectedFolderId}
                  onChange={(e) => setSelectedFolderId(e.target.value)}
                >
                  <option value="all">Todos os projetos recentes do Canva</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      Pasta: {f.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadCanvaCatalog(selectedFolderId)}
                  disabled={loadingDesigns}
                >
                  <RefreshCw size={14} /> Atualizar Lista
                </button>

                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleSyncOfficial}
                  disabled={syncing || designs.length === 0}
                >
                  <CheckCircle2 size={14} />
                  {syncing
                    ? "Sincronizando..."
                    : selectedDesignIds.length > 0
                      ? `Importar Selecionados (${selectedDesignIds.length})`
                      : "Sincronizar Pasta"}
                </button>
              </div>

              {loadingDesigns ? (
                <p style={{ color: "var(--ink-muted)", fontSize: "0.88rem" }}>
                  Buscando projetos na sua conta Canva...
                </p>
              ) : designs.length === 0 ? (
                <p style={{ color: "var(--ink-muted)", fontSize: "0.88rem" }}>
                  Nenhum design encontrado nesta pasta.
                </p>
              ) : (
                <div className={styles.designsGrid}>
                  {designs.map((d) => {
                    const isSelected = selectedDesignIds.includes(d.id);
                    return (
                      <div
                        key={d.id}
                        className={`${styles.designCard} ${isSelected ? styles.designCardSelected : ""}`}
                        onClick={() => toggleDesign(d.id)}
                      >
                        <div className={styles.designThumb}>
                          {d.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={d.thumbnailUrl} alt={d.title} />
                          ) : (
                            <FolderKanban size={26} style={{ color: "var(--ink-muted)" }} />
                          )}
                        </div>
                        <div className={styles.designInfo}>
                          <div className={styles.designTitle}>{d.title}</div>
                          <span className="font-mono" style={{ fontSize: "0.7rem", color: "var(--ink-muted)" }}>
                            {isSelected ? "Selecionado ✓" : "Clique para selecionar"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className={styles.guideBox}>
              <strong style={{ color: "var(--ink-primary)" }}>
                Como ativar a sincronização automática oficial do Canva (5 minutos):
              </strong>
              <ol>
                <li>
                  Acesse o{" "}
                  <a
                    href="https://www.canva.com/developers/"
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "var(--brand)", fontWeight: 700, textDecoration: "underline" }}
                  >
                    Canva Developer Portal
                  </a>{" "}
                  e crie uma integração em <em>Your integrations → Create an integration</em>.
                </li>
                <li>
                  Em <em>Authentication → Authorized redirects</em>, adicione exatamente:{" "}
                  <code className={styles.codeInline}>
                    {status?.redirectUri || "http://127.0.0.1:3000/api/integrations/canva/callback"}
                  </code>
                </li>
                <li>
                  Em <em>Scopes</em>, habilite:{" "}
                  <code className={styles.codeInline}>profile:read</code>,{" "}
                  <code className={styles.codeInline}>design:meta:read</code>,{" "}
                  <code className={styles.codeInline}>design:content:read</code> e{" "}
                  <code className={styles.codeInline}>folder:read</code>.
                </li>
                <li>
                  Copie <code className={styles.codeInline}>CANVA_CLIENT_ID</code> e{" "}
                  <code className={styles.codeInline}>CANVA_CLIENT_SECRET</code> no arquivo{" "}
                  <code className={styles.codeInline}>.env</code> e reinicie o servidor.
                </li>
              </ol>
            </div>
          )}
        </section>

        {/* Coluna 2: Fallback Imediato (Link + PDF do Canva) */}
        <section className={styles.panel}>
          <h2 className={styles.panelTitle}>
            <Link2 size={20} style={{ color: "var(--gold)" }} />
            Importação Rápida (Link ou PDF do Canva)
          </h2>
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
            Funciona imediatamente sem OAuth: cole o link de compartilhamento da tutoria no Canva
            (para preview embutido no app) e/ou envie o PDF exportado para extrair o texto e gerar
            flashcards.
          </p>

          <form
            onSubmit={handleFallbackImport}
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <div className="field-group">
              <label className="field-label">Título da Tutoria / Projeto *</label>
              <input
                className="input"
                placeholder="Ex: Tutoria 03 · Cetoacidose Diabética"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">Link do Projeto no Canva (opcional)</label>
              <input
                className="input"
                placeholder="https://www.canva.com/design/DAG.../view"
                value={quickUrl}
                onChange={(e) => setQuickUrl(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label">PDF Exportado do Canva (opcional)</label>
              <label
                className="btn btn-secondary"
                style={{ justifyContent: "flex-start", fontWeight: 500 }}
              >
                <Upload size={16} />
                {quickPdfFile ? quickPdfFile.name : "Escolher PDF dos slides do Canva..."}
                <input
                  type="file"
                  accept="application/pdf"
                  style={{ display: "none" }}
                  onChange={(e) => setQuickPdfFile(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <button type="submit" className="btn btn-primary" disabled={importingFallback}>
              {importingFallback ? "Importando..." : "Importar para o Mural da Semana"}
            </button>
          </form>
        </section>
      </div>

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
