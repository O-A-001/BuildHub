"use client";

// Тафсилоти як тарафи интиқол. Интиқол дар backend ҷуфти ҳаракатҳост
// (`transfer_out` + `transfer_in`) — ҳамон `MovementDetailView`, вале бо
// breadcrumb-и бахши интиқолҳо.

import { useParams } from "next/navigation";
import { MovementDetailView } from "../../../../features/warehouse/components/MovementDetailView";
import { WarehouseGuard } from "../../../../features/warehouse/shared";
import { warehouseRoutes } from "../../../../features/warehouse/constants";

export default function WarehouseTransferDetailPage() {
  const params = useParams();
  const raw = params.transferId;
  const transferId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  return (
    <WarehouseGuard>
      <MovementDetailView
        movementId={transferId}
        parentRoute={warehouseRoutes.transfers}
        parentLabelKey="warehouse.stock.transferTitle"
      />
    </WarehouseGuard>
  );
}
