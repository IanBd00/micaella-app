"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Brain,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  FolderKanban,
  Kanban,
  LayoutGrid,
  Plus,
  Search,
} from "lucide-react";
import {
  CATEGORY_META,
  LESSON_CATEGORIES,
  LESSON_STATUSES,
  STATUS_META,
  URGENCY_META,
  type ComputedUrgencyLevel,
  type LessonCategory,
  type LessonStatus,
} from "@/lib/domain/constants";
import type { LessonItem, ModuleItem } from "@/types/app";
import { CreateLessonModal } from "./CreateLessonModal";
import { LessonDetailDrawer } from "./LessonDetailDrawer";
import styles from "./StudyWorkspace.module.css";

type ViewMode = "visionboard" | "kanban" | "semana";
type KanbanGrouping = "status" | "urgency";

function formatShortDate(iso: string | null): { day: string; time: string } {
  if (!iso) return { day: "Sem data", time: "Flexível" };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: "Sem data", time: "" };
  const day = d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return { day, time };
}

function coverGradientForCategory(category: string): string {
  switch (category) {
    case "TUTORIA":
      return "linear-gradient(135deg, #6E2417 0%, #A93B26 100%)";
    case "CASO_CLINICO":
      return "linear-gradient(135deg, #0D4A42 0%, #1C7A6D 100%)";
    case "CLINICA_CIRURGICA":
      return "linear-gradient(135deg, #173F56 0%, #2B6C8F 100%)";
    case "FARMACOLOGIA":
      return "linear-gradient(135deg, #6B3F0E 0%, #A6651A 100%)";
    case "HAC":
      return "linear-gradient(135deg, #1F513B 0%, #377E5F 100%)";
    case "CONFERENCIA":
      return "linear-gradient(135deg, #334155 0%, #52637A 100%)";
    default:
      return "linear-gradient(135deg, #4B5563 0%, #6B7280 100%)";
  }
}

