"use client";

// Тафсилоти даъвои кафолатӣ ва ҳаракати он (Phase 9.8).
//
// *** ЧАРО ХАТТИ ВАҚТ АЗ САНАҲОИ ХУДИ ДАЪВО СОХТА МЕШАВАД ***
// `/customers/warranty-requests/{id}/history/` роҳи КОРМАНД аст: сатрҳои он
// `reason` доранд ва он метавонад матни дохилиро дар бар гирад. Сарҳади
// муштарӣ чунин роҳ НАДОРАД — ва набудани он қасдан аст. Аз ин рӯ саҳифа
// хатти вақтро аз ҳамон се санае месозад, ки backend ба худи харидор додааст:
// «фиристодед» -> «ташриф таъин шуд» -> «ҳал шуд».
//
// *** АКСИ НАВ ТО ПӮШИДАНИ ДАЪВО ***
// `services_warranty.add_evidence` барои ҳолатҳои хотима 422 бо коди
// `warranty_request_invalid` медиҳад. `is_open` аз СЕРВЕР меояд, бинобар ин
// экран рӯйхати ҳолатҳоро аз нав намесанҷад (§42).
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CustomerWarrantyRequestDetail } from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { PortalBadge } from "../../../components/PortalBadge";
import { uploadPortalFile } from "../../../components/portalUpload";
import {
  dateTimeOrNone,
  enumText,
  textOrNone,
  warrantyTone,
} from "../../../components/portalValue";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

export default function WarrantyRequestDetailPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.requestId;
  const requestId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [item, setItem] = useState<CustomerWarrantyRequestDetail | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [evidenceErrorKey, setEvidenceErrorKey] = useState<string | null>(null);
  const [evidenceDone, setEvidenceDone] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    if (requestId === "") return;
    setErrorKey(null);
    try {
      setItem(await client.customerPortal.warranty.get(requestId));
    } catch (error) {
      setItem(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.warranty.detail.error"));
    }
  }, [client, locale, requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  const attach = async (file: File): Promise<void> => {
    if (item === null) return;
    setEvidenceErrorKey(null);
    setEvidenceDone(false);
    setUploading(true);
    try {
      const fileId = await uploadPortalFile(client, file, "warranty_evidence");
      const updated = await client.customerPortal.warranty.evidence(item.id, {
        file_ids: [fileId],
      });
      setItem(updated);
      setEvidenceDone(true);
    } catch (error) {
      setEvidenceErrorKey(
        portalErrorKey(locale, error, "customerPortal.warranty.evidence.error.failed")
      );
    } finally {
      setUploading(false);
    }
  };

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link row-link--back" href="/warranty">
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
        <Link className="row-link row-link--back" href="/warranty">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{t("customerPortal.warranty.detail.title")}</h1>
        <p className="muted">
          {enumText(locale, t, "customerPortal.warranty.category.", item.category)}
        </p>
        <p>
          <PortalBadge
            tone={warrantyTone(item.status)}
            label={enumText(locale, t, "customerPortal.warranty.status.", item.status)}
          />
        </p>
      </section>

      <section className="card">
        <dl className="pairs">
          <dt>{t("customerPortal.warranty.field.number")}</dt>
          <dd>{textOrNone(t, item.request_number)}</dd>

          <dt>{t("customerPortal.warranty.field.category")}</dt>
          <dd>{enumText(locale, t, "customerPortal.warranty.category.", item.category)}</dd>

          <dt>{t("customerPortal.warranty.field.location")}</dt>
          <dd>{textOrNone(t, item.location_note)}</dd>

          <dt>{t("customerPortal.warranty.field.createdAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.created_at)}</dd>

          <dt>{t("customerPortal.warranty.field.scheduledAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.scheduled_at)}</dd>

          <dt>{t("customerPortal.warranty.field.resolvedAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.resolved_at)}</dd>
        </dl>

        <p className="k">{t("customerPortal.warranty.field.description")}</p>
        {/* Матни ОДДӢ: backend онро бо `PlainTextField` тоза кардааст —
            `dangerouslySetInnerHTML` дар портал МАМНӮЪ аст. */}
        <p className="v">{textOrNone(t, item.description)}</p>

        {item.reject_reason === "" ? null : (
          <>
            <p className="k">{t("customerPortal.warranty.field.rejectReason")}</p>
            <p className="v">{item.reject_reason}</p>
          </>
        )}
      </section>

      {/* --- ҲАРАКАТИ ДАЪВО -------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.warranty.timeline.title")}</h2>
        <ul className="plain-list">
          <li>
            <span className="v">{t("customerPortal.warranty.timeline.created")}</span>
            <span className="k">{dateTimeOrNone(locale, t, item.created_at)}</span>
          </li>
          {item.scheduled_at === null ? null : (
            <li>
              <span className="v">{t("customerPortal.warranty.timeline.scheduled")}</span>
              <span className="k">{dateTimeOrNone(locale, t, item.scheduled_at)}</span>
            </li>
          )}
          {item.resolved_at === null ? null : (
            <li>
              <span className="v">{t("customerPortal.warranty.timeline.resolved")}</span>
              <span className="k">{dateTimeOrNone(locale, t, item.resolved_at)}</span>
            </li>
          )}
        </ul>
        <p className="k">{t("customerPortal.warranty.timeline.hint")}</p>
      </section>

      {/* --- АКСҲО ----------------------------------------------------------- */}
      {/*
        Рӯйхати аксҳои аллакай васлшуда аз сарҳади муштарӣ НАМЕОЯД
        (`request_summary` онро надорад), бинобар ин ин ҷо танҳо ИЛОВА кардан
        мумкин аст. Рақами хаёлии «3 акс» ин ҷо навиштан §42-ро мешикаст.
      */}
      <section className="card">
        <h2>{t("customerPortal.warranty.evidence.title")}</h2>
        {item.is_open ? (
          <>
            <p className="k">{t("customerPortal.warranty.evidence.hint")}</p>
            <div className="field">
              <label htmlFor="warranty-evidence">
                {t("customerPortal.warranty.evidence.add")}
              </label>
              <input
                id="warranty-evidence"
                type="file"
                accept="image/*,application/pdf"
                disabled={uploading}
                onChange={(event) => {
                  const picked = event.target.files?.[0];
                  if (picked !== undefined) void attach(picked);
                }}
              />
            </div>
            {uploading ? (
              <p className="k" role="status">
                {t("customerPortal.warranty.evidence.uploading")}
              </p>
            ) : null}
            {evidenceDone ? (
              <p className="k" role="status">
                {t("customerPortal.warranty.evidence.success")}
              </p>
            ) : null}
            {evidenceErrorKey !== null ? (
              <p className="error" role="alert">
                {t(evidenceErrorKey)}
              </p>
            ) : null}
          </>
        ) : (
          <p className="k">{t("customerPortal.warranty.evidence.unavailable")}</p>
        )}
      </section>
    </>
  );
}
