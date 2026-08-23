"use client";

// «Пардохтҳои ман» — таърих, расид ва боркунии далел (Phase 9.5).
//
// *** «ГИРИФТЕМ» ≠ «ПАРДОХТ ШУД» (§96) ***
// `pending` матни «Дар интизори тасдиқ»-ро мегирад. Агар он «пардохт шуд»
// мебуд, харидор қарзи худро баста меҳисобид, дар ҳоле ки тавозун ҳанӯз
// тағйир наёфтааст — тасдиқ амали ҶУДОГОНАи корманд аст.
//
// *** ТУГМАИ «РАСИД» ТАНҲО ҲАНГОМИ МАВҶУДИЯТИ РАСИД ***
// `has_receipt` аз сервер меояд. Бе он тугма ҳамеша нишон дода мешуд ва ҳар
// пахши он ба саҳифаи 404 мебурд — маҳз ҳамин сабаб backend ин майдонро
// ҳисоб мекунад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerPayment, PaymentProof } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { PaymentProofForm } from "../../components/PaymentProofForm";
import { PortalBadge } from "../../components/PortalBadge";
import {
  dateOrNone,
  dateTimeOrNone,
  enumText,
  moneyOrNone,
  paymentTone,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function PaymentsPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerPayment[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [proofs, setProofs] = useState<PaymentProof[]>([]);
  const [proofsErrorKey, setProofsErrorKey] = useState<string | null>(null);

  const loadProofs = useCallback(async (): Promise<void> => {
    setProofsErrorKey(null);
    try {
      const page = await client.customerPortal.paymentProofs.list();
      setProofs(page.results);
    } catch (error) {
      setProofs([]);
      setProofsErrorKey(portalErrorKey(locale, error, "customerPortal.proofs.error"));
    }
  }, [client, locale]);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.payments.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.payments.error"));
    }
    await loadProofs();
  }, [client, loadProofs, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.payments.title")}</h1>
        <p className="muted">{t("customerPortal.payments.subtitle")}</p>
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
          <p className="k">{t("customerPortal.payments.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <li key={item.id} className="card">
              <div className="card-head">
                <h2>{textOrNone(t, item.payment_number)}</h2>
                <PortalBadge
                  tone={paymentTone(item.status)}
                  label={enumText(locale, t, "customerPortal.payments.status.", item.status)}
                />
              </div>

              <dl className="pairs">
                <dt>{t("customerPortal.payments.field.date")}</dt>
                <dd>{dateOrNone(locale, t, item.payment_date)}</dd>

                <dt>{t("customerPortal.payments.field.amount")}</dt>
                <dd>{moneyOrNone(locale, t, item.amount, item.currency)}</dd>

                <dt>{t("customerPortal.payments.field.method")}</dt>
                <dd>{enumText(locale, t, "customerPortal.payments.method.", item.method)}</dd>

                <dt>{t("customerPortal.payments.field.confirmedAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.confirmed_at)}</dd>
              </dl>

              {/* Расид ТАНҲО вақте вуҷуд дорад, ки сервер онро додааст. */}
              {item.has_receipt ? (
                <Link className="row-link" href={`/payments/${item.id}/receipt`}>
                  {t("customerPortal.receipts.action")}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {/* --- ДАЛЕЛИ ПАРДОХТ: ягона ҷои навиштани харидор ------------------- */}
      <section className="card">
        <h2>{t("customerPortal.proofs.action")}</h2>
        <p className="k">{t("customerPortal.proofs.subtitle")}</p>
        <PaymentProofForm
          onSubmitted={() => {
            void loadProofs();
          }}
        />
      </section>

      <section className="card">
        <h2>{t("customerPortal.proofs.title")}</h2>
        {proofsErrorKey !== null ? (
          <p className="error" role="alert">
            {t(proofsErrorKey)}
          </p>
        ) : proofs.length === 0 ? (
          <p className="k">{t("customerPortal.proofs.empty")}</p>
        ) : (
          <ul className="card-list">
            {proofs.map((proof) => (
              <li key={proof.id} className="card">
                <div className="card-head">
                  <h3>{dateOrNone(locale, t, proof.paid_at_claimed)}</h3>
                  <PortalBadge
                    tone={paymentTone(proof.status)}
                    label={enumText(locale, t, "customerPortal.proofs.status.", proof.status)}
                  />
                </div>
                <dl className="pairs">
                  <dt>{t("customerPortal.proofs.field.amount")}</dt>
                  {/* Асъори далел дар serializer нест — маблағ бе рамз меояд. */}
                  <dd>{moneyOrNone(locale, t, proof.amount_claimed, "")}</dd>

                  <dt>{t("customerPortal.proofs.field.createdAt")}</dt>
                  <dd>{dateTimeOrNone(locale, t, proof.created_at)}</dd>

                  {proof.review_note === "" ? null : (
                    <>
                      <dt>{t("customerPortal.proofs.field.reviewNote")}</dt>
                      <dd>{proof.review_note}</dd>
                    </>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
