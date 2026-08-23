"use client";

// Тафсилоти қабули квартира ва тугмаи «Қабул мекунам» (Phase 9.8).
//
// *** ҚАБУЛ ҚАРОРИ ҲУҚУҚИСТ — БИНОБАР ИН ДИАЛОГИ ТАСДИҚ ***
// Як клики тасодуфӣ дар телефон набояд санади қабулро имзо кунад. Тугма
// диалогро мекушояд, диалог ошкоро мегӯяд, ки амал бекор карда намешавад,
// ва танҳо тугмаи дуюм дархостро мефиристад.
//
// *** 409 ХАТОИ СИСТЕМА НЕСТ ***
// Дархости дуюм ду роҳ дорад: ё `customer_handover_already_accepted` (ҳамон
// тараф аллакай қабул кардааст), ё `stale_version`/`customer_stale_version`
// (сатр дар ин фосила нав шуд, зеро ҳар қабул `row_version`-ро мебардорад).
// Барои харидор ҳар СЕ як маъно доранд: «шумо аллакай қабул кардаед». Пас аз
// он саҳифа маълумотро аз нав мехонад ва ҳолати ВОҚЕиро нишон медиҳад.
//
// *** НУҚСҲО ПРОЕКСИЯИ БЕХАТАРАНД ***
// Backend `construction_defect`, масъул ва ёддошти дохилиро намедиҳад — тип
// низ онҳоро надорад. Ин ҷо ҳеҷ филтри иловагӣ лозим нест.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiClientError } from "@buildhub/api-client";
import type { CustomerHandoverDetail } from "@buildhub/types";
import { IconBack } from "@buildhub/ui";
import { useCustomerAuth } from "../../../auth";
import { PortalBadge } from "../../../components/PortalBadge";
import {
  dateTimeOrNone,
  enumText,
  handoverTone,
  textOrNone,
} from "../../../components/portalValue";
import { portalErrorKey } from "../../../errors";
import { useLocale } from "../../../locale";

/**
 * Кодҳои 409, ки барои ХАРИДОР ЯК маъно доранд: «аллакай қабул кардаед».
 *
 * `stale_version` ин ҷо қасдан аст: ҳар қабул `row_version`-ро мебардорад,
 * бинобар ин клики дуюм бо версияи кӯҳна маҳз ҳамин кодро мегирад — ва он
 * барои харидор ҳамон ҳодиса аст, на хатои дигар.
 */
const ALREADY_ACCEPTED_CODES = [
  "customer_handover_already_accepted",
  "customer_stale_version",
  "stale_version",
];

