"use client";

// Тафсилоти як квартира (Phase 9.2, §19).
//
// *** ЧИ ДАР ЭКРАН НЕСТ ***
// UUID (на алоқа, на квартира, на лоиҳа), `internal_code`, ёддошти дохилӣ,
// ҳолати анбори фурӯш (`unit.status`) ва нарх. Backend аллакай нархро
// намедиҳад, вале UUID-ҳо дар ҷавоб ҳастанд — онҳо барои НАВИГАТСИЯ лозиманд,
// на барои намоиш. Тести `app/components/__tests__/propertyDetail.test.tsx`
// маҳз ҳаминро месанҷад: ҳеҷ UUID дар DOM набошад.
//
// *** БАХШҲОИ ХОЛӢ ***
// `contract`/`balance`/`construction_progress`/`handover` дар мавҷи ҷорӣ
// ҳамеша `null`-анд. Онҳо ҳамчун бахши ошкоро бо матни «ҳанӯз дастрас нест»
// нишон дода мешаванд, на пинҳон — харидор бояд бидонад, ки ин маълумот
// меояд, вале ҳоло нест.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { formatDate } from "@buildhub/i18n";
import type {
  CustomerBalance,
  CustomerProgressPublicationListItem,
  CustomerPropertyDetail,
} from "@buildhub/types";
import { useCustomerAuth } from "../../../auth";
import { StatusBadge } from "../../../components/StatusBadge";
import {
  areaOrNone,
  dateOrNone,
  finishingText,
  moneyOrNone,
  noData,
  numberOrNone,
  percentOrNone,
  progressPercent,
  roleText,
  textOrNone,
} from "../../../components/portalValue";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

/**
 * Бахшҳое, ки backend ҳоло `null` медиҳад — тартиби намоиш.
 *
 * «Молия» аз ин рӯйхат БАРОМАД: аз мавҷи 9.4/9.5 он маълумоти ВОҚЕиро аз
 * `GET /portal/balance/` мегирад. «Рафти сохтмон» низ БАРОМАД: аз мавҷи 9.6
 * он навсозии ВОҚЕиро аз `GET /portal/progress/` мегирад.
 */
const PENDING_SECTIONS = [
  "customerPortal.properties.section.contract",
  "customerPortal.properties.section.handover",
];

