"use client";

import React, { useState } from "react";
import { X, Link2, Plus } from "lucide-react";
import {
  CATEGORY_META,
  LESSON_CATEGORIES,
  MANUAL_URGENCIES,
  MEDICAL_SPECIALTIES,
  type LessonCategory,
  type ManualUrgency,
} from "@/lib/domain/constants";
import type { LessonItem } from "@/types/app";

interface CreateLessonModalProps {
  weekId: string;
  weekTitle: string;
  onClose: () => void;
  onCreated: (lesson: LessonItem) => void;
}

export function CreateLessonModal({
  weekId,
  weekTitle,
  onClose,
  onCreated,
}: CreateLessonModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<LessonCategory>("TUTORIA");
  const [specialty, setSpecialty] = useState("Cardiologia");
  const [clinicalCase, setClinicalCase] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [manualUrgency, setManualUrgency] = useState<ManualUrgency>("AUTO");
  const [canvaUrl, setCanvaUrl] = useState("");
  const [summaryNotes, setSummaryNotes] = useState("");
  const [topicsInput, setTopicsInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Informe o título ou tema da aula.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const keyTopics = topicsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weekId,
          title: title.trim(),
          category,
          specialty,
          clinicalCase: clinicalCase.trim() || null,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          scheduledDate: dueDate ? new Date(dueDate).toISOString() : null,
          manualUrgency,
          canvaUrl: canvaUrl.trim() || null,
          summaryNotes: summaryNotes.trim() || null,
          keyTopics,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Não foi possível salvar a aula.");
      }

      onCreated(json.lesson);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar aula.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="overlay-center" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ padding: "24px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            marginBottom: "18px",
          }}
        >
          <div>
            <span
              className="font-mono"
              style={{ fontSize: "0.73rem", color: "var(--brand)", fontWeight: 600 }}
            >
              {weekTitle}
            </span>
            <h2 style={{ fontSize: "1.4rem", marginTop: "2px" }}>Nova Aula ou Tutoria</h2>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div className="field-group">
            <label className="field-label" htmlFor="lesson-title">
              Título / Tema da Aula *
            </label>
            <input
              id="lesson-title"
              className="input"
              placeholder="Ex: Tutoria 02 · Insuficiência Cardíaca Descompensada"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div className="field-group">
              <label className="field-label" htmlFor="lesson-category">
                Tipo de Atividade ABL
              </label>
              <select
                id="lesson-category"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as LessonCategory)}
              >
                {LESSON_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="lesson-specialty">
                Especialidade / Área
              </label>
              <select
                id="lesson-specialty"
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
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div className="field-group">
              <label className="field-label" htmlFor="lesson-due">
                Data do Fechamento / Prazo
              </label>
              <input
                id="lesson-due"
                type="datetime-local"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="lesson-urgency">
                Prioridade / Urgência
              </label>
              <select
                id="lesson-urgency"
                className="select"
                value={manualUrgency}
                onChange={(e) => setManualUrgency(e.target.value as ManualUrgency)}
              >
                {MANUAL_URGENCIES.map((u) => (
                  <option key={u} value={u}>
                    {u === "AUTO" ? "Automática (recomendado)" : u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="lesson-case">
              Caso Clínico / Contexto (opcional)
            </label>
            <input
              id="lesson-case"
              className="input"
              placeholder="Ex: Paciente 58a, dispneia aos esforços + ortopneia + B3"
              value={clinicalCase}
              onChange={(e) => setClinicalCase(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label
              className="field-label"
              htmlFor="lesson-canva"
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <Link2 size={14} /> Link do Projeto no Canva (opcional)
            </label>
            <input
              id="lesson-canva"
              className="input"
              placeholder="https://www.canva.com/design/..."
              value={canvaUrl}
              onChange={(e) => setCanvaUrl(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="lesson-topics">
              Tópicos-chave (separados por vírgula)
            </label>
            <input
              id="lesson-topics"
              className="input"
              placeholder="Ex: Critérios de Framingham, Perfil de Stevenson, Diurético IV"
              value={topicsInput}
              onChange={(e) => setTopicsInput(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="lesson-notes">
              Anotações iniciais / Objetivos do fechamento
            </label>
            <textarea
              id="lesson-notes"
              className="textarea"
              placeholder="Anote os principais pontos a dominar (também usados para gerar flashcards depois)..."
              value={summaryNotes}
              onChange={(e) => setSummaryNotes(e.target.value)}
            />
          </div>

          {error && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                background: "var(--critical-soft)",
                color: "var(--critical)",
                fontSize: "0.85rem",
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Plus size={16} />
              {submitting ? "Salvando..." : "Adicionar Aula"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
