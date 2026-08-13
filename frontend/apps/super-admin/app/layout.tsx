import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "BuildHub — Консоли платформа",
  description: "Консоли платформа: ширкатҳо, обунаҳо, даромад ва сессияҳои дастгирӣ",
  // Консол ҳеҷ гоҳ набояд дар натиҷаи ҷустуҷӯ пайдо шавад. Дарвозаи ҳақиқӣ
  // `IsPlatformStaff` аст, вале индексатсияи саҳифаи вуруд ба ҳар ҳол
  // мавҷудияти онро ошкор мекард.
  robots: { index: false, follow: false },
};

// `viewport` ҷудо аз `metadata` аст (қоидаи Next 15).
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
