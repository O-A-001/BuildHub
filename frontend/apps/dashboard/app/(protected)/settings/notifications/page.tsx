"use client";

// Саҳифаи ТАНЗИМОТи огоҳинома — `/settings/notifications` (Phase 14).
//
// *** ТАНҲО ЯК `export default` ***
// Ҳар export-и иловагӣ дар файли `page.tsx` сохти `next build`-ро мешиканад ва
// `tsc --noEmit` инро НАМЕБИНАД. Ҳар мантиқ дар `features/notifications/**`.
//
// *** ЧАРО ГЕЙТ `notification.view` АСТ, НА `manage_preferences` ***
// `NotificationPreferenceView` ошкоро `GET`-ро бо `notification.view` ва
// танҳо `PATCH`-ро бо `notification.manage_preferences` мебандад. Гейти
// саҳифавии сахттар корбари «танҳо хониш»-ро аз дидани танзимоти ХУДАШ маҳрум
// мекард — ҳол он ки сервер онро медиҳад. Тугмаи «Нигоҳ доштан» дар дохили
// саҳифа ҷудо баста мешавад ва сабаб матнӣ навишта мешавад.

import { NOTIFICATION_PERMISSIONS, NotificationGuard } from "../../../features/notifications/shared";
import { NotificationSettingsView } from "../../../features/notifications/views/settings-view";

export default function NotificationSettingsPage() {
  return (
    <NotificationGuard code={NOTIFICATION_PERMISSIONS.view}>
      <NotificationSettingsView />
    </NotificationGuard>
  );
}
