"use client";

// Саҳифаи «Асосӣ».
//
// Корти «Квартираҳои ман» акнун маълумоти ВОҚЕӢ дорад: `GET /portal/me/`
// майдони `properties_count`-ро медиҳад (backend онро аз алоқаҳои ғайри
// `cancelled` мешуморад), бинобар ин дархости иловагӣ лозим нест.
//
// Кортҳои дигар ҚАСДАН холианд: маълумоти шартнома, пардохт ва рафти
// сохтмон дар мавҷҳои 9.3+ меояд, ва рақами тахминӣ (нол ба ҷои «ҳанӯз
// намедонем») харидорро гумроҳ мекард — «шартномаи ман нест?». Матни «ба
// зудӣ» рост аст ва ҳеҷ чизро пинҳон намекунад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React from "react";
import Link from "next/link";
import { useCustomerAuth } from "../../auth";
import { useLocale } from "../../locale";

/** Кортҳои бе маълумот — тартиби меню. */
const PENDING_CARDS = [
  "customerPortal.dashboard.card.contracts",
  "customerPortal.dashboard.card.payments",
  "customerPortal.dashboard.card.progress",
  "customerPortal.dashboard.card.requests",
  "customerPortal.dashboard.card.acceptance",
];

export default function DashboardPage() {
  const { t } = useLocale();
  const { me } = useCustomerAuth();

  const count = me === null ? 0 : me.properties_count;

  return (
    <>
      <section>
        <h1>{t("customerPortal.dashboard.title")}</h1>
        <p className="muted">
          {me === null
            ? t("customerPortal.dashboard.greeting")
            : `${t("customerPortal.dashboard.greeting")} ${me.display_name}`}
        </p>
        <p className="muted">{t("customerPortal.dashboard.subtitle")}</p>
      </section>

      <section className="card">
        <h2>{t("customerPortal.dashboard.card.units")}</h2>
        {count === 0 ? (
          <p className="k">{t("customerPortal.dashboard.units.empty")}</p>
        ) : (
          <>
            <p className="k">{t("customerPortal.dashboard.units.count")}</p>
            <p className="v">{count}</p>
          </>
        )}
        <Link className="row-link" href="/properties">
          {t("customerPortal.dashboard.units.link")}
        </Link>
      </section>

      <div className="card-grid">
        {PENDING_CARDS.map((key) => (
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
