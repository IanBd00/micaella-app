"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Eye,
  Lightbulb,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
} from "lucide-react";
import {
  CATEGORY_META,
  LESSON_CATEGORIES,
  type LessonCategory,
} from "@/lib/domain/constants";
import type { FlashcardItem, ModuleItem } from "@/types/app";
import styles from "./WeeklyReviewArena.module.css";

type ReviewMode = "WEEKLY_RANDOM" | "DUE_SM2" | "MODULE_ALL";
type Stage = "setup" | "active" | "summary";

interface SessionHistoryItem {
  id: string;
  mode: string;
  totalCards: number;
  correctCount: number;
  startedAt: string;
  completedAt: string | null;
}

interface AnswerOutcome {
  cardId: string;
  category: string;
  specialty: string;
  quality: 0 | 3 | 4 | 5;
}

export function WeeklyReviewArena() {
  const searchParams = useSearchParams();
  const initialWeekParam = searchParams.get("weekId") || "";

  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [selectedWeekId, setSelectedWeekId] = useState(initialWeekParam);
  const [mode, setMode] = useState<ReviewMode>("WEEKLY_RANDOM");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  const [deckPreview, setDeckPreview] = useState<FlashcardItem[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [distribution, setDistribution] = useState<Record<string, number>>({});
  const [sessions, setSessions] = useState<SessionHistoryItem[]>([]);
  const [loadingDeck, setLoadingDeck] = useState(true);

  // Estado da Sessão Ativa
  const [stage, setStage] = useState<Stage>("setup");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [queue, setQueue] = useState<FlashcardItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [scratchAnswer, setScratchAnswer] = useState("");
  const [cardStartedAt, setCardStartedAt] = useState<number>(Date.now());
  const [outcomes, setOutcomes] = useState<AnswerOutcome[]>([]);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  const loadInitial = useCallback(async () => {
    const [modRes, sessRes] = await Promise.all([
      fetch("/api/modules"),
      fetch("/api/review/sessions"),
    ]);
    const modJson = await modRes.json();
    const sessJson = await sessRes.json();

    if (modRes.ok && Array.isArray(modJson.modules)) {
      const list = modJson.modules as ModuleItem[];
      setModules(list);
      if (!initialWeekParam) {
        const activeMod = list.find((m) => m.isActive) ?? list[0];
        if (activeMod?.weeks?.[0]) {
          setSelectedWeekId((prev) => prev || activeMod.weeks[0].id);
        }
      }
    }
    if (sessRes.ok && Array.isArray(sessJson.sessions)) {
      setSessions(sessJson.sessions);
    }
  }, [initialWeekParam]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const currentModuleId = useMemo(() => {
    for (const m of modules) {
      if (m.weeks.some((w) => w.id === selectedWeekId)) return m.id;
    }
    return modules.find((m) => m.isActive)?.id ?? modules[0]?.id ?? "";
  }, [modules, selectedWeekId]);

  const loadDeck = useCallback(async () => {
    if (!selectedWeekId && !currentModuleId) return;
    setLoadingDeck(true);
    try {
      const params = new URLSearchParams({ mode });
      if (mode === "MODULE_ALL" && currentModuleId) {
        params.set("moduleId", currentModuleId);
      } else if (selectedWeekId) {
        params.set("weekId", selectedWeekId);
      }
      if (selectedCategories.length > 0) {
        params.set("categories", selectedCategories.join(","));
      }

      const res = await fetch(`/api/review/weekly?${params.toString()}`);
      const json = await res.json();
      if (res.ok) {
        setDeckPreview(json.deck || []);
        setDueCount(json.dueCount || 0);
        setDistribution(json.distribution || {});
      }
    } finally {
      setLoadingDeck(false);
    }
  }, [selectedWeekId, currentModuleId, mode, selectedCategories]);

  useEffect(() => {
    loadDeck();
  }, [loadDeck]);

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

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat]
    );
  };

  const startSession = async () => {
    if (deckPreview.length === 0) return;

    const res = await fetch("/api/review/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        weekId: mode === "MODULE_ALL" ? null : selectedWeekId || null,
        mode,
        totalCards: deckPreview.length,
      }),
    });
    const json = await res.json();
    setSessionId(json.session?.id ?? null);
    setQueue([...deckPreview]);
    setCurrentIndex(0);
    setOutcomes([]);
    setRevealed(false);
    setShowHint(false);
    setScratchAnswer("");
    setCardStartedAt(Date.now());
    setStage("active");
  };

  const currentCard = queue[currentIndex] ?? null;

  const handleRate = useCallback(
    async (quality: 0 | 3 | 4 | 5) => {
      if (!currentCard || submittingAnswer) return;
      setSubmittingAnswer(true);

      const isLastInQueue = currentIndex >= queue.length - 1 && quality !== 0;
      const elapsed = Math.max(0, Date.now() - cardStartedAt);

      try {
        await fetch("/api/review/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            flashcardId: currentCard.id,
            qualityRating: quality,
            responseTimeMs: elapsed,
            completeSession: isLastInQueue,
          }),
        });

        setOutcomes((prev) => [
          ...prev,
          {
            cardId: currentCard.id,
            category: currentCard.lesson?.category || "AULA_AVULSA",
            specialty: currentCard.lesson?.specialty || "Geral",
            quality,
          },
        ]);

        let nextQueue = queue;
        if (quality === 0) {
          // Re-enfileira no final da sessão para reforçar o tema errado imediatamente
          nextQueue = [...queue, currentCard];
          setQueue(nextQueue);
        }

        if (currentIndex + 1 >= nextQueue.length) {
          setStage("summary");
          loadInitial();
          loadDeck();
        } else {
          setCurrentIndex((i) => i + 1);
          setRevealed(false);
          setShowHint(false);
          setScratchAnswer("");
          setCardStartedAt(Date.now());
        }
      } finally {
        setSubmittingAnswer(false);
      }
    },
    [currentCard, submittingAnswer, currentIndex, queue, cardStartedAt, sessionId, loadInitial, loadDeck]
  );

  // Atalhos de teclado (Espaço para revelar, 1-4 para avaliar SM-2)
  useEffect(() => {
    if (stage !== "active") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) {
        return;
      }
      if (e.code === "Space" && !revealed) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed) {
        if (e.key === "1") handleRate(0);
        if (e.key === "2") handleRate(3);
        if (e.key === "3") handleRate(4);
        if (e.key === "4") handleRate(5);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stage, revealed, handleRate]);

  const summaryStats = useMemo(() => {
    const total = outcomes.length;
    const correct = outcomes.filter((o) => o.quality >= 3).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

    const byCat = new Map<string, { total: number; correct: number }>();
    for (const o of outcomes) {
      const entry = byCat.get(o.category) ?? { total: 0, correct: 0 };
      entry.total += 1;
      if (o.quality >= 3) entry.correct += 1;
      byCat.set(o.category, entry);
    }

    return {
      total,
      correct,
      pct,
      breakdown: Array.from(byCat.entries()).map(([cat, stats]) => ({
        cat,
        ...stats,
        pct: Math.round((stats.correct / stats.total) * 100),
      })),
    };
  }, [outcomes]);

  if (stage === "active" && currentCard) {
    const catKey = (currentCard.lesson?.category || "AULA_AVULSA") as LessonCategory;
    const catMeta = CATEGORY_META[catKey] ?? CATEGORY_META.AULA_AVULSA;
    const progressPct = Math.round(((currentIndex + 1) / queue.length) * 100);
    const intervals = currentCard.intervalPreview ?? { 0: "Agora", 3: "1 dia", 4: "1 dia", 5: "3 dias" };

    return (
      <div className={styles.arenaWrap}>
        <div className={styles.arenaTop}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setStage("setup")}
          >
            <ArrowLeft size={15} /> Encerrar Sessão
          </button>

          <span className="font-mono" style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--brand)" }}>
            Pergunta {currentIndex + 1} de {queue.length}
          </span>
        </div>

        <div className={styles.progressTrack}>
          <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
        </div>

        <article className={styles.cardStage}>
          <div className={styles.cardMetaRow}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <span
                className="badge"
                style={{ background: catMeta.softBg, color: catMeta.accentColor }}
              >
                {catMeta.label}
              </span>
              {currentCard.lesson?.specialty && (
                <span className="badge" style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}>
                  {currentCard.lesson.specialty}
                </span>
              )}
            </div>
            <span className="font-mono" style={{ fontSize: "0.73rem", color: "var(--ink-muted)" }}>
              {currentCard.cardType.replaceAll("_", " ")}
            </span>
          </div>

          <div>
            <h2 className={styles.questionHeading}>{currentCard.question}</h2>
            {currentCard.lesson?.title && (
              <div className={styles.lessonContext} style={{ marginTop: "6px" }}>
                Aula: {currentCard.lesson.title}
              </div>
            )}
          </div>

          {!revealed && (
            <>
              <div className="field-group">
                <label className="field-label">
                  Evocação ativa (opcional — escreva ou formule mentalmente antes de virar)
                </label>
                <textarea
                  className="textarea"
                  style={{ minHeight: "82px" }}
                  placeholder="Rascunhe sua resposta clínica ou conduta antes de conferir..."
                  value={scratchAnswer}
                  onChange={(e) => setScratchAnswer(e.target.value)}
                />
              </div>

              {currentCard.hint && (
                <div>
                  {showHint ? (
                    <div className={styles.hintBox}>
                      <strong>Dica Clínica:</strong> {currentCard.hint}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setShowHint(true)}
                    >
                      <Lightbulb size={14} /> Mostrar Dica
                    </button>
                  )}
                </div>
              )}

              <div style={{ marginTop: "auto", paddingTop: "8px" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: "100%", height: "46px" }}
                  onClick={() => setRevealed(true)}
                >
                  <Eye size={17} /> Revelar Resposta
                </button>
              </div>
            </>
          )}

          {revealed && (
            <>
              {scratchAnswer.trim() && (
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "var(--radius-md)",
                    background: "var(--bg-canvas)",
                    border: "1px solid var(--border-subtle)",
                    fontSize: "0.86rem",
                  }}
                >
                  <strong style={{ color: "var(--ink-muted)", fontSize: "0.74rem", display: "block" }}>
                    SEU RASCUNHO
                  </strong>
                  {scratchAnswer}
                </div>
              )}

              <div className={styles.answerBlock}>
                <span className={styles.answerLabel}>Resposta Esperada</span>
                <div className={styles.answerText}>{currentCard.answer}</div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    color: "var(--ink-secondary)",
                    marginBottom: "8px",
                    textAlign: "center",
                  }}
                >
                  Como você foi nesta questão? (Atualiza o algoritmo SM-2)
                </div>

                <div className={styles.ratingGrid}>
                  <button
                    type="button"
                    className={`${styles.ratingBtn} ${styles.ratingBtnAgain}`}
                    onClick={() => handleRate(0)}
                    disabled={submittingAnswer}
                  >
                    <span className={styles.ratingTitle} style={{ color: "var(--critical)" }}>
                      Errei
                    </span>
                    <span className={styles.ratingSub}>Rever {intervals[0]}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.ratingBtn} ${styles.ratingBtnHard}`}
                    onClick={() => handleRate(3)}
                    disabled={submittingAnswer}
                  >
                    <span className={styles.ratingTitle} style={{ color: "var(--high)" }}>
                      Difícil
                    </span>
                    <span className={styles.ratingSub}>{intervals[3]}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.ratingBtn} ${styles.ratingBtnGood}`}
                    onClick={() => handleRate(4)}
                    disabled={submittingAnswer}
                  >
                    <span className={styles.ratingTitle} style={{ color: "var(--brand)" }}>
                      Bom
                    </span>
                    <span className={styles.ratingSub}>{intervals[4]}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.ratingBtn} ${styles.ratingBtnEasy}`}
                    onClick={() => handleRate(5)}
                    disabled={submittingAnswer}
                  >
                    <span className={styles.ratingTitle} style={{ color: "var(--success)" }}>
                      Fácil
                    </span>
                    <span className={styles.ratingSub}>{intervals[5]}</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </article>

        <div className={styles.shortcutsBar}>
          Atalhos: <kbd>Espaço</kbd> revela resposta · <kbd>1</kbd> Errei · <kbd>2</kbd> Difícil ·{" "}
          <kbd>3</kbd> Bom · <kbd>4</kbd> Fácil
        </div>
      </div>
    );
  }

  if (stage === "summary") {
    return (
      <div className={styles.summaryCard}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <CheckCircle2 size={32} style={{ color: "var(--success)" }} />
          <div>
            <h1 style={{ fontSize: "1.55rem" }}>Revisão Concluída!</h1>
            <p style={{ margin: "2px 0 0", color: "var(--ink-secondary)", fontSize: "0.9rem" }}>
              Agendamento de repetição espaçada (SM-2) atualizado para todos os temas revisados.
            </p>
          </div>
        </div>

        <div className={styles.statsStrip}>
          <div className={styles.statBox}>
            <span className={styles.statValue}>{summaryStats.pct}%</span>
            <span className={styles.statLabel}>Aproveitamento</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statValue}>
              {summaryStats.correct}/{summaryStats.total}
            </span>
            <span className={styles.statLabel}>Respostas consolidadas</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statValue}>{summaryStats.breakdown.length}</span>
            <span className={styles.statLabel}>Disciplinas revisadas</span>
          </div>
        </div>

        <div className={styles.breakdownList}>
          <strong style={{ fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
            Desempenho por Disciplina da Semana
          </strong>
          {summaryStats.breakdown.map((row) => {
            const meta = CATEGORY_META[row.cat as LessonCategory] ?? CATEGORY_META.AULA_AVULSA;
            return (
              <div key={row.cat} className={styles.breakdownRow}>
                <span
                  className="badge"
                  style={{ background: meta.softBg, color: meta.accentColor }}
                >
                  {meta.label}
                </span>
                <span className="font-mono" style={{ fontSize: "0.82rem", fontWeight: 600 }}>
                  {row.correct}/{row.total} ({row.pct}%)
                </span>
              </div>
            );
          })}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
          <Link href="/" className="btn btn-secondary">
            Voltar ao Mural
          </Link>
          <button type="button" className="btn btn-primary" onClick={() => setStage("setup")}>
            <RotateCcw size={16} /> Nova Sessão de Revisão
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <span
            className="font-mono"
            style={{ fontSize: "0.74rem", color: "var(--brand)", fontWeight: 600 }}
          >
            ESTUDO ATIVO · PERGUNTA-RESPOSTA ALEATÓRIA + SM-2
          </span>
          <h1 className={styles.title}>Revisão Semanal & Flashcards</h1>
          <p className={styles.subtitle}>
            Embaralhe automaticamente perguntas de Tutoria, Farmacologia, HAC, Clínica Cirúrgica e
            Conferência vistas na semana para fixação clínica real.
          </p>
        </div>
      </div>

      <div className={styles.setupGrid}>
        <section className={styles.panel}>
          <div className="field-group">
            <label className="field-label">Semana de Referência</label>
            <select
              className="select"
              value={selectedWeekId}
              onChange={(e) => setSelectedWeekId(e.target.value)}
              disabled={mode === "MODULE_ALL"}
            >
              {allWeeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">Modo de Revisão</label>
            <div className={styles.modeGrid}>
              <button
                type="button"
                className={`${styles.modeCard} ${mode === "WEEKLY_RANDOM" ? styles.modeCardActive : ""}`}
                onClick={() => setMode("WEEKLY_RANDOM")}
              >
                <span className={styles.modeTitle}>
                  <Shuffle size={14} style={{ marginRight: "5px", verticalAlign: "-2px" }} />
                  Semana Aleatória
                </span>
                <span className={styles.modeDesc}>
                  Intercala aleatoriamente todas as matérias da semana
                </span>
              </button>

              <button
                type="button"
                className={`${styles.modeCard} ${mode === "DUE_SM2" ? styles.modeCardActive : ""}`}
                onClick={() => setMode("DUE_SM2")}
              >
                <span className={styles.modeTitle}>
                  <Brain size={14} style={{ marginRight: "5px", verticalAlign: "-2px" }} />
                  Pendentes SM-2
                </span>
                <span className={styles.modeDesc}>
                  Somente cards agendados para revisão hoje
                </span>
              </button>

              <button
                type="button"
                className={`${styles.modeCard} ${mode === "MODULE_ALL" ? styles.modeCardActive : ""}`}
                onClick={() => setMode("MODULE_ALL")}
              >
                <span className={styles.modeTitle}>
                  <Sparkles size={14} style={{ marginRight: "5px", verticalAlign: "-2px" }} />
                  Módulo Inteiro
                </span>
                <span className={styles.modeDesc}>
                  Simulado geral com todas as semanas do módulo
                </span>
              </button>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">
              Filtrar Disciplinas (vazio = mistura todas as matérias vistas na semana)
            </label>
            <div className={styles.catChips}>
              {LESSON_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                const count = distribution[cat] || 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`${styles.catChip} ${active ? styles.catChipActive : ""}`}
                    onClick={() => toggleCategory(cat)}
                  >
                    <span>{CATEGORY_META[cat].shortLabel}</span>
                    {count > 0 && <span className="font-mono" style={{ opacity: 0.85 }}>({count})</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.statsStrip}>
            <div className={styles.statBox}>
              <span className={styles.statValue}>{loadingDeck ? "—" : deckPreview.length}</span>
              <span className={styles.statLabel}>Cards nesta sessão</span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statValue}>{loadingDeck ? "—" : dueCount}</span>
              <span className={styles.statLabel}>Para revisar hoje</span>
            </div>
            <div className={styles.statBox}>
              <span className={styles.statValue}>{Object.keys(distribution).length}</span>
              <span className={styles.statLabel}>Áreas misturadas</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ height: "46px", fontSize: "0.96rem" }}
            onClick={startSession}
            disabled={loadingDeck || deckPreview.length === 0}
          >
            <Play size={17} />
            {deckPreview.length > 0
              ? `Iniciar Pergunta-Resposta Aleatória (${deckPreview.length} cards)`
              : "Nenhum flashcard disponível para este filtro"}
          </button>
        </section>

        {/* Histórico recente */}
        <aside className={styles.panel}>
          <h2 style={{ fontSize: "1.15rem" }}>Histórico de Revisões</h2>
          {sessions.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
              Suas sessões semanais de flashcards aparecerão aqui com taxa de retenção e evolução.
            </p>
          ) : (
            <div className={styles.historyList}>
              {sessions.slice(0, 7).map((s) => {
                const rate = s.totalCards > 0 ? Math.round((s.correctCount / s.totalCards) * 100) : 0;
                return (
                  <div key={s.id} className={styles.historyRow}>
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {s.mode === "WEEKLY_RANDOM"
                          ? "Revisão Semanal Aleatória"
                          : s.mode === "DUE_SM2"
                            ? "Pendentes SM-2"
                            : "Módulo Completo"}
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                        {new Date(s.startedAt).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </div>
                    <span
                      className="badge font-mono"
                      style={{
                        background: rate >= 75 ? "var(--success-soft)" : "var(--high-soft)",
                        color: rate >= 75 ? "var(--success)" : "var(--high)",
                      }}
                    >
                      {s.correctCount}/{s.totalCards} ({rate}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div
            style={{
              marginTop: "auto",
              padding: "14px",
              borderRadius: "var(--radius-md)",
              background: "var(--bg-canvas)",
              border: "1px solid var(--border-subtle)",
              fontSize: "0.82rem",
              color: "var(--ink-secondary)",
              lineHeight: 1.5,
            }}
          >
            <strong style={{ color: "var(--ink-primary)", display: "block", marginBottom: "4px" }}>
              Dica para alimentar novos flashcards
            </strong>
            Abra qualquer aula no <Link href="/" style={{ color: "var(--brand)", fontWeight: 700 }}>Mural de Aulas</Link>,
            vá na aba <em>Flashcards</em> e crie manualmente ou use a geração automática a partir das suas
            anotações e PDFs do Canva.
          </div>
        </aside>
      </div>
    </div>
  );
}
