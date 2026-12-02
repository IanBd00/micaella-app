import React, { Suspense } from "react";
import { WeeklyReviewArena } from "@/components/review/WeeklyReviewArena";

export default function RevisaoPage() {
  return (
    <Suspense fallback={<div className="empty-state"><h3>Carregando arena de revisão...</h3></div>}>
      <WeeklyReviewArena />
    </Suspense>
  );
}
