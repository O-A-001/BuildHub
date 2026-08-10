"use client";

// Саҳифаи «Асосӣ» — ҳоло PLACEHOLDER.
//
// Кортҳо ҚАСДАН холианд: `GET /portal/me/` дар мавҷи ҷорӣ танҳо профилро
// медиҳад, ва рақами тахминӣ (нол ба ҷои «ҳанӯз намедонем») харидорро гумроҳ
// мекард — «шартномаи ман нест?». Матни «ба зудӣ» рост аст ва ҳеҷ чизро
// пинҳон намекунад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8): Next.js дар
// `page.tsx` танҳо `default` ва `metadata`-ро иҷозат медиҳад.

import React from "react";
import { useCustomerAuth } from "../../auth";
import { useLocale } from "../../locale";

export default function DashboardPage() {
  const { t } = useLocale();
  const { me } = useCustomerAuth();

  const cards = [
    "customerPortal.dashboard.card.units",
    "customerPortal.dashboard.card.contracts",
    "customerPortal.dashboard.card.payments",
    "customerPortal.dashboard.card.progress",
    "customerPortal.dashboard.card.requests",
    "customerPortal.dashboard.card.acceptance",
  ];

  return (
    <>
      <section>
        <h1>{t("customerPortal.dashboard.title")}</h1>
        <p className="muted">
          {me === null
            ? t("customerPortal.dashboard.greeting")
            : `${t("customerPortal.dashboard.greeting")} ${me.customer.full_name}`}
        </p>
        <p className="muted">{t("customerPortal.dashboard.subtitle")}</p>
      </section>

      <div className="card-grid">
        {cards.map((key) => (
          <section className="card" key={key}>
            <h2>{t(key)}</h2>
            <p className="k">{t("customerPortal.dashboard.placeholder")}</p>
          </section>
        ))}
      </div>

      <section className="card">
        <h2>{t("customerPortal.common.help.title")}</h2>
        <p className="k">{t("customerPortal.common.help.text")}</p>
      </section>
    </>
  );
}