export function StudyWorkspace() {
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState<string>("");
  const [selectedWeekId, setSelectedWeekId] = useState<string>("");
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<ViewMode>("visionboard");
  const [kanbanGrouping, setKanbanGrouping] = useState<KanbanGrouping>("status");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [draggedLessonId, setDraggedLessonId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const loadModules = useCallback(async () => {
    const res = await fetch("/api/modules");
    const json = await res.json();
    if (res.ok && Array.isArray(json.modules)) {
      const list = json.modules as ModuleItem[];
      setModules(list);
      if (list.length > 0) {
        const activeMod = list.find((m) => m.isActive) ?? list[0];
        setSelectedModuleId((prev) => prev || activeMod.id);
        const firstWeek = activeMod.weeks[0];
        if (firstWeek) {
          setSelectedWeekId((prev) => prev || firstWeek.id);
        }
      }
    }
  }, []);

  const loadLessons = useCallback(async (weekId: string) => {
    if (!weekId) {
      setLessons([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/lessons?weekId=${encodeURIComponent(weekId)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.lessons)) {
        setLessons(json.lessons);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModules();
  }, [loadModules]);

  useEffect(() => {
    if (selectedWeekId) {
      loadLessons(selectedWeekId);
    }
  }, [selectedWeekId, loadLessons]);

  const currentModule = useMemo(
    () => modules.find((m) => m.id === selectedModuleId) ?? modules[0] ?? null,
    [modules, selectedModuleId]
  );

  const currentWeeks = useMemo(() => currentModule?.weeks ?? [], [currentModule]);

  const currentWeek = useMemo(
    () => currentWeeks.find((w) => w.id === selectedWeekId) ?? currentWeeks[0] ?? null,
    [currentWeeks, selectedWeekId]
  );

  const handleModuleChange = (modId: string) => {
    setSelectedModuleId(modId);
    const mod = modules.find((m) => m.id === modId);
    if (mod && mod.weeks.length > 0) {
      setSelectedWeekId(mod.weeks[0].id);
    } else {
      setSelectedWeekId("");
      setLessons([]);
    }
  };

  const filteredLessons = useMemo(() => {
    return lessons.filter((l) => {
      if (categoryFilter !== "ALL" && l.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          l.title.toLowerCase().includes(q) ||
          l.specialty.toLowerCase().includes(q) ||
          (l.clinicalCase?.toLowerCase().includes(q) ?? false) ||
          l.keyTopics.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [lessons, categoryFilter, searchQuery]);

  const topUrgentLesson = useMemo(() => {
    return lessons.find(
      (l) => l.status !== "CONCLUIDO" && (l.urgency.level === "CRITICA" || l.urgency.isOverdue)
    );
  }, [lessons]);

  const completedCount = useMemo(
    () => lessons.filter((l) => l.status === "CONCLUIDO").length,
    [lessons]
  );
  const progressPct = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;
  const totalWeekFlashcards = useMemo(
    () => lessons.reduce((acc, l) => acc + l.flashcardCount, 0),
    [lessons]
  );

  const updateLessonQuick = async (
    lessonId: string,
    payload: { status?: LessonStatus; manualUrgency?: ComputedUrgencyLevel }
  ) => {
    const res = await fetch(`/api/lessons/${lessonId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok && json.lesson) {
      setLessons((prev) => {
        const updated = prev.map((l) => (l.id === lessonId ? json.lesson : l));
        return [...updated].sort((a, b) => b.urgency.score - a.urgency.score);
      });
    }
  };

  const handleKanbanDrop = async (targetKey: string) => {
    setDragOverCol(null);
    if (!draggedLessonId) return;
    const targetLesson = lessons.find((l) => l.id === draggedLessonId);
    setDraggedLessonId(null);
    if (!targetLesson) return;

    if (kanbanGrouping === "status") {
      if (targetLesson.status === targetKey) return;
      await updateLessonQuick(targetLesson.id, { status: targetKey as LessonStatus });
      showToast(`Movido para ${STATUS_META[targetKey as LessonStatus].label}`);
    } else {
      await updateLessonQuick(targetLesson.id, {
        manualUrgency: targetKey as ComputedUrgencyLevel,
      });
      showToast(`Prioridade ajustada para ${URGENCY_META[targetKey as ComputedUrgencyLevel].badge}`);
    }
  };

  const kanbanColumns = useMemo(() => {
    if (kanbanGrouping === "status") {
      const colors: Record<LessonStatus, string> = {
        PENDENTE: "#B83B24",
        ESTUDANDO: "#B4690E",
        REVISAO: "#22577A",
        CONCLUIDO: "#246A4D",
      };
      return LESSON_STATUSES.map((st) => ({
        key: st,
        title: STATUS_META[st].label,
        color: colors[st],
        items: filteredLessons.filter((l) => l.status === st),
      }));
    }

    const levels: ComputedUrgencyLevel[] = ["CRITICA", "ALTA", "MEDIA", "BAIXA"];
    return levels.map((lvl) => ({
      key: lvl,
      title: URGENCY_META[lvl].label,
      color: URGENCY_META[lvl].color,
      items: filteredLessons.filter((l) => l.urgency.level === lvl),
    }));
  }, [kanbanGrouping, filteredLessons]);

  return (
    <div className={styles.page}>
      {/* Cabeçalho Principal */}
      <div className={styles.topBar}>
        <div className={styles.headingBlock}>
          <span className={styles.eyebrow}>
            {currentModule ? currentModule.subtitle || "Módulo ABL Ativo" : "7º Período · Medicina UVV"}
          </span>
          <h1 className={styles.pageTitle}>Mural de Estudos & Prioridades</h1>
          <p className={styles.pageSubtitle}>
            Aulas organizadas automaticamente por urgência de fechamento, casos clínicos e revisão semanal.
          </p>
        </div>

        <div className={styles.topActions}>
          <Link
            href={currentWeek ? `/revisao?weekId=${currentWeek.id}` : "/revisao"}
            className="btn btn-secondary"
          >
            <Brain size={17} />
            Revisão da Semana ({totalWeekFlashcards})
          </Link>
          <Link href="/canva" className="btn btn-secondary">
            <FolderKanban size={17} />
            Sincronizar Canva
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCreateOpen(true)}
            disabled={!currentWeek}
          >
            <Plus size={17} />
            Nova Aula
          </button>
        </div>
      </div>

      {/* Seletor de Módulo e Semana + Progresso */}
      <section className={styles.contextStrip} aria-label="Contexto do módulo e semana">
        <div className={styles.selectors}>
          <div className={styles.selectorItem}>
            <span className={styles.selectorLabel}>Módulo</span>
            <select
              className={styles.compactSelect}
              value={selectedModuleId}
              onChange={(e) => handleModuleChange(e.target.value)}
              aria-label="Selecionar módulo mensal"
            >
              {modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.selectorItem}>
            <span className={styles.selectorLabel}>Semana</span>
            <select
              className={styles.compactSelect}
              value={selectedWeekId}
              onChange={(e) => setSelectedWeekId(e.target.value)}
              aria-label="Selecionar semana de estudo"
            >
              {currentWeeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className={styles.weekProgressBox}>
          <div className={styles.progressMeta}>
            <span className={styles.progressLabel}>
              {completedCount} de {lessons.length} aulas dominadas ({progressPct}%)
            </span>
            <div className={styles.progressTrack}>
              <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        </div>
      </section>

      {/* Faixa de Foco Imediato (Fechamento de Tutoria / Urgência Crítica) */}
      {topUrgentLesson && (
        <section className={styles.urgentBanner} aria-label="Prioridade imediata">
          <div className={styles.urgentLeft}>
            <div className={styles.urgentIconWrap}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <span className={styles.urgentTitle}>Foco Prioritário: {topUrgentLesson.title}</span>
                <span className={styles.urgentCountdown}>{topUrgentLesson.urgency.reason}</span>
              </div>
              <div className={styles.urgentDetail}>
                {topUrgentLesson.clinicalCase ||
                  `${topUrgentLesson.specialty} · Prioridade automática de fechamento antes das aulas avulsas.`}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {topUrgentLesson.canvaViewUrl && (
              <a
                href={topUrgentLesson.canvaEditUrl || topUrgentLesson.canvaViewUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
              >
                <ExternalLink size={14} /> Abrir Canva
              </a>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveLessonId(topUrgentLesson.id)}
            >
              Estudar Agora
            </button>
          </div>
        </section>
      )}

      {/* Toolbar: Alternador de Visões + Filtros */}
      <div className={styles.toolbar}>
        <div className={styles.segmented} role="tablist" aria-label="Modo de visualização">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "visionboard"}
            className={`${styles.segmentBtn} ${viewMode === "visionboard" ? styles.segmentBtnActive : ""}`}
            onClick={() => setViewMode("visionboard")}
          >
            <LayoutGrid size={15} /> Visionboard
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "kanban"}
            className={`${styles.segmentBtn} ${viewMode === "kanban" ? styles.segmentBtnActive : ""}`}
            onClick={() => setViewMode("kanban")}
          >
            <Kanban size={15} /> Kanban
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "semana"}
            className={`${styles.segmentBtn} ${viewMode === "semana" ? styles.segmentBtnActive : ""}`}
            onClick={() => setViewMode("semana")}
          >
            <Calendar size={15} /> Semana ABL
          </button>
        </div>

        <div className={styles.filterRow}>
          <div className={styles.searchWrap}>
            <Search size={15} className={styles.searchIcon} />
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Buscar tema, caso, especialidade..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            className="select"
            style={{ width: "auto", height: "36px", padding: "0 12px", fontSize: "0.85rem" }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrar por tipo de aula"
          >
            <option value="ALL">Todas as disciplinas</option>
            {LESSON_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_META[cat].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conteúdo da Visualização Selecionada */}
      {loading ? (
        <div className="empty-state">
          <h3>Carregando semana de estudos...</h3>
          <p>Organizando aulas e prioridades ABL.</p>
        </div>
      ) : filteredLessons.length === 0 ? (
        <div className="empty-state">
          <h3>Nenhuma aula encontrada nesta semana</h3>
          <p>
            Cadastre manualmente uma Tutoria, Farmacologia, HAC ou sincronize diretamente seus
            projetos do Canva.
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> Adicionar Primeira Aula
            </button>
            <Link href="/canva" className="btn btn-secondary">
              <FolderKanban size={16} /> Importar do Canva
            </Link>
          </div>
        </div>
      ) : viewMode === "visionboard" ? (
        <section className={styles.visionGrid} aria-label="Visionboard de aulas">
          {filteredLessons.map((lesson) => {
            const catMeta = CATEGORY_META[lesson.category as LessonCategory] ?? CATEGORY_META.AULA_AVULSA;
            const urgMeta = URGENCY_META[lesson.urgency.level];

            return (
              <article
                key={lesson.id}
                className={styles.visionCard}
                onClick={() => setActiveLessonId(lesson.id)}
              >
                <div
                  className={styles.visionCover}
                  style={{
                    background: lesson.canvaThumbnailUrl
                      ? undefined
                      : coverGradientForCategory(lesson.category),
                  }}
                >
                  {lesson.canvaThumbnailUrl && (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={lesson.canvaThumbnailUrl}
                        alt={lesson.title}
                        className={styles.visionCoverImg}
                      />
                      <div className={styles.visionCoverOverlay} />
                    </>
                  )}

                  <div className={styles.visionCoverTop}>
                    <span className={styles.specialtyChip}>{lesson.specialty}</span>
                    <span
                      className="badge"
                      style={{
                        background: "rgba(255,255,255,0.92)",
                        color: urgMeta.color,
                      }}
                    >
                      {urgMeta.badge} · {lesson.urgency.score}
                    </span>
                  </div>

                  <div className={styles.visionCoverBottom}>
                    <span
                      className="badge"
                      style={{
                        background: "rgba(24, 35, 32, 0.72)",
                        color: "#fff",
                        backdropFilter: "blur(4px)",
                      }}
                    >
                      {catMeta.label}
                    </span>
                    {lesson.sourceType.startsWith("CANVA") && (
                      <span className={styles.canvaTag}>Canva</span>
                    )}
                  </div>
                </div>

                <div className={styles.visionBody}>
                  <h3 className={styles.cardTitle}>{lesson.title}</h3>
                  {lesson.clinicalCase && (
                    <p className={styles.clinicalCaseText}>{lesson.clinicalCase}</p>
                  )}

                  <div
                    className={styles.urgencyReason}
                    style={{ background: urgMeta.softBg, color: urgMeta.color }}
                  >
                    <Clock size={13} />
                    <span>{lesson.urgency.reason}</span>
                  </div>

                  {lesson.keyTopics.length > 0 && (
                    <div className={styles.topicsRow}>
                      {lesson.keyTopics.slice(0, 3).map((topic) => (
                        <span key={topic} className={styles.topicPill}>
                          {topic}
                        </span>
                      ))}
                      {lesson.keyTopics.length > 3 && (
                        <span className={styles.topicPill}>+{lesson.keyTopics.length - 3}</span>
                      )}
                    </div>
                  )}
                </div>

                <div className={styles.visionFooter} onClick={(e) => e.stopPropagation()}>
                  <div className={styles.metaCluster}>
                    <span className={styles.metaUnit} title="Flashcards vinculados">
                      <Brain size={14} /> {lesson.flashcardCount}
                    </span>
                    {lesson.attachmentCount > 0 && (
                      <span className={styles.metaUnit} title="PDFs anexados">
                        <FileText size={14} /> {lesson.attachmentCount}
                      </span>
                    )}
                  </div>

                  <select
                    className={styles.statusMiniSelect}
                    value={lesson.status}
                    aria-label={`Status da aula ${lesson.title}`}
                    onChange={(e) =>
                      updateLessonQuick(lesson.id, { status: e.target.value as LessonStatus })
                    }
                  >
                    {LESSON_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })}
        </section>
      ) : viewMode === "kanban" ? (
        <section aria-label="Quadro Kanban de aulas">
          <div className={styles.kanbanSubbar}>
            <span style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
              Arraste os cards entre colunas para atualizar {kanbanGrouping === "status" ? "o progresso" : "a urgência"}.
            </span>
            <div className={styles.segmented}>
              <button
                type="button"
                className={`${styles.segmentBtn} ${kanbanGrouping === "status" ? styles.segmentBtnActive : ""}`}
                onClick={() => setKanbanGrouping("status")}
              >
                Por Fluxo de Estudo
              </button>
              <button
                type="button"
                className={`${styles.segmentBtn} ${kanbanGrouping === "urgency" ? styles.segmentBtnActive : ""}`}
                onClick={() => setKanbanGrouping("urgency")}
              >
                Por Triagem de Urgência
              </button>
            </div>
          </div>

          <div className={styles.kanbanBoard}>
            {kanbanColumns.map((col) => (
              <div
                key={col.key}
                className={`${styles.kanbanColumn} ${dragOverCol === col.key ? styles.kanbanColumnOver : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.key);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={() => handleKanbanDrop(col.key)}
              >
                <div className={styles.kanbanColHeader}>
                  <div className={styles.kanbanColTitleWrap}>
                    <span className={styles.colDot} style={{ background: col.color }} />
                    <span className={styles.kanbanColTitle}>{col.title}</span>
                  </div>
                  <span className={styles.kanbanCount}>{col.items.length}</span>
                </div>

                {col.items.map((lesson) => {
                  const catMeta =
                    CATEGORY_META[lesson.category as LessonCategory] ?? CATEGORY_META.AULA_AVULSA;
                  const urgMeta = URGENCY_META[lesson.urgency.level];
                  return (
                    <div
                      key={lesson.id}
                      draggable
                      onDragStart={() => setDraggedLessonId(lesson.id)}
                      onDragEnd={() => {
                        setDraggedLessonId(null);
                        setDragOverCol(null);
                      }}
                      onClick={() => setActiveLessonId(lesson.id)}
                      className={styles.kanbanCard}
                    >
                      <div className={styles.kanbanCardTop}>
                        <span
                          className="badge"
                          style={{ background: catMeta.softBg, color: catMeta.accentColor }}
                        >
                          {catMeta.shortLabel}
                        </span>
                        <span
                          className="badge"
                          style={{ background: urgMeta.softBg, color: urgMeta.color }}
                        >
                          {urgMeta.badge}
                        </span>
                      </div>

                      <div className={styles.kanbanCardTitle}>{lesson.title}</div>

                      <div style={{ fontSize: "0.78rem", color: "var(--ink-secondary)" }}>
                        {lesson.urgency.reason}
                      </div>

                      <div className={styles.kanbanCardMeta}>
                        <span>{lesson.specialty}</span>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <Brain size={13} /> {lesson.flashcardCount}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className={styles.weeklyList} aria-label="Grade da semana ABL">
          {filteredLessons.map((lesson) => {
            const catMeta = CATEGORY_META[lesson.category as LessonCategory] ?? CATEGORY_META.AULA_AVULSA;
            const urgMeta = URGENCY_META[lesson.urgency.level];
            const dateParts = formatShortDate(lesson.dueDate || lesson.scheduledDate);

            return (
              <article
                key={lesson.id}
                className={styles.weeklyRow}
                onClick={() => setActiveLessonId(lesson.id)}
              >
                <div className={styles.weeklyDateCol}>
                  <span className={styles.weeklyDayLabel}>{dateParts.day}</span>
                  <span className={styles.weeklyTimeLabel}>{dateParts.time}</span>
                </div>

                <div className={styles.weeklyInfo}>
                  <div className={styles.weeklyBadges}>
                    <span
                      className="badge"
                      style={{ background: catMeta.softBg, color: catMeta.accentColor }}
                    >
                      {catMeta.label}
                    </span>
                    <span className="badge" style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}>
                      {lesson.specialty}
                    </span>
                    <span className="badge" style={{ background: urgMeta.softBg, color: urgMeta.color }}>
                      {lesson.urgency.reason}
                    </span>
                  </div>
                  <h3 className={styles.cardTitle}>{lesson.title}</h3>
                  {lesson.clinicalCase && (
                    <div style={{ fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                      {lesson.clinicalCase}
                    </div>
                  )}
                </div>

                <div className={styles.weeklyActions} onClick={(e) => e.stopPropagation()}>
                  <span className="badge" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>
                    <Brain size={13} /> {lesson.flashcardCount} cards
                  </span>
                  <select
                    className={styles.statusMiniSelect}
                    value={lesson.status}
                    onChange={(e) =>
                      updateLessonQuick(lesson.id, { status: e.target.value as LessonStatus })
                    }
                  >
                    {LESSON_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {createOpen && currentWeek && (
        <CreateLessonModal
          weekId={currentWeek.id}
          weekTitle={currentWeek.title}
          onClose={() => setCreateOpen(false)}
          onCreated={(created) => {
            setLessons((prev) =>
              [created, ...prev].sort((a, b) => b.urgency.score - a.urgency.score)
            );
            showToast(`"${created.title}" adicionada à semana!`);
          }}
        />
      )}

      {activeLessonId && (
        <LessonDetailDrawer
          lessonId={activeLessonId}
          onClose={() => setActiveLessonId(null)}
          onUpdated={(updated) => {
            setLessons((prev) =>
              prev
                .map((l) => (l.id === updated.id ? updated : l))
                .sort((a, b) => b.urgency.score - a.urgency.score)
            );
          }}
          onDeleted={(deletedId) => {
            setLessons((prev) => prev.filter((l) => l.id !== deletedId));
          }}
          onToast={showToast}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