export default function PropertyDetailPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.propertyId;
  const propertyId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [item, setItem] = useState<CustomerPropertyDetail | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [balance, setBalance] = useState<CustomerBalance | null>(null);
  const [balanceErrorKey, setBalanceErrorKey] = useState<string | null>(null);
  const [progress, setProgress] = useState<CustomerProgressPublicationListItem | null>(null);
  const [progressErrorKey, setProgressErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (propertyId === "") return;
    setErrorKey(null);
    setBalanceErrorKey(null);
    setProgressErrorKey(null);
    let detail: CustomerPropertyDetail;
    try {
      detail = await client.customerPortal.properties.get(propertyId);
      setItem(detail);
    } catch (error) {
      setItem(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.properties.detail.error"));
      return;
    }

    // Тавозун дархости ҶУДОГОНА аст ва хатои он саҳифаи квартираро намекушад.
    // ДИҚҚАТ: `GET /portal/balance/` тавозуни ПУРРАи муштарӣ мебошад, на
    // танҳо ҳамин объект — backend буриши обектӣ намедиҳад, бинобар ин экран
    // онро ҳамчун ҷамъбасти умумӣ имзо мекунад ва ба саҳифаи қистҳо мебарад.
    try {
      setBalance(await client.customerPortal.balance.get());
    } catch (error) {
      setBalance(null);
      setBalanceErrorKey(
        portalErrorKey(locale, error, "customerPortal.installments.summary.error")
      );
    }

    // Рафти сохтмон: нашр ба ЛОИҲА/БИНО баста аст, на ба квартира — бинобар
    // ин филтри `project` меравад ва сатри бинои БЕГОНА ин ҷо партофта
    // мешавад (филтри НАМОИШ, на амниятӣ: эгадорӣ дар backend санҷида шуд).
    const projectId = detail.project.id;
    if (projectId === null) {
      setProgress(null);
      return;
    }
    try {
      const page = await client.customerPortal.progress.list({ project: projectId });
      const buildingId = detail.building.id;
      setProgress(
        page.results.find(
          (row) => row.building.id === null || row.building.id === buildingId
        ) ?? null
      );
    } catch (error) {
      setProgress(null);
      setProgressErrorKey(
        portalErrorKey(locale, error, "customerPortal.progress.property.error")
      );
    }
  }, [client, locale, propertyId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link" href="/properties">
          {t("customerPortal.common.action.back")}
        </Link>
      </section>
    );
  }

  if (item === null) {
    return (
      <p className="muted" role="status">
        {t("customerPortal.common.state.loading")}
      </p>
    );
  }

  // Ошёна: рақам ва номи он метавонанд ҳарду холӣ бошанд.
  const floorText =
    item.floor.number === null
      ? textOrNone(t, item.floor.name)
      : `${item.floor.number}${item.floor.name === "" ? "" : ` — ${item.floor.name}`}`;

  return (
    <>
      <section>
        <h1>
          {t("customerPortal.properties.field.unit")} {item.unit.number}
        </h1>
        <p className="muted">{t("customerPortal.properties.detail.title")}</p>
        <p>
          <StatusBadge locale={locale} t={t} status={item.status} />
        </p>
      </section>

      <section className="card">
        <h2>{t("customerPortal.properties.detail.title")}</h2>
        <dl className="pairs">
          <dt>{t("customerPortal.properties.field.project")}</dt>
          <dd>{textOrNone(t, item.project.name)}</dd>

          <dt>{t("customerPortal.properties.field.building")}</dt>
          <dd>{textOrNone(t, item.building.name)}</dd>

          <dt>{t("customerPortal.properties.field.address")}</dt>
          <dd>{textOrNone(t, item.building.address)}</dd>

          <dt>{t("customerPortal.properties.field.floor")}</dt>
          <dd>{floorText}</dd>

          <dt>{t("customerPortal.properties.field.rooms")}</dt>
          <dd>{numberOrNone(t, item.unit.rooms)}</dd>

          <dt>{t("customerPortal.properties.field.totalArea")}</dt>
          <dd>{areaOrNone(locale, t, item.unit.total_area)}</dd>

          <dt>{t("customerPortal.properties.field.livingArea")}</dt>
          <dd>{areaOrNone(locale, t, item.unit.living_area)}</dd>

          <dt>{t("customerPortal.properties.field.finishing")}</dt>
          <dd>{finishingText(locale, t, item.unit.finishing_type)}</dd>

          <dt>{t("customerPortal.properties.field.role")}</dt>
          <dd>{roleText(locale, t, item.role)}</dd>

          <dt>{t("customerPortal.properties.field.share")}</dt>
          <dd>{percentOrNone(locale, t, item.share_percent)}</dd>

          <dt>{t("customerPortal.properties.field.startedAt")}</dt>
          <dd>
            {item.started_at === null ? noData(t) : formatDate(locale, item.started_at)}
          </dd>
        </dl>
      </section>

      <section className="card">
        <h2>{t("customerPortal.properties.plan.title")}</h2>
        {item.floor_plan_url === null ? (
          <p className="k">{t("customerPortal.properties.plan.missing")}</p>
        ) : (
          // `next/image` ҚАСДАН нест: сарчашма аз S3-и tenant меояд ва домени
          // он дар `next.config.js` пешакӣ маълум нест. `<img>` бо
          // `max-width: 100%` ҳамон вазифаро бе танзими домен иҷро мекунад.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="plan"
            src={item.floor_plan_url}
            alt={t("customerPortal.properties.plan.alt")}
          />
        )}
      </section>

      {/* --- МОЛИЯ: маълумоти ВОҚЕӢ аз `GET /portal/balance/` (§42) -------- */}
      <section className="card">
        <h2>{t("customerPortal.properties.section.finance")}</h2>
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
            <div className="stat-grid">
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.contractValue")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.contract_value, balance.currency)}
                </div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.paid")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.paid, balance.currency)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.outstanding")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.outstanding, balance.currency)}
                </div>
              </div>
              <div className="stat stat--alert">
                <div className="k">{t("customerPortal.installments.summary.overdue")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.overdue, balance.currency)}</div>
              </div>
            </div>
            {balance.next_due_date === null ? (
              <p className="k">{t("customerPortal.installments.summary.nextDueNone")}</p>
            ) : (
              <p className="k">
                {`${t("customerPortal.installments.summary.nextDue")}: ${dateOrNone(
                  locale,
                  t,
                  balance.next_due_date
                )} — ${moneyOrNone(locale, t, balance.next_due_amount, balance.currency)}`}
              </p>
            )}
          </>
        )}
        <Link className="row-link" href="/installments">
          {t("customerPortal.installments.title")}
        </Link>
      </section>

      {/* --- РАФТИ СОХТМОН: навсозии ВОҚЕИИ нашршуда (9.6) ---------------- */}
      <section className="card">
        <h2>{t("customerPortal.properties.section.progress")}</h2>
        {progressErrorKey !== null ? (
          <p className="error" role="alert">
            {t(progressErrorKey)}
          </p>
        ) : progress === null ? (
          <p className="k">{t("customerPortal.progress.property.empty")}</p>
        ) : (
          <>
            <p className="v">{textOrNone(t, progress.title)}</p>
            <p className="k">
              {`${t("customerPortal.progress.field.asOf")}: ${dateOrNone(
                locale,
                t,
                progress.as_of_date
              )}`}
            </p>
            {progress.building_percent === null && progress.percent === null ? null : (
              <p className="k">
                {progress.building_percent === null
                  ? `${t("customerPortal.progress.field.percent")}: ${progressPercent(
                      locale,
                      t,
                      progress.percent
                    )}`
                  : `${t("customerPortal.progress.field.buildingPercent")}: ${progressPercent(
                      locale,
                      t,
                      progress.building_percent
                    )}`}
              </p>
            )}
            {progress.summary === "" ? null : <p>{progress.summary}</p>}
          </>
        )}
        <Link className="row-link" href={`/properties/${propertyId}/progress`}>
          {t("customerPortal.progress.title")}
        </Link>
      </section>

      {PENDING_SECTIONS.map((key) => (
        <section className="card" key={key}>
          <h2>{t(key)}</h2>
          <p className="k">{t("customerPortal.properties.section.pending")}</p>
        </section>
      ))}

      <Link className="row-link" href="/properties">
        {t("customerPortal.common.action.back")}
      </Link>
    </>
  );
}
