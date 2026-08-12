"use client";

// `/executive/projects` — лоиҳаҳо бо саломатӣ ва интихоби муқоиса (§91, §22).

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveProjectsView } from "../../../features/executive/overview";

export default function ExecutiveProjectsPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveProjectsView />
    </ExecutiveGuard>
  );
}
