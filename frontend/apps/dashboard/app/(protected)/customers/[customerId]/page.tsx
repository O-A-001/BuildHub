"use client";

// Мизи кории як муштарӣ (Phase 9, §76) — `/customers/{customerId}`.

import { CustomerDetailView, CustomersGuard } from "../../../features/customers";

export default function CustomerDetailPage() {
  return (
    <CustomersGuard>
      <CustomerDetailView />
    </CustomersGuard>
  );
}
