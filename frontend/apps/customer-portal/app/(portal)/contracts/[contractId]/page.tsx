"use client";

// Тафсилоти як шартнома (Phase 9.3).
//
// Ду дархост: худи шартнома ва ҲУҶҶАТҲОи маҳз ҳамин шартнома
// (`GET /portal/documents/?contract={id}` — филтри `contract` дар
// `PortalDocumentViewSet.filterset_fields` эълон шудааст). Шумораи
// `documents_count`-и худи шартнома аз сервер меояд; экран онро НАМЕШУМОРАД —
// сатрҳои намоён метавонанд бо саҳифабандӣ маҳдуд шаванд.
//
// *** ЧИ ДАР ЭКРАН НЕСТ ***
// UUID (на шартнома, на ҳуҷҷат), `internal_note`, таърихи тасдиқи дохилӣ ва
// snapshot-и версия. Backend аллакай ҳеҷ якеро намедиҳад — тести компонентӣ
// ин ҷо низ «ҳеҷ UUID дар DOM»-ро месанҷад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CustomerContractDetail, CustomerDocument } from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { DocumentList } from "../../../components/DocumentList";
import { PortalBadge } from "../../../components/PortalBadge";
import {
  contractTone,
  dateOrNone,
  enumText,
  moneyOrNone,
  numberOrNone,
  textOrNone,
} from "../../../components/portalValue";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

export default function ContractDetailPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.contractId;
  const contractId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [item, setItem] = useState<CustomerContractDetail | null>(null);
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (contractId === "") return;
    setErrorKey(null);
    try {
      const contract = await client.customerPortal.contracts.get(contractId);
      setItem(contract);
      // Ҳуҷҷатҳо дархости ҶУДОГОНА доранд ва хатои онҳо саҳифаро намекушад:
      // шартнома аллакай дар даст аст ва бахши ҳуҷҷатҳо холӣ мемонад.
      try {
        const page = await client.customerPortal.documents.list({ contract: contractId });
        setDocuments(page.results);
      } catch {
        setDocuments([]);
      }
    } catch (error) {
      setItem(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.contracts.detail.error"));
    }
  }, [client, contractId, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link row-link--back" href="/contracts">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
      </section>
    );
  }

  if (item === null) {
    return (
      <p className="muted loading" role="status">
        {t("customerPortal.common.state.loading")}
      </p>
    );
  }

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href="/contracts">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{textOrNone(t, item.contract_number)}</h1>
        <p className="muted">{t("customerPortal.contracts.detail.title")}</p>
        <p>
          <PortalBadge
            tone={contractTone(item.status)}
            label={enumText(locale, t, "customerPortal.contracts.status.", item.status)}
          />
        </p>
      </section>

      <section className="card">
        <h2>{t("customerPortal.contracts.detail.title")}</h2>
        <dl className="pairs">
          <dt>{t("customerPortal.contracts.field.number")}</dt>
          <dd>{textOrNone(t, item.contract_number)}</dd>

          <dt>{t("customerPortal.contracts.field.externalNumber")}</dt>
          <dd>{textOrNone(t, item.external_number)}</dd>

          <dt>{t("customerPortal.contracts.field.type")}</dt>
          <dd>{enumText(locale, t, "customerPortal.contracts.type.", item.contract_type)}</dd>

          <dt>{t("customerPortal.contracts.field.value")}</dt>
          <dd>{moneyOrNone(locale, t, item.contract_value, item.currency)}</dd>

          <dt>{t("customerPortal.contracts.field.signedDate")}</dt>
          <dd>{dateOrNone(locale, t, item.signed_date)}</dd>

          <dt>{t("customerPortal.contracts.field.effectiveDate")}</dt>
          <dd>{dateOrNone(locale, t, item.effective_date)}</dd>

          <dt>{t("customerPortal.contracts.field.version")}</dt>
          <dd>{numberOrNone(t, item.version)}</dd>

          <dt>{t("customerPortal.contracts.field.unit")}</dt>
          <dd>{textOrNone(t, item.unit_number)}</dd>

          <dt>{t("customerPortal.contracts.field.project")}</dt>
          <dd>{textOrNone(t, item.project_name)}</dd>

          <dt>{t("customerPortal.contracts.documents.count")}</dt>
          <dd>{numberOrNone(t, item.documents_count)}</dd>
        </dl>
      </section>

      <section className="card">
        <h2>{t("customerPortal.contracts.parties.title")}</h2>
        {item.parties.length === 0 ? (
          <p className="k">{t("customerPortal.contracts.parties.empty")}</p>
        ) : (
          <dl className="pairs">
            {item.parties.map((party, index) => (
              <React.Fragment key={`${party.party_role}-${index}`}>
                <dt>{enumText(locale, t, "customerPortal.contracts.party.", party.party_role)}</dt>
                <dd>{textOrNone(t, party.name)}</dd>
              </React.Fragment>
            ))}
          </dl>
        )}
      </section>

      <section className="card">
        <h2>{t("customerPortal.contracts.documents.title")}</h2>
        <DocumentList
          documents={documents}
          emptyKey="customerPortal.contracts.documents.empty"
        />
      </section>
    </>
  );
}
