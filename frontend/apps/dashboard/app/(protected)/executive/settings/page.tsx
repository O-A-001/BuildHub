"use client";

// `/executive/settings` — танзимоти шахсӣ ва намудҳои нигоҳдошташуда.

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveSettingsView } from "../../../features/executive/overview";

export default function ExecutiveSettingsPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveSettingsView />
    </ExecutiveGuard>
  );
}
