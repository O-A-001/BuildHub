"use client";

// Реестри муштариёни портал (Phase 9.1) — `/customers`.

import { CustomerListView, CustomersGuard } from "../../features/customers";

export default function CustomersPage() {
  return (
    <CustomersGuard>
      <CustomerListView />
    </CustomersGuard>
  );
}
