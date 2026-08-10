"use client";

// `/finance/settings` — гейт + компоненти воқеӣ.
// Мантиқ дар `features/finance/planning/settings-view.tsx` аст.

import { FinanceGuard } from "../../../features/finance";
import { FinanceSettingsView } from "../../../features/finance/planning";

export default function FinanceSettingsPage() {
  return (
    <FinanceGuard>
      <FinanceSettingsView />
    </FinanceGuard>
  );
}
