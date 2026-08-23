"use client";

// Расиди пардохт — саҳифаи БАРОИ ЧОП (Phase 9.5).
//
// *** ЧАРО ҲАМАИ ҚИМАТҲО САТРАНД ***
// Backend расидро аз `snapshot`-и ЯХКАРДА месозад (`issue_receipt`): рақами
// он ҳатто пас аз реструктуризатсияи нақша тағйир намеёбад. Аз ин рӯ
// serializer ҳама чизро ҳамчун `CharField` медиҳад ва саҳифа онҳоро танҳо
// формат мекунад — ҳеҷ ҳисоб, ҳеҷ ҷамъ.
//
// *** ФИСКАЛӢ НЕСТ ***
// `is_fiscal` ҳамеша `false` аст ва ин ҷумла дар саҳифа ОШКОР меистад —
// вагарна харидор ин коғазро ба ҳисоботи андоз мебурд.
//
// *** ЧОП ***
// Танҳо худи расид чоп мешавад: `@media print` дар `globals.css` панели боло,
// навигатсия ва тугмаи «Чоп»-ро (`.no-print`) пинҳон мекунад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CustomerReceipt } from "@buildhub/types";
import { IconBack, IconPrint } from "@buildhub/ui";
import { useCustomerAuth } from "../../../../auth";
import {
  dateOrNone,
  dateTimeOrNone,
  enumText,
  moneyOrNone,
  numberOrNone,
  textOrNone,
} from "../../../../components/portalValue";
import { portalErrorKey } from "../../../../errors";
import { useLocale } from "../../../../locale";

export default function ReceiptPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.paymentId;
  const paymentId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [receipt, setReceipt] = useState<CustomerReceipt | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (paymentId === "") return;
    setErrorKey(null);
    try {
      setReceipt(await client.customerPortal.payments.receipt(paymentId));
    } catch (error) {
      setReceipt(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.receipts.error"));
    }
  }, [client, locale, paymentId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link row-link--back" href="/payments">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
      </section>
    );
  }

  if (receipt === null) {
    return (
      <p className="muted loading" role="status">
        {t("customerPortal.common.state.loading")}
      </p>
    );
  }

  return (
    <>
      <section className="receipt">
        <h1 className="receipt-title">{t("customerPortal.receipts.title")}</h1>
        <p className="muted">{t("customerPortal.receipts.subtitle")}</p>

        <dl className="pairs">
          <dt>{t("customerPortal.receipts.number")}</dt>
          <dd>{textOrNone(t, receipt.receipt_number)}</dd>

          <dt>{t("customerPortal.receipts.issuedAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, receipt.issued_at)}</dd>

          <dt>{t("customerPortal.receipts.paymentNumber")}</dt>
          <dd>{textOrNone(t, receipt.payment_number)}</dd>

          <dt>{t("customerPortal.receipts.paymentDate")}</dt>
          <dd>{dateOrNone(locale, t, receipt.payment_date)}</dd>

          <dt>{t("customerPortal.receipts.amount")}</dt>
          <dd>{moneyOrNone(locale, t, receipt.amount, receipt.currency)}</dd>

          <dt>{t("customerPortal.receipts.method")}</dt>
          <dd>{enumText(locale, t, "customerPortal.payments.method.", receipt.method)}</dd>

          <dt>{t("customerPortal.receipts.customerNumber")}</dt>
          <dd>{textOrNone(t, receipt.customer_number)}</dd>

          <dt>{t("customerPortal.receipts.property")}</dt>
          <dd>{textOrNone(t, receipt.property)}</dd>
        </dl>

        <h2>{t("customerPortal.receipts.allocations")}</h2>
        {receipt.allocations.length === 0 ? (
          <p className="k">{t("customerPortal.receipts.allocation.empty")}</p>
        ) : (
          <div className="scroll-x">
            <table className="schedule">
              <thead>
                <tr>
                  <th scope="col">{t("customerPortal.receipts.allocation.plan")}</th>
                  <th scope="col">{t("customerPortal.receipts.allocation.sequence")}</th>
                  <th scope="col">{t("customerPortal.receipts.allocation.dueDate")}</th>
                  <th scope="col">{t("customerPortal.receipts.allocation.amount")}</th>
                </tr>
              </thead>
              <tbody>
                {receipt.allocations.map((row, index) => (
                  <tr key={`${row.plan_number}-${row.sequence}-${index}`}>
                    <td data-label={t("customerPortal.receipts.allocation.plan")}>
                      {textOrNone(t, row.plan_number)}
                    </td>
                    <td data-label={t("customerPortal.receipts.allocation.sequence")}>
                      {numberOrNone(t, row.sequence)}
                    </td>
                    <td data-label={t("customerPortal.receipts.allocation.dueDate")}>
                      {dateOrNone(locale, t, row.due_date)}
                    </td>
                    <td data-label={t("customerPortal.receipts.allocation.amount")}>
                      {moneyOrNone(locale, t, row.amount, receipt.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="notice">{t("customerPortal.receipts.notFiscal")}</p>
      </section>

      <div className="no-print">
        <button
          type="button"
          className="primary"
          onClick={() => {
            window.print();
          }}
        >
          <IconPrint size={18} />
          {t("customerPortal.receipts.print")}
        </button>
        <Link className="row-link row-link--back" href="/payments">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
      </div>
    </>
  );
}
