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
// Аз мавҷи 9.6/9.7 сар карда, ду корти дигар низ маълумоти ВОҚЕӢ доранд:
//   * «Рафти сохтмон» — сатри ПЕШИНи `GET /portal/progress/` (backend бо
//     `-as_of_date` мураттаб мекунад, бинобар ин сатри аввал навтарин аст);
//   * «Дархостҳои кушода» — `count`-и `GET /portal/requests/` бо филтри
//     ҳолат. Шумориши маҳаллӣ ин ҷо МАМНӮЪ аст: рӯйхат саҳифабандӣ шудааст
//     ва саҳифаи аввал рақами нодуруст медод (§42).
//
// Корти `acceptance` ҳанӯз холист — он дар мавҷи 9.8 маълумот мегирад. Рақами
// тахминӣ (нол ба ҷои «ҳанӯз намедонем») харидорро гумроҳ мекард.
//
// *** ЧАРО ДАРХОСТҲОИ КУШОДА СЕ ДАРХОСТ АСТ ***
// `filterset_fields`-и backend танҳо `status`-и ЯГОНА қабул мекунад (на
// рӯйхат), ва «кушода» се ҳолат аст (`OPEN_REQUEST_STATUSES`). Се дархости
// сабуки `page_size=1` аз як дархости пурраи рӯйхат камтар маълумот мебарорад
// ва ҳисобро дар СЕРВЕР мегузорад.
//
// *** ХАТО САҲИФАРО НАМЕКУШАД ***
// Ҳар корт манбаи ХУДРО дорад: агар тавозун наомад, кортҳои дигар ҳамон тавр
// кор мекунанд ва танҳо як ҷумлаи хато пайдо мешавад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  OPEN_REQUEST_STATUSES,
  type CustomerBalance,
  type CustomerDocument,
  type CustomerProgressPublicationListItem,
} from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import {
  dateOrNone,
  enumText,
  moneyOrNone,
  progressPercent,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

/** Кортҳои бе маълумот — маҳз он бахше, ки backend ҳанӯз надорад. */
const PENDING_CARDS = ["customerPortal.dashboard.card.acceptance"];

export default function DashboardPage() {
  const { locale, t } = useLocale();
  const { me, client } = useCustomerAuth();

  const [balance, setBalance] = useState<CustomerBalance | null>(null);
  const [balanceErrorKey, setBalanceErrorKey] = useState<string | null>(null);
  const [contractsCount, setContractsCount] = useState<number | null>(null);
  const [latestDocument, setLatestDocument] = useState<CustomerDocument | null>(null);
  const [latestProgress, setLatestProgress] =
    useState<CustomerProgressPublicationListItem | null>(null);
  const [openRequests, setOpenRequests] = useState<number | null>(null);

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

    try {
      const page = await client.customerPortal.progress.list();
      setLatestProgress(page.results[0] ?? null);
    } catch {
      setLatestProgress(null);
    }

    try {
      // Се ҳолати «кушода» — ҳар яке саҳифаи як сатра; рақам аз `count`-и
      // СЕРВЕР меояд, на аз дарозии массив.
      const pages = await Promise.all(
        OPEN_REQUEST_STATUSES.map((status) =>
          client.customerPortal.requests.list({ status, page_size: 1 })
        )
      );
      setOpenRequests(pages.reduce((total, page) => total + page.count, 0));
    } catch {
      setOpenRequests(null);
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

      {/* --- РАФТИ СОХТМОН: навсозии охирини НАШРШУДА (9.6) ---------------- */}
      <section className="card">
        <h2>{t("customerPortal.dashboard.card.progress")}</h2>
        {latestProgress === null ? (
          <p className="k">{t("customerPortal.dashboard.progress.empty")}</p>
        ) : (
          <>
            <p className="k">{t("customerPortal.dashboard.progress.latest")}</p>
            <p className="v">{textOrNone(t, latestProgress.title)}</p>
            <p className="k">{dateOrNone(locale, t, latestProgress.as_of_date)}</p>
            {latestProgress.percent === null ? null : (
              <p className="k">
                {`${t("customerPortal.progress.field.percent")}: ${progressPercent(
                  locale,
                  t,
                  latestProgress.percent
                )}`}
              </p>
            )}
          </>
        )}
        <Link className="row-link" href="/progress">
          {t("customerPortal.dashboard.progress.link")}
        </Link>
      </section>

      {/* --- ДАРХОСТҲОИ КУШОДА: рақам аз `count`-и СЕРВЕР (9.7) ------------ */}
      <section className="card">
        <h2>{t("customerPortal.dashboard.card.requests")}</h2>
        {openRequests === null || openRequests === 0 ? (
          <p className="k">{t("customerPortal.dashboard.requests.empty")}</p>
        ) : (
          <>
            <p className="k">{t("customerPortal.dashboard.requests.count")}</p>
            <p className="v">{openRequests}</p>
          </>
        )}
        <Link className="row-link" href="/requests">
          {t("customerPortal.dashboard.requests.link")}
        </Link>
        <Link className="row-link" href="/requests/new">
          {t("customerPortal.dashboard.requests.new")}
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
