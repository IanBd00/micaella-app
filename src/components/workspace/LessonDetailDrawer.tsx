"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Brain,
  Check,
  ExternalLink,
  FileText,
  FolderKanban,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  CATEGORY_META,
  FLASHCARD_TYPES,
  LESSON_CATEGORIES,
  LESSON_STATUSES,
  MANUAL_URGENCIES,
  MEDICAL_SPECIALTIES,
  STATUS_META,
  URGENCY_META,
  type FlashcardType,
  type LessonCategory,
  type LessonStatus,
  type ManualUrgency,
} from "@/lib/domain/constants";
import type { FlashcardItem, LessonItem } from "@/types/app";
import styles from "./LessonDetailDrawer.module.css";

interface LessonDetailDrawerProps {
  lessonId: string;
  onClose: () => void;
  onUpdated: (lesson: LessonItem) => void;
  onDeleted: (lessonId: string) => void;
  onToast: (message: string) => void;
}

interface DraftCard {
  question: string;
  answer: string;
  hint?: string;
  cardType: FlashcardType;
  source: "AI_GENERATED" | "HEURISTIC";
  selected: boolean;
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LessonDetailDrawer({
  lessonId,
  onClose,
  onUpdated,
  onDeleted,
  onToast,
}: LessonDetailDrawerProps) {
  const [lesson, setLesson] = useState<LessonItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"resumo" | "canva" | "flashcards">("resumo");

  // Campos editáveis
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<LessonCategory>("AULA_AVULSA");
  const [specialty, setSpecialty] = useState("Clínica Médica");
  const [clinicalCase, setClinicalCase] = useState("");
  const [status, setStatus] = useState<LessonStatus>("PENDENTE");
  const [manualUrgency, setManualUrgency] = useState<ManualUrgency>("AUTO");
  const [dueDate, setDueDate] = useState("");
  const [summaryNotes, setSummaryNotes] = useState("");
  const [keyTopics, setKeyTopics] = useState<string[]>([]);
  const [newTopic, setNewTopic] = useState("");
  const [canvaUrl, setCanvaUrl] = useState("");

  // Ações
  const [saving, setSaving] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [exportingCanva, setExportingCanva] = useState(false);

  // Flashcards
  const [newQuestion, setNewQuestion] = useState("");
  const [newAnswer, setNewAnswer] = useState("");
  const [newHint, setNewHint] = useState("");
  const [newCardType, setNewCardType] = useState<FlashcardType>("PERGUNTA_DIRETA");
  const [creatingCard, setCreatingCard] = useState(false);
  const [generatingAI, setGeneratingAI] = useState(false);
  const [drafts, setDrafts] = useState<DraftCard[]>([]);
  const [draftProvider, setDraftProvider] = useState<string | null>(null);

  const hydrate = (data: LessonItem) => {
    setLesson(data);
    setTitle(data.title);
    setCategory(data.category as LessonCategory);
    setSpecialty(data.specialty);
    setClinicalCase(data.clinicalCase || "");
    setStatus(data.status as LessonStatus);
    setManualUrgency(data.manualUrgency as ManualUrgency);
    setDueDate(toDatetimeLocal(data.dueDate));
    setSummaryNotes(data.summaryNotes || "");
    setKeyTopics(data.keyTopics || []);
    setCanvaUrl(data.canvaEditUrl || data.canvaViewUrl || "");
  };

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/lessons/${lessonId}`);
        const json = await res.json();
        if (active && res.ok && json.lesson) {
          hydrate(json.lesson);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [lessonId]);

  const handleSave = async () => {
    if (!lesson) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/lessons/${lesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category,
          specialty,
          clinicalCase: clinicalCase.trim() || null,
          status,
          manualUrgency,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          summaryNotes,
          keyTopics,
          canvaUrl: canvaUrl.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro ao salvar");
      hydrate(json.lesson);
      onUpdated(json.lesson);
      onToast("Alterações salvas!");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao salvar aula");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLesson = async () => {
    if (!lesson) return;
    if (!window.confirm("Deseja realmente excluir esta aula e seus flashcards?")) return;
    const res = await fetch(`/api/lessons/${lesson.id}`, { method: "DELETE" });
    if (res.ok) {
      onDeleted(lesson.id);
      onToast("Aula removida.");
      onClose();
    }
  };

  const addTopic = () => {
    const t = newTopic.trim();
    if (!t || keyTopics.includes(t)) return;
    setKeyTopics((prev) => [...prev, t]);
    setNewTopic("");
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !lesson) return;
    setUploadingPdf(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/lessons/${lesson.id}/pdf`, {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Falha ao processar PDF");
      hydrate(json.lesson);
      onUpdated(json.lesson);
      onToast(`PDF importado (${json.extractedPages || 0} páginas extraídas)!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao enviar PDF");
    } finally {
      setUploadingPdf(false);
      e.target.value = "";
    }
  };

  const handleCanvaExportPdf = async () => {
    if (!lesson) return;
    setExportingCanva(true);
    try {
      const res = await fetch("/api/integrations/canva/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro ao exportar via Canva API");
      hydrate(json.lesson);
      onUpdated(json.lesson);
      onToast(`Slides exportados do Canva (${json.pageCount} páginas)!`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Conecte sua conta Canva para exportar via API");
    } finally {
      setExportingCanva(false);
    }
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lesson || !newQuestion.trim() || !newAnswer.trim()) return;
    setCreatingCard(true);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lessonId: lesson.id,
          question: newQuestion.trim(),
          answer: newAnswer.trim(),
          hint: newHint.trim() || null,
          cardType: newCardType,
          source: "MANUAL",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro ao criar flashcard");
      const updatedLesson: LessonItem = {
        ...lesson,
        flashcardCount: (lesson.flashcards?.length ?? lesson.flashcardCount) + 1,
        flashcards: [json.flashcard as FlashcardItem, ...(lesson.flashcards ?? [])],
      };
      setLesson(updatedLesson);
      onUpdated(updatedLesson);
      setNewQuestion("");
      setNewAnswer("");
      setNewHint("");
      onToast("Flashcard adicionado!");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Erro ao criar flashcard");
    } finally {
      setCreatingCard(false);
    }
  };

  const handleGenerateDrafts = async () => {
    if (!lesson) return;
    setGeneratingAI(true);
    try {
      // Salva anotações atuais antes de gerar
      await fetch(`/api/lessons/${lesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summaryNotes, keyTopics }),
      });

