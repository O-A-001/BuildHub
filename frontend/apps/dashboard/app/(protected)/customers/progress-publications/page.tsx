"use client";

// Идораи нашри пешрафт (Phase 9.6, §69) — `/customers/progress-publications`.
//
// Роҳ ПЕШ аз `[customerId]` меистад: сегменти статикӣ дар Next.js бар
// сегменти динамикӣ бартарӣ дорад, бинобар ин `progress-publications` ҳеҷ
// гоҳ ҳамчун UUID-и муштарӣ хонда намешавад.

import { CustomersGuard, ProgressPublicationsView } from "../../../features/customers";

export default function CustomerProgressPublicationsPage() {
  return (
    <CustomersGuard>
      <ProgressPublicationsView />
    </CustomersGuard>
  );
}
