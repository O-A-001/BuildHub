import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "BuildHub — Кабинети харидор",
  description: "Кабинети харидор: квартира, шартнома, пардохтҳо ва рафти сохтмон",
};

// `viewport` ҷудо аз `metadata` аст (қоидаи Next 15). Бе `width=device-width`
// браузери мобилӣ саҳифаро ба 980px «фишурда» нишон медиҳад — барои портале,
// ки аксаран аз телефон кушода мешавад, ин ғайриқобили қабул аст.
export const viewport = {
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