      const res = await fetch("/api/flashcards/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.id, count: 5 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Erro ao gerar sugestões");
      setDraftProvider(json.provider);
      setDrafts(
        (json.drafts || []).map((d: Omit<DraftCard, "selected">) => ({
          ...d,
          selected: true,
        }))
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Falha na geração");
    } finally {
      setGeneratingAI(false);
    }
  };

  const handleSaveSelectedDrafts = async () => {
    if (!lesson) return;
    const chosen = drafts.filter((d) => d.selected);
    if (chosen.length === 0) return;

    const res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cards: chosen.map((c) => ({
          lessonId: lesson.id,
          question: c.question,
          answer: c.answer,
          hint: c.hint || null,
          cardType: c.cardType,
          source: c.source,
        })),
      }),
    });
    const json = await res.json();
    if (res.ok && json.flashcards) {
      const updatedLesson: LessonItem = {
        ...lesson,
        flashcardCount: (lesson.flashcards?.length ?? 0) + json.flashcards.length,
        flashcards: [...json.flashcards, ...(lesson.flashcards ?? [])],
      };
      setLesson(updatedLesson);
      onUpdated(updatedLesson);
      setDrafts([]);
      onToast(`${json.flashcards.length} flashcards salvos na aula!`);
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!lesson) return;
    const res = await fetch(`/api/flashcards/${cardId}`, { method: "DELETE" });
    if (res.ok) {
      const remaining = (lesson.flashcards ?? []).filter((c) => c.id !== cardId);
      const updatedLesson: LessonItem = {
        ...lesson,
        flashcardCount: remaining.length,
        flashcards: remaining,
      };
      setLesson(updatedLesson);
      onUpdated(updatedLesson);
    }
  };

  const catMeta = CATEGORY_META[category] ?? CATEGORY_META.AULA_AVULSA;
  const urgMeta = lesson ? URGENCY_META[lesson.urgency.level] : URGENCY_META.MEDIA;

  return (
    <div className="overlay-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className={styles.drawer} onClick={(e) => e.stopPropagation()}>
        <div className={styles.drawerHeader}>
          <div style={{ minWidth: 0 }}>
            {lesson && (
              <div className={styles.headerMeta}>
                <span
                  className="badge"
                  style={{ background: catMeta.softBg, color: catMeta.accentColor }}
                >
                  {catMeta.label}
                </span>
                <span
                  className="badge"
                  style={{ background: urgMeta.softBg, color: urgMeta.color }}
                >
                  {urgMeta.badge} · {lesson.urgency.reason}
                </span>
              </div>
            )}
            <h2 className={styles.drawerTitle}>
              {loading ? "Carregando aula..." : title || "Detalhes da Aula"}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Fechar detalhes"
          >
            <X size={20} />
          </button>
        </div>

        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "resumo" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("resumo")}
          >
            <BookOpen size={15} /> Resumo & Estudo
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "canva" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("canva")}
          >
            <FolderKanban size={15} /> Canva & PDF ({lesson?.attachmentCount ?? 0})
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === "flashcards" ? styles.tabBtnActive : ""}`}
            onClick={() => setActiveTab("flashcards")}
          >
            <Brain size={15} /> Flashcards ({lesson?.flashcards?.length ?? lesson?.flashcardCount ?? 0})
          </button>
        </div>

        <div className={styles.drawerBody}>
          {loading ? (
            <p style={{ color: "var(--ink-muted)" }}>Buscando conteúdo da aula...</p>
          ) : activeTab === "resumo" ? (
            <>
              <div className="field-group">
                <label className="field-label">Título da Aula</label>
                <input
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className={styles.formGrid2}>
                <div className="field-group">
                  <label className="field-label">Categoria</label>
                  <select
                    className="select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as LessonCategory)}
                  >
                    {LESSON_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Especialidade</label>
                  <select
                    className="select"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                  >
                    {MEDICAL_SPECIALTIES.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Status de Estudo</label>
                  <select
                    className="select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as LessonStatus)}
                  >
                    {LESSON_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label">Urgência</label>
                  <select
                    className="select"
                    value={manualUrgency}
                    onChange={(e) => setManualUrgency(e.target.value as ManualUrgency)}
                  >
                    {MANUAL_URGENCIES.map((u) => (
                      <option key={u} value={u}>
                        {u === "AUTO" ? "Automática (Motor ABL)" : u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">Data de Fechamento / Prazo</label>
                <input
                  type="datetime-local"
                  className="input"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label">Caso Clínico ABL</label>
                <input
                  className="input"
                  placeholder="Descrição resumida do caso clínico da semana..."
                  value={clinicalCase}
                  onChange={(e) => setClinicalCase(e.target.value)}
                />
              </div>

              <div className={styles.topicsEditor}>
                <label className="field-label">Tópicos-chave da Aula</label>
                <div className={styles.topicInputRow}>
                  <input
                    className="input"
                    placeholder="Adicionar tópico (ex: Critérios de Tokyo)..."
                    value={newTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTopic();
                      }
                    }}
                  />
                  <button type="button" className="btn btn-secondary" onClick={addTopic}>
                    <Plus size={15} /> Adicionar
                  </button>
                </div>
                {keyTopics.length > 0 && (
                  <div className={styles.topicList}>
                    {keyTopics.map((topic) => (
                      <span key={topic} className={styles.topicChip}>
                        {topic}
                        <button
                          type="button"
                          className={styles.topicRemove}
                          onClick={() => setKeyTopics((prev) => prev.filter((x) => x !== topic))}
                          aria-label={`Remover ${topic}`}
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="field-group">
                <label className="field-label">Resumo / Anotações de Estudo</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: "170px" }}
                  placeholder="Escreva seus pontos-chave no formato 'Conceito: explicação' para facilitar também a geração automática de flashcards..."
                  value={summaryNotes}
                  onChange={(e) => setSummaryNotes(e.target.value)}
                />
              </div>
            </>
          ) : activeTab === "canva" ? (
            <>
              <div className={styles.canvaBox}>
                <div className="field-group">
                  <label className="field-label">Link do Projeto no Canva</label>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <input
                      className="input"
                      placeholder="https://www.canva.com/design/..."
                      value={canvaUrl}
                      onChange={(e) => setCanvaUrl(e.target.value)}
                    />
                    <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
                      Vincular
                    </button>
                  </div>
                </div>

                {lesson?.canvaViewUrl && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    <a
                      href={lesson.canvaEditUrl || lesson.canvaViewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-secondary btn-sm"
                    >
                      <ExternalLink size={14} /> Abrir no Canva
                    </a>

                    {lesson.canvaDesignId && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleCanvaExportPdf}
                        disabled={exportingCanva}
                      >
                        <Sparkles size={14} />
                        {exportingCanva
                          ? "Exportando PDF via Canva API..."
                          : "Extrair texto via Canva API"}
                      </button>
                    )}
                  </div>
                )}

                {lesson?.canvaEmbedUrl && (
                  <iframe
                    src={lesson.canvaEmbedUrl}
                    title={`Preview Canva - ${lesson.title}`}
                    className={styles.embedFrame}
                    allowFullScreen
                  />
                )}
              </div>

              <div className={styles.uploadDrop}>
                <Upload size={22} style={{ color: "var(--brand)" }} />
                <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>
                  Upload de PDF exportado do Canva (Fallback rápido)
                </div>
                <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-secondary)" }}>
                  Baixe sua tutoria do Canva em PDF e solte aqui para extrair automaticamente os
                  tópicos e gerar flashcards.
                </p>
                <label className="btn btn-secondary btn-sm" style={{ marginTop: "4px" }}>
                  <FileText size={14} />
                  {uploadingPdf ? "Processando PDF..." : "Selecionar PDF"}
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={handlePdfUpload}
                    style={{ display: "none" }}
                    disabled={uploadingPdf}
                  />
                </label>
              </div>

              {lesson?.attachments && lesson.attachments.length > 0 && (
                <div className="field-group">
                  <label className="field-label">Arquivos Anexados</label>
                  {lesson.attachments.map((att) => (
                    <div
                      key={att.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "10px 12px",
                        borderRadius: "var(--radius-sm)",
                        border: "1px solid var(--border-subtle)",
                        background: "var(--bg-canvas)",
                        fontSize: "0.84rem",
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{att.fileName}</span>
                      <span className="font-mono" style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                        {att.pageCount ? `${att.pageCount} págs · ` : ""}
                        {Math.round(att.sizeBytes / 1024)} KB
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {lesson?.extractedText && (
                <div className="field-group">
                  <label className="field-label">Texto Extraído dos Slides / PDF</label>
                  <div className={styles.extractedPreview}>{lesson.extractedText}</div>
                </div>
              )}
            </>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.94rem" }}>
                    Geração Assistida de Flashcards
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--ink-secondary)" }}>
                    Cria perguntas clínicas a partir das suas anotações e PDFs anexados
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleGenerateDrafts}
                  disabled={generatingAI}
                >
                  <Sparkles size={15} />
                  {generatingAI ? "Gerando..." : "Gerar Flashcards"}
                </button>
              </div>

              {drafts.length > 0 && (
                <div className={styles.draftBox}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                    }}
                  >
                    <strong style={{ fontSize: "0.86rem", color: "var(--brand)" }}>
                      Sugestões geradas ({draftProvider === "heuristic" ? "Motor Local" : `IA · ${draftProvider}`})
                    </strong>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setDrafts([])}
                      >
                        Descartar
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleSaveSelectedDrafts}
                      >
                        <Check size={14} /> Salvar Selecionados ({drafts.filter((d) => d.selected).length})
                      </button>
                    </div>
                  </div>

                  {drafts.map((d, idx) => (
                    <label key={idx} className={styles.draftItem}>
                      <input
                        type="checkbox"
                        checked={d.selected}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, selected: e.target.checked } : item
                            )
                          )
                        }
                        style={{ marginTop: "4px" }}
                      />
                      <div style={{ flex: 1 }}>
                        <div className={styles.flashcardQuestion}>{d.question}</div>
                        <div className={styles.flashcardAnswer} style={{ marginTop: "4px" }}>
                          {d.answer}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}

              <form onSubmit={handleCreateCard} className={styles.flashcardForm}>
                <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>
                  Adicionar Flashcard Manualmente
                </div>
                <input
                  className="input"
                  placeholder="Pergunta (frente do card)..."
                  value={newQuestion}
                  onChange={(e) => setNewQuestion(e.target.value)}
                  required
                />
                <textarea
                  className="textarea"
                  style={{ minHeight: "76px" }}
                  placeholder="Resposta esperada (verso do card)..."
                  value={newAnswer}
                  onChange={(e) => setNewAnswer(e.target.value)}
                  required
                />
                <div className={styles.formGrid2}>
                  <input
                    className="input"
                    placeholder="Dica curta (opcional)"
                    value={newHint}
                    onChange={(e) => setNewHint(e.target.value)}
                  />
                  <select
                    className="select"
                    value={newCardType}
                    onChange={(e) => setNewCardType(e.target.value as FlashcardType)}
                  >
                    {FLASHCARD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" className="btn btn-secondary btn-sm" disabled={creatingCard}>
                    <Plus size={14} /> {creatingCard ? "Salvando..." : "Adicionar Card"}
                  </button>
                </div>
              </form>

              <div className={styles.cardList}>
                {(lesson?.flashcards ?? []).length === 0 ? (
                  <p style={{ fontSize: "0.86rem", color: "var(--ink-muted)", textAlign: "center" }}>
                    Nenhum flashcard nesta aula ainda. Cadastre manualmente ou gere automaticamente acima.
                  </p>
                ) : (
                  (lesson?.flashcards ?? []).map((card) => (
                    <div key={card.id} className={styles.flashcardRow}>
                      <div className={styles.flashcardQuestion}>{card.question}</div>
                      <div className={styles.flashcardAnswer}>{card.answer}</div>
                      <div className={styles.flashcardFoot}>
                        <span className="font-mono">
                          {card.cardType.replaceAll("_", " ")} · Reps: {card.repetitions} · Intervalo:{" "}
                          {card.intervalDays}d
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleDeleteCard(card.id)}
                          style={{ color: "var(--critical)" }}
                        >
                          <Trash2 size={14} /> Excluir
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>

        <div className={styles.drawerFooter}>
          <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteLesson}>
            <Trash2 size={14} /> Excluir Aula
          </button>

          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Fechar
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={saving || loading}
            >
              <Save size={14} /> {saving ? "Salvando..." : "Salvar Alterações"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
