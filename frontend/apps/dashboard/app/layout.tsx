import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "BuildHub — Dashboard",
  description: "BuildHub construction ERP dashboard",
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
