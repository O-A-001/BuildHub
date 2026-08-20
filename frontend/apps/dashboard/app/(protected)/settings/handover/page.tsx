"use client";

// Сиёсати супоридани объект — `/settings/handover` (Phase 9.8, ислоҳи мавҷи ҷорӣ).
//
// *** ТАНҲО ЯК `export default` ***
// Ҳар export-и иловагӣ дар `page.tsx` сохти `next build`-ро мешиканад ва
// `tsc --noEmit` инро НАМЕБИНАД. Ҳамаи мантиқ дар `features/customers/**`.
//
// *** ЧАРО ДУ БЛОК ДАР ЯК САҲИФА ***
// Сиёсат (`PortalHandoverPolicy`) ва ШАБЛОНи рӯйхати санҷиш ҳарду танзими
// сатҳи ШИРКАТанд ва ҳарду ҳамон ду иҷозатро доранд. Саҳифаи ҷудо барои
// шаблон ҳамон гейт, ҳамон навигатсия ва ҳамон луғатро такрор мекард — ва
// корбар барои як кор («чаро рӯйхати санҷиш холист») ду ҷойро мекушод.
//
// *** ЧАРО ГЕЙТ `customers.view` АСТ, НА `manage_handover` ***
// `PortalHandoverPolicyViewSet` ошкоро `GET`-ро бо `customers.view` ва танҳо
// `PATCH`-ро бо `customers.manage_handover` мебандад. Гейти саҳифавии сахттар
// фурӯшандаро аз дидани САБАБИ «чаро объект супорида намешавад» маҳрум
// мекард — ҳол он ки сервер онро медиҳад. Тугмаи «Нигоҳ доштан» дар дохили
// саҳифа ҷудо баста мешавад ва сабаб матнӣ навишта мешавад.

import {
  CustomersGuard,
  HandoverPolicyView,
  HandoverTemplatesView,
} from "../../../features/customers";

export default function HandoverPolicySettingsPage() {
  return (
    <CustomersGuard>
      <div className="stack" style={{ gap: 24 }}>
        <HandoverPolicyView />
        <HandoverTemplatesView />
      </div>
    </CustomersGuard>
  );
}
