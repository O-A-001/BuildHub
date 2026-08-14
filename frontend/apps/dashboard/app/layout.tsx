import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "BuildHub — Dashboard",
  description: "BuildHub construction ERP dashboard",
};

// *** НУҚСИ ТӮЛОНӢ, КИ PHASE 15 ОШКОР КАРД ***
//
// То ин ҷо dashboard `viewport` УМУМАН НАДОШТ — танҳо `customer-portal` онро
// эълон мекард. Бе `width=device-width` браузери мобилӣ саҳифаро дар viewport-и
// хаёлии ≈980px месозад ва баъд онро ба экран ФИШУРДА нишон медиҳад: матни
// 14px ба ≈5px табдил меёбад ва корбар ҳар саҳифаро бо ду ангушт калон
// мекунад. Барои `/field`, ки танҳо аз телефон кушода мешавад, ин на нуқс,
// балки монеаи пурра мебуд.
//
// ЭЗОҲИ ТАҒЙИРИ РАФТОР: ин сатр ба ТАМОМИ dashboard дахл дорад, на танҳо ба
// `/field`. Саҳифаҳои dashboard дар телефон акнун бо андозаи ВОҚЕӢ кушода
// мешаванд — яъне онҳо ҳақиқатан мобилӣ мешаванд ва ҷадвалҳо ба ҷои фишурда
// шудан ба режими `hideOnMobile`-и худ мегузаранд, ки аллакай сохта шудааст.
// Ин беҳбудист, вале тағйири НАМОЁН аст ва бесадо намегузарад.
//
// *** ЧАРО `user-scalable=no` ВА `maximum-scale` ИН ҶО НЕСТАНД ***
// Онҳо зуми корбарро мебанданд ва маҳз ҳамин чиз WCAG 1.4.4-ро мешиканад.
// Ҳар кас, ки рақами хурдро наметавонад бихонад — коргари 50-сола дар нури
// офтоб — бе зум бе роҳ мемонад. Мушкили зуми худкори iOS дар майдонҳои
// воридот бо роҳи ДУРУСТ ҳал мешавад: `font-size: 16px` дар худи майдон
// (`FIELD_INPUT_FONT_SIZE` дар `features/field/shared/constants.ts`), на бо
// бастани зум барои ҳама.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tg">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
