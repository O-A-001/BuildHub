"use client";

// Саҳифаи «Асосӣ».
//
// Аз мавҷи 9.3–9.5 сар карда, кортҳо маълумоти ВОҚЕӢ доранд:
//   * «Квартираҳои ман» — `properties_count` аз `GET /portal/me/`;
//   * «Пардохти навбатӣ»/«Пардохтшуда»/«Боқимонда»/«Мӯҳлат гузашт» — пурра аз
//     `GET /portal/balance/` (§42: ин ҷо ҳеҷ ҷамъ ҳисоб намешавад);
//   * «Шартнома» — `count`-и `GET /portal/contracts/`;
//   * «Ҳуҷҷати нав» — сатри ПЕШИНи `GET /portal/documents/` (backend бо
//     `-created_at` мураттаб мекунад, бинобар ин сатри аввал навтарин аст).
//
// Кортҳои `progress`/`requests`/`acceptance` ҲАНӮЗ холианд — маълумоти онҳо
// дар мавҷҳои 9.6+ меояд. Рақами тахминӣ (нол ба ҷои «ҳанӯз намедонем»)
// харидорро гумроҳ мекард.
//
// *** ХАТО САҲИФАРО НАМЕКУШАД ***
// Ҳар корт манбаи ХУДРО дорад: агар тавозун наомад, кортҳои дигар ҳамон тавр
// кор мекунанд ва танҳо як ҷумлаи хато пайдо мешавад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerBalance, CustomerDocument } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import {
  dateOrNone,
  enumText,
  moneyOrNone,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

/** Кортҳои бе маълумот — маҳз он бахшҳое, ки backend ҳанӯз надорад. */
const PENDING_CARDS = [
  "customerPortal.dashboard.card.progress",
  "customerPortal.dashboard.card.requests",
  "customerPortal.dashboard.card.acceptance",
];

export default function DashboardPage() {
  const { locale, t } = useLocale();
  const { me, client } = useCustomerAuth();

  const [balance, setBalance] = useState<CustomerBalance | null>(null);
  const [balanceErrorKey, setBalanceErrorKey] = useState<string | null>(null);
  const [contractsCount, setContractsCount] = useState<number | null>(null);
  const [latestDocument, setLatestDocument] = useState<CustomerDocument | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setBalanceErrorKey(null);
    try {
      setBalance(await client.customerPortal.balance.get());
    } catch (error) {
      setBalance(null);
      setBalanceErrorKey(portalErrorKey(locale, error, "customerPortal.dashboard.finance.error"));
    }

    try {
      const page = await client.customerPortal.contracts.list();
      setContractsCount(page.count);
    } catch {
      // Корти шартнома бе рақам мемонад — ин хатои НОФАЪОЛ аст ва саҳифаро
      // намекушад.
      setContractsCount(null);
    }

    try {
      const page = await client.customerPortal.documents.list();
      setLatestDocument(page.results[0] ?? null);
    } catch {
      setLatestDocument(null);
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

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

      {/* --- ПАРДОХТИ НАВБАТӢ ва тавозун (ҳамааш аз сервер) ---------------- */}
      <section className="card">
        <h2>{t("customerPortal.dashboard.finance.nextDue")}</h2>
        {balanceErrorKey !== null ? (
          <p className="error" role="alert">
            {t(balanceErrorKey)}
          </p>
        ) : balance === null ? (
          <p className="muted" role="status">
            {t("customerPortal.common.state.loading")}
          </p>
        ) : (
          <>
            {balance.next_due_date === null ? (
              <p className="k">{t("customerPortal.dashboard.finance.nextDueNone")}</p>
            ) : (
              <p className="v">
                {`${dateOrNone(locale, t, balance.next_due_date)} — ${moneyOrNone(
                  locale,
                  t,
                  balance.next_due_amount,
                  balance.currency
                )}`}
              </p>
            )}

            <div className="stat-grid">
              <div className="stat">
                <div className="k">{t("customerPortal.dashboard.finance.paid")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.paid, balance.currency)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.dashboard.finance.outstanding")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.outstanding, balance.currency)}
                </div>
              </div>
              <div className="stat stat--alert">
                <div className="k">{t("customerPortal.dashboard.finance.overdue")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.overdue, balance.currency)}</div>
              </div>
            </div>
          </>
        )}
        <Link className="row-link" href="/installments">
          {t("customerPortal.dashboard.finance.link")}
        </Link>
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

      <section className="card">
        <h2>{t("customerPortal.dashboard.card.contracts")}</h2>
        {contractsCount === null || contractsCount === 0 ? (
          <p className="k">{t("customerPortal.dashboard.contracts.empty")}</p>
        ) : (
          <>
            <p className="k">{t("customerPortal.dashboard.contracts.count")}</p>
            <p className="v">{contractsCount}</p>
          </>
        )}
        <Link className="row-link" href="/contracts">
          {t("customerPortal.dashboard.contracts.link")}
        </Link>
      </section>

      <section className="card">
        <h2>{t("customerPortal.dashboard.documents.latest")}</h2>
        {latestDocument === null ? (
          <p className="k">{t("customerPortal.dashboard.documents.empty")}</p>
        ) : (
          <>
            <p className="v">{textOrNone(t, latestDocument.title)}</p>
            <p className="k">
              {enumText(
                locale,
                t,
                "customerPortal.documents.type.",
                latestDocument.document_type
              )}
            </p>
          </>
        )}
        <Link className="row-link" href="/documents">
          {t("customerPortal.dashboard.documents.link")}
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
