"use client";

// Рӯйхати ҳуҷҷатҳо бо тугмаи боргирӣ — ЯГОНА ҷои ин мантиқ.
//
// Ҳам саҳифаи `/documents`, ҳам бахши «Ҳуҷҷатҳои шартнома» дар
// `/contracts/{id}` ҳамин компонентро истифода мебаранд. Нусхаи дуюм маънои
// ду коркарди гуногуни хатои боргирӣ ва ду ҳолати «Тайёр мешавад…»-ро дошт.
//
// *** ЧАРО URL ДАР STATE НИГОҲ ДОШТА НАМЕШАВАД ***
// `GET …/download/` URL-и ИМЗОШУДАи кӯтоҳмуддат медиҳад (`expires_in`). Агар
// он дар state мемонд, харидор пас аз чанд дақиқа тугмаро мезад ва хатои
// анборро мегирифт, ки ҳеҷ маъное надорад. Аз ин рӯ ҳар пахш дархости НАВ
// мекунад ва URL фавран истифода мешавад.
//
// *** ТУГМА ТАНҲО ҲАНГОМИ МАВҶУДИЯТИ ҲУҶҶАТ ***
// Компонент худаш сатр намесозад: агар рӯйхат холӣ бошад, ҷумлаи «ҳуҷҷат
// нест» меояд ва ҳеҷ тугмаи боргирӣ дар DOM намемонад.

import React, { useState } from "react";
import type { CustomerDocument } from "@buildhub/types";
import { IconDownload } from "@buildhub/ui";
import { useCustomerAuth } from "../auth";
import { portalErrorKey } from "../errors";
import { useLocale } from "../locale";
import { dateOrNone, enumText, fileSizeText, textOrNone } from "./portalValue";

export function DocumentList({
  documents,
  emptyKey,
}: {
  documents: readonly CustomerDocument[];
  /** Калиди матни «ҳуҷҷат нест» — саҳифа ва бахши шартнома фарқ мекунанд. */
  emptyKey: string;
}): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const download = async (documentId: string): Promise<void> => {
    setBusyId(documentId);
    setErrorKey(null);
    try {
      const link = await client.customerPortal.documents.download(documentId);
      // Кушодани таб-и нав: файл метавонад PDF бошад ва браузер онро худаш
      // нишон медиҳад. `noopener` ҳатмист — саҳифаи анбор ба `window.opener`
      // дастрасӣ надошта бошад.
      window.open(link.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      setErrorKey(portalErrorKey(locale, error, "customerPortal.documents.downloadError"));
    } finally {
      setBusyId(null);
    }
  };

  if (documents.length === 0) {
    return <p className="k">{t(emptyKey)}</p>;
  }

  return (
    <>
      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      <ul className="card-list">
        {documents.map((item) => (
          <li key={item.id} className="card">
            <div className="card-head">
              <h3>{textOrNone(t, item.title)}</h3>
            </div>

            <dl className="pairs">
              <dt>{t("customerPortal.documents.field.type")}</dt>
              <dd>{enumText(locale, t, "customerPortal.documents.type.", item.document_type)}</dd>

              <dt>{t("customerPortal.documents.field.issuedAt")}</dt>
              <dd>{dateOrNone(locale, t, item.issued_at)}</dd>

              <dt>{t("customerPortal.documents.field.createdAt")}</dt>
              <dd>{dateOrNone(locale, t, item.created_at)}</dd>

              <dt>{t("customerPortal.documents.field.size")}</dt>
              <dd>{fileSizeText(locale, t, item.size)}</dd>
            </dl>

            <button
              type="button"
              className="primary"
              disabled={busyId === item.id}
              onClick={() => {
                void download(item.id);
              }}
            >
              <IconDownload size={18} />
              {busyId === item.id
                ? t("customerPortal.documents.downloading")
                : t("customerPortal.documents.download")}
            </button>
            <p className="muted">{t("customerPortal.documents.downloadHint")}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
