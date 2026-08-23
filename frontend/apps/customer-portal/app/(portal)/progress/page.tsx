"use client";

// «Рафти сохтмон» — лентаи навсозиҳои НАШРШУДА (Phase 9.6).
//
// *** ЧАРО ИН ЛЕНТА АСТ, НА ҶАДВАЛ ***
// Харидор ду савол дорад: «кор чӣ қадар пеш рафт» ва «дар моҳи гузашта чӣ
// шуд». Ҷадвали фоизҳо ба саволи дуюм ҷавоб намедиҳад ва ба ҳисоботи ДОХИЛӢ
// монанд аст. Лента (нав → кӯҳна) ҳамон тартибест, ки backend низ медиҳад
// (`-as_of_date`).
//
// *** ҲЕҶ МАЪЛУМОТИ ДОХИЛӢ ***
// `variance`, `at_risk`, `forecast_completion`-и дақиқ, WBS, пудратчӣ ва
// хароҷот на дар ҷавоб ҳастанд, на дар тип ва на дар ин экран. Тести
// `app/components/__tests__/progress.test.tsx` маҳз ҳаминро ОШКОРО месанҷад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import type { CustomerProgressPublicationListItem } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { ProgressUpdateCard } from "../../components/ProgressUpdateCard";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function ProgressPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerProgressPublicationListItem[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.progress.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.progress.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.progress.title")}</h1>
        <p className="muted">{t("customerPortal.progress.subtitle")}</p>
      </section>

      {errorKey !== null ? (
        <section className="card">
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
          >
            {t("customerPortal.common.action.retry")}
          </button>
        </section>
      ) : items === null ? (
        <p className="muted loading" role="status">
          {t("customerPortal.common.state.loading")}
        </p>
      ) : items.length === 0 ? (
        <section className="card">
          <p className="k">{t("customerPortal.progress.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <ProgressUpdateCard key={item.id} locale={locale} t={t} item={item} />
          ))}
        </ul>
      )}

      <section className="card card--hint">
        <p className="k">{t("customerPortal.progress.hint")}</p>
      </section>
    </>
  );
}