export default function HandoverDetailPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();
  const params = useParams();

  const raw = params.handoverId;
  const handoverId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const [item, setItem] = useState<CustomerHandoverDetail | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [acceptErrorKey, setAcceptErrorKey] = useState<string | null>(null);
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (handoverId === "") return;
    setErrorKey(null);
    try {
      setItem(await client.customerPortal.handover.get(handoverId));
    } catch (error) {
      setItem(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.handover.detail.error"));
    }
  }, [client, handoverId, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const accept = async (): Promise<void> => {
    if (item === null) return;
    setAcceptErrorKey(null);
    setBusy(true);
    try {
      const updated = await client.customerPortal.handover.accept(
        item.id,
        { note: note.trim() },
        item.row_version
      );
      setItem(updated);
      setConfirming(false);
      setAcceptedKey("customerPortal.handover.accept.success");
    } catch (error) {
      // 409-и такрорӣ — ҳамчун «аллакай қабул кардаед», на хатои техникӣ.
      if (
        error instanceof ApiClientError &&
        ALREADY_ACCEPTED_CODES.includes(error.code)
      ) {
        setConfirming(false);
        setAcceptedKey("customerPortal.handover.accept.already");
        // Ҳолати ВОҚЕиро аз сервер мегирем — то экран ҳақиқатро нишон диҳад.
        await load();
      } else {
        setAcceptErrorKey(
          portalErrorKey(locale, error, "customerPortal.handover.accept.error.failed")
        );
      }
    } finally {
      setBusy(false);
    }
  };

  if (errorKey !== null) {
    return (
      <section className="card">
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
        <Link className="row-link row-link--back" href="/handover">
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

  // Тугма ТАНҲО вақте фаъол аст, ки backend воқеан қабулро мепазирад:
  // ҳолати `ready_for_acceptance` ва ҳанӯз имзои худи харидор нест.
  const canAccept = item.status === "ready_for_acceptance" && !item.accepted_by_customer;

  return (
    <>
      <section>
        <Link className="row-link row-link--back" href="/handover">
          <IconBack size={18} />
          {t("customerPortal.common.action.back")}
        </Link>
        <h1>{t("customerPortal.handover.detail.title")}</h1>
        <p className="muted">
          {`${t("customerPortal.properties.field.unit")} ${textOrNone(t, item.unit_number)}`}
        </p>
        <p>
          <PortalBadge
            tone={handoverTone(item.status)}
            label={enumText(locale, t, "customerPortal.handover.status.", item.status)}
          />
        </p>
      </section>

      {/* --- ОМОДАГӢ ------------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.handover.readiness.title")}</h2>
        <p className="v">
          {item.readiness
            ? t("customerPortal.handover.readiness.ready")
            : t("customerPortal.handover.readiness.notReady")}
        </p>
        {item.readiness || item.blockers_count === 0 ? null : (
          <p className="k">
            {`${t("customerPortal.handover.readiness.blockers")}: ${item.blockers_count}`}
          </p>
        )}
        {item.readiness ? null : (
          <p className="k">{t("customerPortal.handover.readiness.hint")}</p>
        )}

        <dl className="pairs">
          <dt>{t("customerPortal.handover.field.number")}</dt>
          <dd>{textOrNone(t, item.handover_number)}</dd>

          <dt>{t("customerPortal.handover.field.project")}</dt>
          <dd>{textOrNone(t, item.project_name)}</dd>

          <dt>{t("customerPortal.handover.field.createdAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.created_at)}</dd>

          <dt>{t("customerPortal.handover.field.acceptedAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.accepted_at)}</dd>

          <dt>{t("customerPortal.handover.field.completedAt")}</dt>
          <dd>{dateTimeOrNone(locale, t, item.completed_at)}</dd>
        </dl>
      </section>

      {/* --- ВОХӮРӢ --------------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.handover.appointment.title")}</h2>
        {item.appointment === null ? (
          <p className="k">{t("customerPortal.handover.appointment.none")}</p>
        ) : (
          <dl className="pairs">
            <dt>{t("customerPortal.handover.appointment.date")}</dt>
            <dd>{dateTimeOrNone(locale, t, item.appointment.scheduled_at)}</dd>

            <dt>{t("customerPortal.handover.appointment.location")}</dt>
            <dd>{textOrNone(t, item.appointment.location)}</dd>

            <dt>{t("customerPortal.handover.appointment.status")}</dt>
            <dd>
              {enumText(
                locale,
                t,
                "customerPortal.handover.appointmentStatus.",
                item.appointment.status
              )}
            </dd>
          </dl>
        )}
      </section>

      {/* --- РӮЙХАТИ САНҶИШ -------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.handover.checklist.title")}</h2>
        {item.checklist.length === 0 ? (
          <p className="k">{t("customerPortal.handover.checklist.empty")}</p>
        ) : (
          <ul className="plain-list">
            {item.checklist.map((row) => (
              <li key={row.id}>
                <span className="v">{textOrNone(t, row.title)}</span>
                <span className="k">
                  {enumText(locale, t, "customerPortal.handover.result.", row.result)}
                </span>
                {row.reading_value === "" ? null : (
                  <span className="k">
                    {`${t("customerPortal.handover.checklist.reading")}: ${row.reading_value}`}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* --- НУҚСҲО ---------------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.handover.defects.title")}</h2>
        {item.defects.length === 0 ? (
          <p className="k">{t("customerPortal.handover.defects.empty")}</p>
        ) : (
          <ul className="plain-list">
            {item.defects.map((row) => (
              <li key={row.id}>
                <span className="v">{textOrNone(t, row.title)}</span>
                {row.description === "" ? null : <span className="k">{row.description}</span>}
                <span className="k">
                  {row.is_open
                    ? t("customerPortal.handover.defects.open")
                    : t("customerPortal.handover.defects.closed")}
                </span>
                <span className="k">
                  {`${t("customerPortal.handover.defects.reportedBy")}: ${enumText(
                    locale,
                    t,
                    "customerPortal.handover.reporter.",
                    row.reported_by_kind
                  )}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* --- ҲУҶҶАТҲО -------------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.handover.documents.title")}</h2>
        {item.documents.length === 0 ? (
          <p className="k">{t("customerPortal.handover.documents.empty")}</p>
        ) : (
          <>
            <ul className="plain-list">
              {item.documents.map((row) => (
                <li key={row.id}>
                  <span className="v">{textOrNone(t, row.title)}</span>
                  <span className="k">
                    {enumText(
                      locale,
                      t,
                      "customerPortal.handover.documentType.",
                      row.document_type
                    )}
                  </span>
                  <span className="k">{dateTimeOrNone(locale, t, row.created_at)}</span>
                </li>
              ))}
            </ul>
            {/*
              Боргирӣ дар ҳамин ҷо НЕСТ: сарҳади муштарӣ барои санади
              супоридан `download/` надорад ва файлҳо аз бахши умумии
              «Ҳуҷҷатҳо» гирифта мешаванд.
            */}
            <p className="k">{t("customerPortal.handover.documents.hint")}</p>
            <Link className="row-link" href="/documents">
              {t("customerPortal.documents.title")}
            </Link>
          </>
        )}
      </section>

      {/* --- ҚАБУЛ ----------------------------------------------------------- */}
      <section className="card">
        <h2>{t("customerPortal.handover.accept.title")}</h2>

        <p className="k">
          {item.accepted_by_customer
            ? t("customerPortal.handover.accepted.customer")
            : t("customerPortal.handover.accept.hint")}
        </p>
        {item.accepted_by_staff ? (
          <p className="k">{t("customerPortal.handover.accepted.staff")}</p>
        ) : null}

        {acceptedKey !== null ? (
          <p className="ok" role="status">
            {t(acceptedKey)}
          </p>
        ) : null}

        {item.accepted_by_customer ? null : !canAccept ? (
          <p className="k">{t("customerPortal.handover.accept.unavailable")}</p>
        ) : confirming ? (
          <div className="form-block">
            <div className="field">
              <label htmlFor="handover-note">{t("customerPortal.handover.accept.note")}</label>
              <textarea
                id="handover-note"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>

            {acceptErrorKey !== null ? (
              <p className="error" role="alert">
                {t(acceptErrorKey)}
              </p>
            ) : null}

            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => {
                void accept();
              }}
            >
              {busy
                ? t("customerPortal.handover.accept.submitting")
                : t("customerPortal.handover.accept.confirm")}
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
              {t("customerPortal.handover.accept.cancel")}
            </button>
          </div>
        ) : (
          <button type="button" className="primary" onClick={() => setConfirming(true)}>
            {t("customerPortal.handover.accept.action")}
          </button>
        )}
      </section>
    </>
  );
}
