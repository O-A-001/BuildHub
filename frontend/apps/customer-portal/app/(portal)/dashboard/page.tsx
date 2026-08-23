"use client";

// Саҳифаи «Асосӣ» (Phase 9.9, §74/§93).
//
// *** ЯК ДАРХОСТ БА ҶОИ ҲАФТТО ***
// То ин мавҷ саҳифа ҳафт дархости алоҳида мекард: тавозун, шартномаҳо,
// ҳуҷҷатҳо, пешрафт ва СЕ дархости сабук барои шумурдани муроҷиатҳои кушода
// (`filterset_fields` танҳо як ҳолатро қабул мекунад). Ҳоло backend худаш
// ҳамаро дар `GET /portal/dashboard/` ҷамъ мекунад.
//
// Ин на танҳо тезтар аст. Ҳар дархост дарвозаи ҷудогонаи амниятӣ дошт ва
// ҳар шумориши маҳаллӣ хатари §42 буд: рӯйхат саҳифабандӣ шудааст ва
// `results.length` рақами НОДУРУСТ медод. Акнун ҳар рақами экран майдони
// ХУДРО дар ҷавоб дорад.
//
// *** ХАТО САҲИФАРО ПУРРА МЕПӮШАД — ВА ИН ДУРУСТ АСТ ***
// Пеш ҳар корт манбаи худро дошт ва нокомии яке дигаронро намекушт. Ҳоло
// манбаъ ЯГОНА аст: агар он наомад, ҳеҷ корт маълумот надорад ва ЯК ҷумлаи
// фаҳмо аз ҳафт «маълумот нест» беҳтар аст.
//
// *** ҲЕҶ КАЛИДИ ДОХИЛӢ ДАР DOM ***
// `margin`, `budget`, `cost`, `supplier`, `contractor`, `worker`,
// `internal_note`, `lead_score` — рӯйхати `FORBIDDEN_DASHBOARD_KEYS`-и
// backend. Онҳо на дар ҷавоб ҳастанд, на дар тип, на ин ҷо (§75/§81).
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerDashboard } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { StatusBadge } from "../../components/StatusBadge";
import {
  dateOrNone,
  dateTimeOrNone,
  enumText,
  moneyOrNone,
  progressPercent,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

/**
 * Паҳноии нишондиҳандаи пешрафт (0–100) барои CSS.
 *
 * РАҚАМИ ЭКРАН ҳамоно сатри сервер аст (`progressPercent`); ин адад танҳо
 * дарозии хати рангаро медиҳад ва ҳеҷ ҷо намоиш дода намешавад.
 */
function barWidth(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, parsed));
}

