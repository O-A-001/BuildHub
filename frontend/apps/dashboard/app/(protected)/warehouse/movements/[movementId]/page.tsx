"use client";

// Тафсилоти ҳаракат — тамоми мантиқ дар `MovementDetailView` аст, то ҳамон
// компонент дар саҳифаи интиқолҳо низ истифода шавад.

import { useParams } from "next/navigation";
import { MovementDetailView } from "../../../../features/warehouse/components/MovementDetailView";
import { WarehouseGuard } from "../../../../features/warehouse/shared";

export default function WarehouseMovementDetailPage() {
  const params = useParams();
  const raw = params.movementId;
  const movementId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <MovementDetailView movementId={movementId} />
    </WarehouseGuard>
  );
}
