"use client";

// «Квартираҳои ман» — рӯйхати объектҳои харидор (Phase 9.2).
//
// Маълумот ТАНҲО дар клиент гирифта мешавад: access-token дар хотира аст ва
// сервер онро надорад (ниг. `app/auth.tsx`). Ҳар ҳолати саҳифа ошкоро
// коркард мешавад — бор, хато, холӣ ва рӯйхат; «холӣ» аз «хато» фарқ мекунад,
// вагарна харидор ҳангоми қатъи шабака фикр мекард, ки квартираашро гум
// кардааст.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8): Next.js дар
// `page.tsx` танҳо `default` ва `metadata`-ро иҷозат медиҳад — экспорти
// ёридиҳанда build-ро мешиканад, гарчанде `tsc` онро намебинад.

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerPropertyListItem } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { StatusBadge } from "../../components/StatusBadge";
import { areaOrNone, numberOrNone, roleText, textOrNone } from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function PropertiesPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerPropertyListItem[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.properties.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.properties.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.properties.title")}</h1>
        <p className="muted">{t("customerPortal.properties.subtitle")}</p>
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
          <p className="k">{t("customerPortal.properties.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <li key={item.id} className="card">
              <div className="card-head">
                {/* Сарлавҳаи корт — рақами квартира, на UUID. */}
                <h2>
                  {t("customerPortal.properties.field.unit")} {item.unit_number}
                </h2>
                <StatusBadge locale={locale} t={t} status={item.status} />
              </div>

              <dl className="pairs">
                <dt>{t("customerPortal.properties.field.project")}</dt>
                <dd>{textOrNone(t, item.project_name)}</dd>

                <dt>{t("customerPortal.properties.field.building")}</dt>
                <dd>{textOrNone(t, item.building_name)}</dd>

                <dt>{t("customerPortal.properties.field.floor")}</dt>
                <dd>{numberOrNone(t, item.floor_number)}</dd>

                <dt>{t("customerPortal.properties.field.rooms")}</dt>
                <dd>{numberOrNone(t, item.rooms)}</dd>

                <dt>{t("customerPortal.properties.field.totalArea")}</dt>
                <dd>{areaOrNone(locale, t, item.total_area)}</dd>

                <dt>{t("customerPortal.properties.field.role")}</dt>
                <dd>{roleText(locale, t, item.role)}</dd>
              </dl>

              <Link className="row-link" href={`/properties/${item.id}`}>
                {t("customerPortal.properties.open")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
