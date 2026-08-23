"use client";

// «Шартномаҳои ман» — рӯйхати шартномаҳои НАМОЁН (Phase 9.3).
//
// Backend шартномаи `draft`-ро умуман намедиҳад (`customer_visible_contracts`),
// бинобар ин ин ҷо ҳеҷ филтри ҳолат нест: ҳар чизе, ки омад, харидор ҳақ
// дорад бинад. Ҳолат ҳамчун МАТН нишон дода мешавад — `awaiting_signature`
// ҳеҷ гоҳ ба экран намебарояд (§96).
//
// Маблағ Decimal-и САТР аст ва бо `formatMoney` (BigInt) формат мешавад —
// `parseFloat` дар ин файл вуҷуд надорад ва набояд пайдо шавад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerContractListItem } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { PortalBadge } from "../../components/PortalBadge";
import {
  contractTone,
  dateOrNone,
  enumText,
  moneyOrNone,
  numberOrNone,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function ContractsPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerContractListItem[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.contracts.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.contracts.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.contracts.title")}</h1>
        <p className="muted">{t("customerPortal.contracts.subtitle")}</p>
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
          <p className="k">{t("customerPortal.contracts.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <li key={item.id} className="card">
              <div className="card-head">
                {/* Сарлавҳа — рақами шартнома, на UUID. */}
                <h2>{textOrNone(t, item.contract_number)}</h2>
                <PortalBadge
                  tone={contractTone(item.status)}
                  label={enumText(locale, t, "customerPortal.contracts.status.", item.status)}
                />
              </div>

              <dl className="pairs">
                <dt>{t("customerPortal.contracts.field.type")}</dt>
                <dd>{enumText(locale, t, "customerPortal.contracts.type.", item.contract_type)}</dd>

                <dt>{t("customerPortal.contracts.field.value")}</dt>
                <dd>{moneyOrNone(locale, t, item.contract_value, item.currency)}</dd>

                <dt>{t("customerPortal.contracts.field.signedDate")}</dt>
                <dd>{dateOrNone(locale, t, item.signed_date)}</dd>

                <dt>{t("customerPortal.contracts.field.unit")}</dt>
                <dd>{textOrNone(t, item.unit_number)}</dd>

                <dt>{t("customerPortal.contracts.field.project")}</dt>
                <dd>{textOrNone(t, item.project_name)}</dd>

                <dt>{t("customerPortal.contracts.field.version")}</dt>
                <dd>{numberOrNone(t, item.version)}</dd>
              </dl>

              <Link className="row-link" href={`/contracts/${item.id}`}>
                {t("customerPortal.contracts.open")}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
