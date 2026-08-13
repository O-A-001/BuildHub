"use client";

// Решаи консол (`/platform/`) — танҳо роҳнамо.
//
// ЧАРО дар КЛИЕНТ, на `redirect()`-и серверӣ: консол CSR-навор аст ва сервер
// намедонад, ки корбар сессия дорад ё не (cookie-и refresh HttpOnly аст ва
// худи саҳифа SSR-и API намекунад). Аз ин рӯ қарор баъди барқарорсозии
// сессия гирифта мешавад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8): Next.js дар
// `page.tsx` танҳо `default` ва `metadata`-ро иҷозат медиҳад.

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { usePlatformAuth } from "./auth";
import { useLocale } from "./locale";

export default function IndexPage() {
  const { loading, me } = usePlatformAuth();
  const { t } = useLocale();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(me === null ? "/login" : "/dashboard");
  }, [loading, me, router]);

  return (
    <div className="center">
      <p className="muted">{t("platform.auth.session.restoring")}</p>
    </div>
  );
}
