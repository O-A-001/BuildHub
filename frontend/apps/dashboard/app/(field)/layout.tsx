import type { Metadata, Viewport } from "next";

import { FieldShell } from "../features/field/shared/shell";
import {
  FIELD_BACKGROUND_COLOR,
  FIELD_MANIFEST_URL,
  FIELD_THEME_COLOR,
} from "../features/field/shared/constants";

// Қабати БЕРУНИИ гурӯҳи роҳи `(field)`.
//
// *** ЧАРО ИН ФАЙЛ КОМПОНЕНТИ СЕРВЕРӢ АСТ ***
// Худи қабат ҳеҷ ҳолат надорад — ҳамаи мантиқ дар `<FieldShell>`-и мизоҷ аст.
// Вале маҳз компоненти СЕРВЕРӢ метавонад `metadata` ва `viewport` содир кунад,
// ва маҳз ҳамин ҷо истиноди манифест ва ранги мавзӯъ гузошта мешавад.
//
// *** ЧАРО МАНИФЕСТ ИН ҶО, НА ДАР `app/layout.tsx` ***
// Дар қабати решагӣ он ба ҲАР саҳифаи dashboard мерасид ва браузер таклифи
// «барномаро насб кунед»-ро дар `/projects` ва `/finance` низ нишон медод —
// ҳол он ки манифест `start_url`-и майдонӣ ва `display: standalone` дорад.
// Корбари dashboard барномаеро насб мекард, ки ба `/field/today` мекушояд.
// Дар қабати `(field)` истинод маҳз он ҷо мемонад, ки ба он тааллуқ дорад.

export const metadata: Metadata = {
  title: "BuildHub Field",
  description: "BuildHub Field — барномаи мобилии корбари майдон",
  manifest: FIELD_MANIFEST_URL,
  // iOS манифестро НАМЕХОНАД: режими экрани пурра ва номи барнома дар он ҷо
  // танҳо аз ин мета-тегҳо гирифта мешаванд. Бе онҳо «Ба экрани асосӣ» дар
  // iPhone танҳо ярлыки Safari месохт, на барномаи мустақил.
  appleWebApp: {
    capable: true,
    title: "BuildHub Field",
    statusBarStyle: "default",
  },
  // Иконаи iOS низ аз манифест НАМЕОЯД — он танҳо `apple-touch-icon`-ро
  // мебинад. Бе ин сатр iPhone ба ҷои икона СУРАТИ саҳифаро мегирифт: дар
  // экрани асосӣ тасвири хиралу нохоно пайдо мешуд.
  icons: {
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

// `viewport` дар қабати решагӣ низ ҳаст; ин ҷо он ошкоро такрор мешавад ва
// `themeColor`-ро илова мекунад. Такрори ошкор қасдан аст: агар рӯзе қимати
// решагӣ тағйир ёбад, барномаи майдонӣ набояд онро хомӯшона мерос гирад.
//
// `userScalable`/`maximumScale` ин ҷо низ НЕСТ — зуми корбар ҳеҷ гоҳ баста
// намешавад (сабаб дар `app/layout.tsx`).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: FIELD_THEME_COLOR,
};

export default function FieldLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: FIELD_BACKGROUND_COLOR }}>
      <FieldShell>{children}</FieldShell>
    </div>
  );
}
