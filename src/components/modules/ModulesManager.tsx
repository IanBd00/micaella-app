"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarPlus, CheckCircle2, Plus, Trash2, X } from "lucide-react";
import type { ModuleItem } from "@/types/app";
import styles from "./ModulesManager.module.css";

const COLOR_PRESETS = ["#0F5C52", "#1F5673", "#8C5214", "#2C6B4F", "#B83B24", "#4A5568"];

export function ModulesManager() {
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [weekModalModuleId, setWeekModalModuleId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Form Novo Módulo
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [colorHex, setColorHex] = useState("#0F5C52");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [weeksCount, setWeeksCount] = useState(4);

  // Form Nova Semana
  const [weekTitle, setWeekTitle] = useState("");
  const [weekFocus, setWeekFocus] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 3000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/modules");
      const json = await res.json();
      if (res.ok && Array.isArray(json.modules)) {
        setModules(json.modules);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/modules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        subtitle: subtitle || null,
        description: description || null,
        colorHex,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        isActive: true,
        createDefaultWeeks: true,
        weeksCount,
      }),
    });
    if (res.ok) {
      setModalOpen(false);
      setTitle("");
      setSubtitle("");
      setDescription("");
      await load();
      showToast("Novo módulo mensal criado com semanas!");
    }
  };

  const handleActivate = async (id: string) => {
    const res = await fetch(`/api/modules/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: true }),
    });
    if (res.ok) {
      await load();
      showToast("Módulo definido como ativo!");
    }
  };

  const handleDeleteModule = async (id: string) => {
    if (!window.confirm("Excluir este módulo e todas as suas semanas/aulas?")) return;
    const res = await fetch(`/api/modules/${id}`, { method: "DELETE" });
    if (res.ok) {
      await load();
      showToast("Módulo excluído.");
    }
  };

  const handleAddWeek = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!weekModalModuleId) return;
    const now = new Date();
    const end = new Date(now.getTime() + 6 * 24 * 60 * 60 * 1000);
    const res = await fetch("/api/weeks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        moduleId: weekModalModuleId,
        title: weekTitle,
        focusNote: weekFocus || null,
        startDate: now.toISOString(),
        endDate: end.toISOString(),
      }),
    });
    if (res.ok) {
      setWeekModalModuleId(null);
      setWeekTitle("");
      setWeekFocus("");
      await load();
      showToast("Semana adicionada ao módulo!");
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
            ESTRUTURA MENSAL · 7º PERÍODO UVV
          </span>
          <h1 className={styles.title}>Módulos & Semanas ABL</h1>
          <p className={styles.subtitle}>
            Organize cada mês de casos clínicos integrados e acompanhe o progresso por semana.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={17} /> Novo Módulo Mensal
        </button>
      </div>

      {loading ? (
        <div className="empty-state">
          <h3>Carregando módulos...</h3>
        </div>
      ) : (
        <div className={styles.modulesList}>
          {modules.map((mod) => (
            <section key={mod.id} className={styles.moduleCard}>
              <div className={styles.moduleHead}>
                <div>
                  <div className={styles.moduleTitleRow}>
                    <span className={styles.colorSwatch} style={{ background: mod.colorHex }} />
                    <h2 className={styles.moduleTitle}>{mod.title}</h2>
                    {mod.isActive && (
                      <span
                        className="badge"
                        style={{ background: "var(--brand-soft)", color: "var(--brand)" }}
                      >
                        <CheckCircle2 size={13} /> Módulo Ativo
                      </span>
                    )}
                  </div>
                  {mod.description && <p className={styles.moduleDesc}>{mod.description}</p>}
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {!mod.isActive && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleActivate(mod.id)}
                    >
                      Definir como Ativo
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setWeekModalModuleId(mod.id)}
                  >
                    <CalendarPlus size={14} /> Nova Semana
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: "var(--critical)" }}
                    onClick={() => handleDeleteModule(mod.id)}
                    aria-label="Excluir módulo"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className={styles.weeksGrid}>
                {mod.weeks.map((week) => {
                  const lessons = week.lessons ?? [];
                  const done = lessons.filter((l) => l.status === "CONCLUIDO").length;
                  const totalCards = lessons.reduce((acc, l) => acc + (l._count?.flashcards ?? 0), 0);

                  return (
                    <div key={week.id} className={styles.weekCard}>
                      <div className={styles.weekHeader}>
                        <span className={styles.weekNum}>Semana {week.weekNumber}</span>
                        <span className="font-mono" style={{ fontSize: "0.72rem", color: "var(--ink-muted)" }}>
                          {done}/{lessons.length} aulas
                        </span>
                      </div>
                      <div className={styles.weekTitle}>{week.title}</div>
                      {week.focusNote && <div className={styles.weekNote}>{week.focusNote}</div>}

                      <div className={styles.weekFoot}>
                        <span>{totalCards} flashcards</span>
                        <Link
                          href={`/revisao?weekId=${week.id}`}
                          style={{ color: "var(--brand)", fontWeight: 700 }}
                        >
                          Revisar →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="overlay-center" onClick={() => setModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ padding: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "16px" }}>
              <h2 style={{ fontSize: "1.35rem" }}>Novo Módulo Mensal ABL</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateModule} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div className="field-group">
                <label className="field-label">Nome do Módulo *</label>
                <input
                  className="input"
                  placeholder="Ex: Módulo 3 · Saúde da Mulher e Pediatria"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label">Subtítulo / Período</label>
                <input
                  className="input"
                  placeholder="Ex: Casos Clínicos ABL — Mês 3"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 110px", gap: "10px" }}>
                <div className="field-group">
                  <label className="field-label">Início</label>
                  <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Fim</label>
                  <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
                </div>
                <div className="field-group">
                  <label className="field-label">Semanas</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    className="input"
                    value={weeksCount}
                    onChange={(e) => setWeeksCount(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">Cor de Identificação</label>
                <div style={{ display: "flex", gap: "8px" }}>
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setColorHex(hex)}
                      style={{
                        width: "30px",
                        height: "30px",
                        borderRadius: "50%",
                        background: hex,
                        border: colorHex === hex ? "3px solid var(--ink-primary)" : "2px solid transparent",
                      }}
                      aria-label={`Cor ${hex}`}
                    />
                  ))}
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">Descrição / Áreas integradas</label>
                <textarea
                  className="textarea"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Especialidades e focos clínicos vistos neste mês..."
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Criar Módulo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {weekModalModuleId && (
        <div className="overlay-center" onClick={() => setWeekModalModuleId(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ padding: "24px", maxWidth: "460px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "14px" }}>
              <h2 style={{ fontSize: "1.25rem" }}>Adicionar Semana</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setWeekModalModuleId(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleAddWeek} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div className="field-group">
                <label className="field-label">Título da Semana *</label>
                <input
                  className="input"
                  placeholder="Ex: Semana 3 · Choque e Distúrbios Ácido-Base"
                  value={weekTitle}
                  onChange={(e) => setWeekTitle(e.target.value)}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">Nota de Foco</label>
                <textarea
                  className="textarea"
                  placeholder="Ex: Fechamento de tutoria na quinta-feira..."
                  value={weekFocus}
                  onChange={(e) => setWeekFocus(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setWeekModalModuleId(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary">
                  Salvar Semana
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
