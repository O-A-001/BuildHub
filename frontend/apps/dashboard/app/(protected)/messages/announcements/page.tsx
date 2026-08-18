"use client";

// Саҳифаи ЭЪЛОН БА ХАРИДОРОН — `/messages/announcements` (Phase 16).
//
// *** ТАНҲО ЯК `export default` ***
// Ҳар export-и иловагӣ дар файли `page.tsx` сохти `next build`-ро мешиканад
// («page … does not match the required types»), ва `tsc --noEmit` инро
// НАМЕБИНАД — хато танҳо дар build мебарояд. Аз ин рӯ ҳар константа ва ҳар
// компонент дар `features/notifications/**` мемонанд.
//
// *** ЧАРО ГЕЙТ `message.send_bulk` АСТ, НА `notification.view` ***
// `views_bulk.MessageBulkPlanView.required_permission` маҳз ҳамин кодро талаб
// мекунад ва сатҳи он дар реестри Phase 2 `high` мебошад. Корбари бе ин код
// ҳатто пешнамоишро гирифта наметавонад, бинобар ин саҳифа набояд ба ӯ формаи
// пурраи корнакардаро нишон диҳад — гейт ҳам намоишро, ҳам дархостро мебандад.
//
// Дарвозаи ПЛАН ин ҷо низ НЕСТ: `views_bulk` `RequiresFeature`-ро эълон
// намекунад — ҳамон қарори `features/notifications/shared/guard.tsx`.

import { NOTIFICATION_PERMISSIONS, NotificationGuard } from "../../../features/notifications/shared";
import { AnnouncementView } from "../../../features/notifications/views/announcement-view";

export default function MessageAnnouncementsPage() {
  return (
    <NotificationGuard code={NOTIFICATION_PERMISSIONS.sendBulk}>
      <AnnouncementView />
    </NotificationGuard>
  );
}
