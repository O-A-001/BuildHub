"use client";

// «Ҳуҷҷатҳои ман» (Phase 9.3).
//
// Backend ҳуҷҷати `internal`-ро умуман намедиҳад
// (`customer_visible_documents`), бинобар ин ин ҷо ҳеҷ филтри намоёнӣ нест:
// ҳар сатре, ки омад, барои харидор кушода шудааст.
//
// Худи рӯйхат ва тугмаи боргирӣ дар `components/DocumentList` мебошанд —
// ҳамон компонент дар саҳифаи шартнома низ кор мекунад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import type { CustomerDocument } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { DocumentList } from "../../components/DocumentList";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function DocumentsPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerDocument[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.documents.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.documents.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.documents.title")}</h1>
        <p className="muted">{t("customerPortal.documents.subtitle")}</p>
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
      ) : (
        <DocumentList documents={items} emptyKey="customerPortal.documents.empty" />
      )}
    </>
  );
}
