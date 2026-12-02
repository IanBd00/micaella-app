import React, { Suspense } from "react";
import { CanvaSyncHub } from "@/components/canva/CanvaSyncHub";

export default function CanvaPage() {
  return (
    <Suspense fallback={<div className="empty-state"><h3>Carregando integração Canva...</h3></div>}>
      <CanvaSyncHub />
    </Suspense>
  );
}
