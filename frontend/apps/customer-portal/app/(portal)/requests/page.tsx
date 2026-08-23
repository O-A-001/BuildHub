"use client";

// «Дархостҳои ман» — рӯйхат бо ҳолат ва нишони ҷавоби нахонда (Phase 9.7).
//
// *** НИШОНИ ХОНДАНАШУДА АЗ СЕРВЕР МЕОЯД ***
// `unread_count` дар худи сатр аст (`unread_for_customer`-и денормализатсияшуда).
// Ҳисоби он дар браузер маънои он дошт, ки ҳар сатр як дархости иловагии
// `messages/` мегирифт — рӯйхати 25 дархост 25 дархост (§42 ва дарси backend).
//
// *** ҲОЛАТ БО ЗАБОНИ ХАРИДОР ***
// `waiting_customer` -> «дар интизори ҷавоби шумо». Коди хом ҳеҷ гоҳ ба
// экран намебарояд: `enumText` тарҷумаи набударо ба «маълумот нест» табдил
// медиҳад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerRequestListItem } from "@buildhub/types";
import { IconAdd } from "@buildhub/ui";
import { useCustomerAuth } from "../../auth";
import { PortalBadge } from "../../components/PortalBadge";
import {
  dateTimeOrNone,
  enumText,
  requestTone,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function RequestsPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerRequestListItem[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.requests.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.requests.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.requests.title")}</h1>
        <p className="muted">{t("customerPortal.requests.subtitle")}</p>
        <Link className="button button--primary" href="/requests/new">
          <IconAdd size={18} />
          {t("customerPortal.requests.new")}
        </Link>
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
          <p className="k">{t("customerPortal.requests.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <li key={item.id} className="card">
              <div className="card-head">
                <h2>{textOrNone(t, item.subject)}</h2>
                <PortalBadge
                  tone={requestTone(item.status)}
                  label={enumText(locale, t, "customerPortal.requests.status.", item.status)}
                />
              </div>

              {/* Нишони «ҷавоби нахонда» — матн, на танҳо ранг (§95). */}
              {item.unread_count > 0 ? (
                <p className="k">
                  {`${t("customerPortal.requests.unread")}: ${item.unread_count}`}
                </p>
              ) : null}

              <dl className="pairs">
                <dt>{t("customerPortal.requests.field.number")}</dt>
                <dd>{textOrNone(t, item.request_number)}</dd>

                <dt>{t("customerPortal.requests.field.type")}</dt>
                <dd>{enumText(locale, t, "customerPortal.requests.type.", item.request_type)}</dd>

                <dt>{t("customerPortal.requests.field.priority")}</dt>
                <dd>
                  {enumText(locale, t, "customerPortal.requests.priority.", item.priority)}
                </dd>

                <dt>{t("customerPortal.requests.field.createdAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.created_at)}</dd>

                <dt>{t("customerPortal.requests.field.lastMessageAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.last_message_at)}</dd>

                {item.unit_number === "" ? null : (
                  <>
                    <dt>{t("customerPortal.requests.field.unit")}</dt>
                    <dd>{item.unit_number}</dd>
                  </>
                )}
              </dl>

              <Link className="row-link" href={`/requests/${item.id}`}>
                {t("customerPortal.requests.open")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
