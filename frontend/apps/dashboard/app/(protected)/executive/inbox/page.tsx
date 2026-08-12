"use client";

// `/executive/inbox` — Management Inbox (§66, §67, §68).

import { ExecutiveGuard } from "../../../features/executive/shared";
import { ExecutiveInboxView } from "../../../features/executive/inbox";

export default function ExecutiveInboxPage() {
  return (
    <ExecutiveGuard>
      <ExecutiveInboxView />
    </ExecutiveGuard>
  );
}
