"use client";

// Error boundary-и сегменти locale (қарордод §7): хатои render/данные ба
// экрани системавӣ бо тугмаи «аз нав» меояд. Ҷузъиёти техникӣ ба корбари
// беруна нишон дода намешавад (хато дар console-и сервер мемонад).

import React from "react";
import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";

import { isPublicLocale } from "../../lib/tenant";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.ReactElement {
  const params = useParams<{ locale?: string }>();
  const raw = typeof params?.locale === "string" ? params.locale : "";
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
  // Хато барои ташхис дар console мемонад (бе PII — танҳо паёми техникӣ)
  React.useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="pub-status-page">
      <div>
        <h1>{translate(locale, "public.errors.error.title")}</h1>
        <p>{translate(locale, "public.errors.error.text")}</p>
        <button type="button" className="pub-cta" onClick={reset}>
          {translate(locale, "public.errors.error.retry")}
        </button>
      </div>
    </div>
  );
}
