import { describe, expect, it } from "vitest";
import { evaluateLessonUrgency, sortLessonsByUrgency } from "../urgency";

describe("ABL Urgency Engine", () => {
  const fixedNow = new Date("2026-03-10T10:00:00Z");

  it("ranks Tutoria with upcoming deadline higher than Aula Avulsa with same deadline", () => {
    const dueIn20h = new Date(fixedNow.getTime() + 20 * 60 * 60 * 1000);

    const tutoria = evaluateLessonUrgency({
      category: "TUTORIA",
      status: "PENDENTE",
      dueDate: dueIn20h,
      now: fixedNow,
    });

    const avulsa = evaluateLessonUrgency({
      category: "AULA_AVULSA",
      status: "PENDENTE",
      dueDate: dueIn20h,
      now: fixedNow,
    });

    expect(tutoria.score).toBeGreaterThan(avulsa.score);
    expect(tutoria.level).toBe("CRITICA");
    expect(tutoria.reason).toContain("Fechamento da Tutoria");
  });

  it("marks overdue pending classes as overdue and critical", () => {
    const pastDue = new Date(fixedNow.getTime() - 6 * 60 * 60 * 1000);
    const result = evaluateLessonUrgency({
      category: "FARMACOLOGIA",
      status: "PENDENTE",
      dueDate: pastDue,
      now: fixedNow,
    });

    expect(result.isOverdue).toBe(true);
    expect(result.level).toBe("CRITICA");
  });

  it("drops completed lessons to BAIXA priority regardless of deadline", () => {
    const dueIn5h = new Date(fixedNow.getTime() + 5 * 60 * 60 * 1000);
    const result = evaluateLessonUrgency({
      category: "TUTORIA",
      status: "CONCLUIDO",
      dueDate: dueIn5h,
      now: fixedNow,
    });

    expect(result.level).toBe("BAIXA");
    expect(result.score).toBe(5);
    expect(result.isOverdue).toBe(false);
  });

  it("respects manual urgency override", () => {
    const result = evaluateLessonUrgency({
      category: "AULA_AVULSA",
      status: "PENDENTE",
      manualUrgency: "CRITICA",
      now: fixedNow,
    });

    expect(result.level).toBe("CRITICA");
    expect(result.isManualOverride).toBe(true);
  });

  it("sorts lessons descending by urgency score", () => {
    const items = [
      {
        id: "avulsa",
        dueDate: null,
        urgency: evaluateLessonUrgency({ category: "AULA_AVULSA", status: "PENDENTE", now: fixedNow }),
      },
      {
        id: "tutoria",
        dueDate: new Date(fixedNow.getTime() + 12 * 3600 * 1000),
        urgency: evaluateLessonUrgency({
          category: "TUTORIA",
          status: "PENDENTE",
          dueDate: new Date(fixedNow.getTime() + 12 * 3600 * 1000),
          now: fixedNow,
        }),
      },
      {
        id: "farmaco",
        dueDate: new Date(fixedNow.getTime() + 48 * 3600 * 1000),
        urgency: evaluateLessonUrgency({
          category: "FARMACOLOGIA",
          status: "PENDENTE",
          dueDate: new Date(fixedNow.getTime() + 48 * 3600 * 1000),
          now: fixedNow,
        }),
      },
    ];

    const sorted = sortLessonsByUrgency(items);
    expect(sorted.map((x) => x.id)).toEqual(["tutoria", "farmaco", "avulsa"]);
  });
});
