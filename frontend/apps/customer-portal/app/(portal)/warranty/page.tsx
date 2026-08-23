"use client";

// «Кафолат» — даъвоҳои харидор ва мӯҳлати кафолати квартира (Phase 9.8).
//
// *** ДУ САВОЛ — ДУ БАХШ ***
// «Даъвои ман дар кадом ҳолат аст» ва «кафолати ман кай тамом мешавад» ду
// саволи ҷудогонаанд. Backend низ ду роҳ дорад: `/portal/warranty/`
// (саҳифабандӣ) ва `/portal/warranty/periods/` (рӯйхати ОДДӢ).
//
// *** `is_active` АЗ СЕРВЕР МЕОЯД (§42) ***
// Муқоисаи `ends_at` бо санаи имрӯза дар браузер ба соати ДАСТГОҲ вобаста
// мебуд: телефони бо соати нодуруст ба харидор «кафолат тамом шуд»-ро
// мегуфт, дар ҳоле ки сервер онро фаъол мешуморад.
//
// *** ХАТОИ ЯК БАХШ ДИГАРЕРО НАМЕКУШАД ***
// Ду дархости мустақил — ду ҳолати хатои мустақил. Агар мӯҳлат наомад,
// рӯйхати даъвоҳо ҳамон тавр кор мекунад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerWarrantyPeriod, CustomerWarrantyRequest } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useCustomerAuth } from "../../auth";
import { PortalBadge } from "../../components/PortalBadge";
import {
  dateOrNone,
  dateTimeOrNone,
  enumText,
  textOrNone,
  warrantyTone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function WarrantyPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerWarrantyRequest[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [periods, setPeriods] = useState<CustomerWarrantyPeriod[] | null>(null);
  const [periodsErrorKey, setPeriodsErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    setPeriodsErrorKey(null);

    try {
      const page = await client.customerPortal.warranty.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.warranty.error"));
    }

    try {
      setPeriods(await client.customerPortal.warranty.periods());
    } catch (error) {
      setPeriods(null);
      setPeriodsErrorKey(
        portalErrorKey(locale, error, "customerPortal.warranty.periods.error")
      );
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.warranty.title")}</h1>
        <p className="muted">{t("customerPortal.warranty.subtitle")}</p>
        <Link className="button button--primary" href="/warranty/new">
          <IconAdd size={18} />
          {t("customerPortal.warranty.new")}
        </Link>
      </section>

      {/* --- МӮҲЛАТИ КАФОЛАТ ------------------------------------------------ */}
      <section className="card">
        <h2>{t("customerPortal.warranty.periods.title")}</h2>
        {periodsErrorKey !== null ? (
          <p className="error" role="alert">
            {t(periodsErrorKey)}
          </p>
        ) : periods === null ? (
          <p className="muted loading" role="status">
            {t("customerPortal.common.state.loading")}
          </p>
        ) : periods.length === 0 ? (
          <p className="k">{t("customerPortal.warranty.periods.empty")}</p>
        ) : (
          <ul className="plain-list">
            {periods.map((row) => (
              <li key={row.id}>
                <span className="v">
                  {enumText(locale, t, "customerPortal.warranty.type.", row.warranty_type)}
                </span>
                <span className="k">
                  {`${t("customerPortal.warranty.periods.range")}: ${dateOrNone(
                    locale,
                    t,
                    row.starts_at
                  )} — ${dateOrNone(locale, t, row.ends_at)}`}
                </span>
                {/* Ҳолат МАТН аст, на ранг: `is_active` аз сервер меояд. */}
                <span className="k">
                  {row.is_active
                    ? t("customerPortal.warranty.periods.active")
                    : t("customerPortal.warranty.periods.expired")}
                </span>
                {row.terms === "" ? null : (
                  <span className="k">
                    {`${t("customerPortal.warranty.periods.terms")}: ${row.terms}`}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* --- ДАЪВОҲО -------------------------------------------------------- */}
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
          <p className="k">{t("customerPortal.warranty.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <li key={item.id} className="card">
              <div className="card-head">
                <h2>
                  {enumText(locale, t, "customerPortal.warranty.category.", item.category)}
                </h2>
                <PortalBadge
                  tone={warrantyTone(item.status)}
                  label={enumText(locale, t, "customerPortal.warranty.status.", item.status)}
                />
              </div>

              <dl className="pairs">
                <dt>{t("customerPortal.warranty.field.number")}</dt>
                <dd>{textOrNone(t, item.request_number)}</dd>

                <dt>{t("customerPortal.warranty.field.createdAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.created_at)}</dd>

                <dt>{t("customerPortal.warranty.field.scheduledAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.scheduled_at)}</dd>

                <dt>{t("customerPortal.warranty.field.resolvedAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.resolved_at)}</dd>
              </dl>

              {/* Сабаби рад ҳамеша дар канори ҳолати «Рад шуд» меистад. */}
              {item.reject_reason === "" ? null : (
                <p className="k">
                  {`${t("customerPortal.warranty.field.rejectReason")}: ${item.reject_reason}`}
                </p>
              )}

              <Link className="row-link" href={`/warranty/${item.id}`}>
                {t("customerPortal.warranty.open")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
