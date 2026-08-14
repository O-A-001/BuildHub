"use client";

// Саҳифаи РӮЙХАТи огоҳиномаҳо — `/notifications` (Phase 14).
//
// *** ТАНҲО ЯК `export default` ***
// Ҳар export-и иловагӣ дар файли `page.tsx` сохти `next build`-ро мешиканад
// («page … does not match the required types»), ва `tsc --noEmit` инро
// НАМЕБИНАД — хато танҳо дар build мебарояд. Аз ин рӯ ҳар константа ва ҳар
// компонент дар `features/notifications/**` мемонанд.
//
// Гейт `notification.view` аст — ҳамон коде, ки
// `NotificationViewSet.required_permissions` талаб мекунад. Дарвозаи ПЛАН
// НЕСТ: огоҳинома ҳастаи маҳсул аст (ниг. `shared/guard.tsx`).

import { NOTIFICATION_PERMISSIONS, NotificationGuard } from "../../features/notifications/shared";
import { NotificationListView } from "../../features/notifications/views/list-view";

export default function NotificationsPage() {
  return (
    <NotificationGuard code={NOTIFICATION_PERMISSIONS.view}>
      <NotificationListView />
    </NotificationGuard>
  );
}