export default function DashboardPage() {
  const { locale, t } = useLocale();
  const { me, client } = useCustomerAuth();

  const [data, setData] = useState<CustomerDashboard | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      setData(await client.customerPortal.dashboard.get());
    } catch (error) {
      setData(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.dashboard.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const greeting =
    me === null
      ? t("customerPortal.dashboard.greeting")
      : `${t("customerPortal.dashboard.greeting")} ${me.display_name}`;

  if (errorKey !== null) {
    return (
      <>
        <section>
          <h1>{greeting}</h1>
          <p className="muted">{t("customerPortal.dashboard.subtitle")}</p>
        </section>
        <section className="card">
          <p className="error" role="alert">
            {t(errorKey)}
          </p>
          <button type="button" onClick={() => void load()}>
            {t("customerPortal.common.action.retry")}
          </button>
        </section>
      </>
    );
  }

  if (data === null) {
    return (
      <>
        <section>
          <h1>{greeting}</h1>
          <p className="muted">{t("customerPortal.dashboard.subtitle")}</p>
        </section>
        <p className="muted loading" role="status">
          {t("customerPortal.common.state.loading")}
        </p>
      </>
    );
  }

  const { property, finance, progress, documents, requests, handover } = data;
  const latestDocument = documents.recent[0] ?? null;

  return (
    <>
      <section>
        <h1>{greeting}</h1>
        <p className="muted">{t("customerPortal.dashboard.subtitle")}</p>
      </section>

      {/* --- ПАРДОХТИ НАВБАТӢ ва тавозун (ҳамааш аз сервер) ---------------- */}
      <section className="card">
        <h2>{t("customerPortal.dashboard.finance.nextDue")}</h2>
        {finance.next_due_date === null ? (
          <p className="k">{t("customerPortal.dashboard.finance.nextDueNone")}</p>
        ) : (
          <>
            <p className="amount">
              {moneyOrNone(locale, t, finance.next_due_amount, finance.currency)}
            </p>
            <p className="k">{dateOrNone(locale, t, finance.next_due_date)}</p>
          </>
        )}

        <div className="stat-grid">
          <div className="stat">
            <div className="k">{t("customerPortal.dashboard.finance.paid")}</div>
            <div className="v">{moneyOrNone(locale, t, finance.paid, finance.currency)}</div>
          </div>
          <div className="stat">
            <div className="k">{t("customerPortal.dashboard.finance.outstanding")}</div>
            <div className="v">
              {moneyOrNone(locale, t, finance.outstanding, finance.currency)}
            </div>
          </div>
          <div className="stat stat--alert">
            <div className="k">{t("customerPortal.dashboard.finance.overdue")}</div>
            <div className="v">{moneyOrNone(locale, t, finance.overdue, finance.currency)}</div>
          </div>
        </div>

        <Link className="row-link" href="/installments">
          {t("customerPortal.dashboard.finance.link")}
        </Link>
      </section>

      {/* --- КВАРТИРАИ МАН ------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.dashboard.card.units")}</h2>
        {property.primary === null ? (
          <p className="k">{t("customerPortal.dashboard.units.empty")}</p>
        ) : (
          <>
            <p className="k">{t("customerPortal.dashboard.units.primary")}</p>
            <p className="v">
              {`${textOrNone(t, property.primary.project_name)} — ${textOrNone(
                t,
                property.primary.unit_number
              )}`}
            </p>
            <p>
              <StatusBadge locale={locale} t={t} status={property.primary.status} />
            </p>
            <p className="k">{`${t("customerPortal.dashboard.units.count")}: ${property.count}`}</p>
          </>
        )}
        <Link className="row-link" href="/properties">
          {t("customerPortal.dashboard.units.link")}
        </Link>
      </section>

      {/* --- РАФТИ СОХТМОН -------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.dashboard.card.progress")}</h2>
        {progress.latest_update === null ? (
          <p className="k">{t("customerPortal.dashboard.progress.empty")}</p>
        ) : (
          <>
            <p className="k">{t("customerPortal.dashboard.progress.latest")}</p>
            <p className="v">{textOrNone(t, progress.latest_update.title)}</p>
            <p className="k">{dateOrNone(locale, t, progress.latest_update.as_of_date)}</p>
            {progress.overall_percent === null ? null : (
              <>
                <p className="k">
                  {`${t("customerPortal.dashboard.progress.percent")}: ${progressPercent(
                    locale,
                    t,
                    progress.overall_percent
                  )}`}
                </p>
                {/* Хати ранга ТАКРОРи рақам аст — `aria-valuetext` ҳамон сатри сервер. */}
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-label={t("customerPortal.dashboard.progress.percent")}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={barWidth(progress.overall_percent)}
                  aria-valuetext={progressPercent(locale, t, progress.overall_percent)}
                >
                  <div
                    className="progress-fill"
                    style={{ width: `${barWidth(progress.overall_percent)}%` }}
                  />
                </div>
              </>
            )}
          </>
        )}
        <Link className="row-link" href="/progress">
          {t("customerPortal.dashboard.progress.link")}
        </Link>
      </section>

      <div className="card-grid">
        {/* --- ҲУҶҶАТИ НАВ -------------------------------------------------- */}
        <section className="card">
          <h2>{t("customerPortal.dashboard.card.documents")}</h2>
          {latestDocument === null ? (
            <p className="k">{t("customerPortal.dashboard.documents.empty")}</p>
          ) : (
            <>
              <p className="k">{t("customerPortal.dashboard.documents.latest")}</p>
              <p className="v">{textOrNone(t, latestDocument.title)}</p>
              <p className="k">
                {enumText(locale, t, "customerPortal.documents.type.", latestDocument.document_type)}
              </p>
            </>
          )}
          {documents.requires_action_count > 0 ? (
            <p className="k">
              {`${t("customerPortal.dashboard.documents.requiresAction")}: ${
                documents.requires_action_count
              }`}
            </p>
          ) : null}
          <Link className="row-link" href="/documents">
            {t("customerPortal.dashboard.documents.link")}
          </Link>
        </section>

        {/* --- ДАРХОСТҲОИ КУШОДА (рақам аз СЕРВЕР, §42) -------------------- */}
        <section className="card">
          <h2>{t("customerPortal.dashboard.card.requests")}</h2>
          {requests.open_count === 0 ? (
            <p className="k">{t("customerPortal.dashboard.requests.empty")}</p>
          ) : (
            <>
              <p className="k">{t("customerPortal.dashboard.requests.count")}</p>
              <p className="v">{requests.open_count}</p>
            </>
          )}
          {requests.unread_count > 0 ? (
            <p className="k">
              {`${t("customerPortal.dashboard.requests.unread")}: ${requests.unread_count}`}
            </p>
          ) : null}
          <Link className="row-link" href="/requests">
            {t("customerPortal.dashboard.requests.link")}
          </Link>
          <Link className="row-link" href="/requests/new">
            {t("customerPortal.dashboard.requests.new")}
          </Link>
        </section>

        {/* --- ҲОЛАТИ ҚАБУЛ ------------------------------------------------- */}
        {/*
          `status === null` маънои «раванд ҳанӯз оғоз нашуд»-ро дорад, на
          «маълумот нест»: backend ин ҳолатро ошкоро бо `null` ҷавоб медиҳад.
        */}
        <section className="card">
          <h2>{t("customerPortal.dashboard.card.acceptance")}</h2>
          {handover.status === null ? (
            <p className="k">{t("customerPortal.dashboard.acceptance.empty")}</p>
          ) : (
            <>
              <p className="k">{t("customerPortal.dashboard.acceptance.status")}</p>
              <p className="v">
                {enumText(locale, t, "customerPortal.handover.status.", handover.status)}
              </p>
              <p className="k">
                {handover.readiness
                  ? t("customerPortal.dashboard.acceptance.ready")
                  : t("customerPortal.dashboard.acceptance.notReady")}
              </p>
              {handover.appointment === null ? null : (
                <p className="k">
                  {`${t("customerPortal.dashboard.acceptance.appointment")}: ${dateTimeOrNone(
                    locale,
                    t,
                    handover.appointment.scheduled_at
                  )}`}
                </p>
              )}
            </>
          )}
          <Link className="row-link" href="/handover">
            {t("customerPortal.dashboard.acceptance.link")}
          </Link>
        </section>

        <section className="card">
          <h2>{t("customerPortal.common.help.title")}</h2>
          <p className="k">{t("customerPortal.common.help.text")}</p>
        </section>
      </div>
    </>
  );
}
