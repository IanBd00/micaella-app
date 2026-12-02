import { describe, expect, it } from "vitest";
import { buildWeeklyReviewDeck, calculateSM2 } from "../sm2";

describe("SM-2 Spaced Repetition & Weekly Deck Shuffler", () => {
  const fixedNow = new Date("2026-03-10T10:00:00Z");

  it("progresses interval 1d -> 6d -> scaled on Good (4) ratings", () => {
    const r1 = calculateSM2({ easeFactor: 2.5, intervalDays: 0, repetitions: 0 }, 4, fixedNow);
    expect(r1.intervalDays).toBe(1);
    expect(r1.repetitions).toBe(1);
    expect(r1.shouldRequeueInSession).toBe(false);

    const r2 = calculateSM2(r1, 4, fixedNow);
    expect(r2.intervalDays).toBe(6);
    expect(r2.repetitions).toBe(2);

    const r3 = calculateSM2(r2, 4, fixedNow);
    expect(r3.intervalDays).toBeGreaterThanOrEqual(14);
    expect(r3.repetitions).toBe(3);
  });

  it("resets repetitions and flags requeue on Again (0) rating while keeping EF >= 1.3", () => {
    const result = calculateSM2({ easeFactor: 1.4, intervalDays: 12, repetitions: 3 }, 0, fixedNow);
    expect(result.repetitions).toBe(0);
    expect(result.intervalDays).toBe(0);
    expect(result.easeFactor).toBeGreaterThanOrEqual(1.3);
    expect(result.shouldRequeueInSession).toBe(true);
  });

  it("interleaves cards across weekly subjects instead of clustering one lesson", () => {
    const cards = [
      { id: "t1", lessonId: "tutoria", nextReviewAt: fixedNow, repetitions: 0, easeFactor: 2.5 },
      { id: "t2", lessonId: "tutoria", nextReviewAt: fixedNow, repetitions: 0, easeFactor: 2.5 },
      { id: "f1", lessonId: "farmaco", nextReviewAt: fixedNow, repetitions: 0, easeFactor: 2.5 },
      { id: "f2", lessonId: "farmaco", nextReviewAt: fixedNow, repetitions: 0, easeFactor: 2.5 },
      { id: "h1", lessonId: "hac", nextReviewAt: fixedNow, repetitions: 0, easeFactor: 2.5 },
      { id: "c1", lessonId: "cirurgica", nextReviewAt: fixedNow, repetitions: 0, easeFactor: 2.5 },
    ];

    // Deterministic RNG
    let seed = 42;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const deck = buildWeeklyReviewDeck(cards, { now: fixedNow, rng });
    expect(deck).toHaveLength(6);

    // First 4 cards should cover all 4 distinct weekly subjects!
    const firstFourSubjects = new Set(deck.slice(0, 4).map((c) => c.lessonId));
    expect(firstFourSubjects.size).toBe(4);
  });
});
