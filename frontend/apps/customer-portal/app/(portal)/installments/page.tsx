"use client";

// «Ҷадвали пардохт» — муҳимтарин экрани молиявии харидор (Phase 9.4).
//
// *** ФРОНТЕНД ҲЕҶ ЧИЗ ҲИСОБ НАМЕКУНАД (§42) ***
// Ҳар рақами ҷамъбаст аз `GET /portal/balance/` меояд ва ҳар сатри ҷадвал
// `outstanding_amount`-и ХУДРО аз сервер мегирад. Дар ин файл ҳеҷ ҷамъ, ҳеҷ
// тарҳ ва ҳеҷ `parseFloat` нест — ва набояд пайдо шавад: ду манбаи ҳақиқат
// маънои ду «қарзи гуногун» дошт ва харидор ҳамонеро бовар мекард, ки
// хурдтар аст.
//
// Аз ин рӯ ҷамъбаст ва ҷадвал ДУ дархости мустақиланд: агар ҷамъбаст наомад,
// ҷадвал ҳамон тавр нишон дода мешавад (ва баръакс) — вале рақами
// «ҳисобшуда»-и ҷойгузин ҲЕҶ ГОҲ сохта намешавад.
//
// *** РАНГ ЯГОНА НИШОНА НЕСТ (§95) ***
// Сатри мӯҳлатгузашта се сигнал дорад: матни ҳолат дар сутуни «Ҳолат»,
// нуқтаи нишона ва ранги сатр. Матн ҳамеша аввалин аст.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerBalance, CustomerInstallmentPlan } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { PortalBadge } from "../../components/PortalBadge";
import {
  dateOrNone,
  enumText,
  moneyOrNone,
  numberOrNone,
  scheduleTone,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function InstallmentsPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [balance, setBalance] = useState<CustomerBalance | null>(null);
  const [balanceErrorKey, setBalanceErrorKey] = useState<string | null>(null);
  const [plans, setPlans] = useState<CustomerInstallmentPlan[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    setBalanceErrorKey(null);

    try {
      setBalance(await client.customerPortal.balance.get());
    } catch (error) {
      setBalance(null);
      setBalanceErrorKey(
        portalErrorKey(locale, error, "customerPortal.installments.summary.error")
      );
    }

    try {
      const page = await client.customerPortal.installments.list();
      setPlans(page.results);
    } catch (error) {
      setPlans(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.installments.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.installments.title")}</h1>
        <p className="muted">{t("customerPortal.installments.subtitle")}</p>
      </section>

      {/* --- ҶАМЪБАСТ: ҳамаи рақамҳо аз `GET /portal/balance/` -------------- */}
      <section className="card">
        <h2>{t("customerPortal.installments.summary.title")}</h2>
        {balanceErrorKey !== null ? (
          <p className="error" role="alert">
            {t(balanceErrorKey)}
          </p>
        ) : balance === null ? (
          <p className="muted loading" role="status">
            {t("customerPortal.common.state.loading")}
          </p>
        ) : (
          <>
            <p className="k">{t("customerPortal.installments.summary.hint")}</p>
            <div className="stat-grid">
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.contractValue")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.contract_value, balance.currency)}
                </div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.downPayment")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.down_payment, balance.currency)}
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
              {/* Хоначаи мӯҳлатгузашта: ранг ТАКРОРи матни барчасп аст. */}
              <div className="stat stat--alert">
                <div className="k">{t("customerPortal.installments.summary.overdue")}</div>
                <div className="v">{moneyOrNone(locale, t, balance.overdue, balance.currency)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.nextDue")}</div>
                <div className="v">{dateOrNone(locale, t, balance.next_due_date)}</div>
              </div>
              <div className="stat">
                <div className="k">{t("customerPortal.installments.summary.nextDueAmount")}</div>
                <div className="v">
                  {moneyOrNone(locale, t, balance.next_due_amount, balance.currency)}
                </div>
              </div>
            </div>
            {balance.next_due_date === null ? (
              <p className="k">{t("customerPortal.installments.summary.nextDueNone")}</p>
            ) : null}
          </>
        )}
      </section>

      {/* --- НАҚШАҲО ва ҶАДВАЛҲО ------------------------------------------- */}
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
      ) : plans === null ? (
        <p className="muted loading" role="status">
          {t("customerPortal.common.state.loading")}
        </p>
      ) : plans.length === 0 ? (
        <section className="card">
          <p className="k">{t("customerPortal.installments.empty")}</p>
        </section>
      ) : (
        plans.map((plan) => (
          <section className="card" key={plan.id}>
            <div className="card-head">
              <h2>{textOrNone(t, plan.plan_number)}</h2>
              <PortalBadge
                tone={scheduleTone(plan.status === "completed" ? "paid" : plan.status)}
                label={enumText(locale, t, "customerPortal.installments.planStatus.", plan.status)}
              />
            </div>

            <dl className="pairs">
              <dt>{t("customerPortal.installments.plan.unit")}</dt>
              <dd>{textOrNone(t, plan.unit_number)}</dd>

              <dt>{t("customerPortal.installments.plan.project")}</dt>
              <dd>{textOrNone(t, plan.project_name)}</dd>

              <dt>{t("customerPortal.installments.plan.frequency")}</dt>
              <dd>
                {enumText(locale, t, "customerPortal.installments.frequency.", plan.frequency)}
              </dd>

              <dt>{t("customerPortal.installments.plan.start")}</dt>
              <dd>{dateOrNone(locale, t, plan.start_date)}</dd>

              <dt>{t("customerPortal.installments.plan.end")}</dt>
              <dd>{dateOrNone(locale, t, plan.end_date)}</dd>

              <dt>{t("customerPortal.installments.plan.itemsCount")}</dt>
              <dd>{numberOrNone(t, plan.summary.items_count)}</dd>

              {/* Ҷамъбасти ХУДИ нақша — низ аз сервер (`plan_summary`). */}
              <dt>{t("customerPortal.installments.summary.paid")}</dt>
              <dd>{moneyOrNone(locale, t, plan.summary.paid_amount, plan.summary.currency)}</dd>

              <dt>{t("customerPortal.installments.summary.outstanding")}</dt>
              <dd>
                {moneyOrNone(locale, t, plan.summary.outstanding_amount, plan.summary.currency)}
              </dd>
            </dl>

            <h3>{t("customerPortal.installments.schedule.title")}</h3>
            {plan.items.length === 0 ? (
              <p className="k">{t("customerPortal.installments.schedule.empty")}</p>
            ) : (
              <div className="scroll-x">
                <table className="schedule">
                  <caption>{t("customerPortal.installments.schedule.caption")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("customerPortal.installments.schedule.sequence")}</th>
                      <th scope="col">{t("customerPortal.installments.schedule.dueDate")}</th>
                      <th scope="col">{t("customerPortal.installments.schedule.amount")}</th>
                      <th scope="col">{t("customerPortal.installments.schedule.paid")}</th>
                      <th scope="col">{t("customerPortal.installments.schedule.outstanding")}</th>
                      <th scope="col">{t("customerPortal.installments.schedule.status")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.items.map((row) => (
                      <tr
                        key={row.id}
                        className={row.status === "overdue" ? "row--overdue" : undefined}
                      >
                        <td data-label={t("customerPortal.installments.schedule.sequence")}>
                          {numberOrNone(t, row.sequence)}
                        </td>
                        <td data-label={t("customerPortal.installments.schedule.dueDate")}>
                          {dateOrNone(locale, t, row.due_date)}
                        </td>
                        <td data-label={t("customerPortal.installments.schedule.amount")}>
                          {moneyOrNone(locale, t, row.amount, plan.summary.currency)}
                        </td>
                        <td data-label={t("customerPortal.installments.schedule.paid")}>
                          {moneyOrNone(locale, t, row.paid_amount, plan.summary.currency)}
                        </td>
                        {/* `outstanding_amount` аз СЕРВЕР — на `amount - paid`. */}
                        <td data-label={t("customerPortal.installments.schedule.outstanding")}>
                          {moneyOrNone(locale, t, row.outstanding_amount, plan.summary.currency)}
                        </td>
                        <td data-label={t("customerPortal.installments.schedule.status")}>
                          <PortalBadge
                            tone={scheduleTone(row.status)}
                            label={enumText(
                              locale,
                              t,
                              "customerPortal.installments.status.",
                              row.status
                            )}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))
      )}

      <section className="card">
        <h2>{t("customerPortal.payments.title")}</h2>
        <p className="k">{t("customerPortal.payments.subtitle")}</p>
        <Link className="row-link" href="/payments">
          {t("customerPortal.common.action.details")}
        </Link>
      </section>
    </>
  );
}
