"use client";

// «Қабули квартира» — рӯйхати равандҳои супоридани харидор (Phase 9.8).
//
// *** ЧАРО ОМОДАГӢ ҶУМЛА АСТ, НА РӮЙХАТИ КОДҲО ***
// Backend ба сарҳади муштарӣ ТАНҲО `readiness` (ҳа/не) ва `blockers_count`
// медиҳад. Матни blocker барои КОРМАНД навишта шудааст ва метавонад
// ҷузъиёти дохилӣ дошта бошад («нуқси кушода: 3»), бинобар ин он умуман
// намеояд. Экран ҳамин ду қиматро ба ҷумлаи фаҳмо табдил медиҳад: «ҳама
// чиз омода аст» ё «ҳанӯз чанд шарт иҷро нашудааст» + шумора.
//
// *** ҲОЛАТИ ХОМ ҲЕҶ ГОҲ ДАР DOM НЕСТ ***
// `ready_for_acceptance`, `inspection_in_progress`, `awaiting_resolution` —
// истилоҳи раванди дохилианд. `enumText` онҳоро ба ҷумла табдил медиҳад ва
// агар тарҷума набошад, «маълумот нест» менависад, на худи кодро (§96).
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { CustomerHandoverListItem } from "@buildhub/types";
import { useCustomerAuth } from "../../auth";
import { PortalBadge } from "../../components/PortalBadge";
import {
  dateTimeOrNone,
  enumText,
  handoverTone,
  textOrNone,
} from "../../components/portalValue";
import { portalErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function HandoverPage() {
  const { locale, t } = useLocale();
  const { client } = useCustomerAuth();

  const [items, setItems] = useState<CustomerHandoverListItem[] | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setErrorKey(null);
    try {
      const page = await client.customerPortal.handover.list();
      setItems(page.results);
    } catch (error) {
      setItems(null);
      setErrorKey(portalErrorKey(locale, error, "customerPortal.handover.error"));
    }
  }, [client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <section>
        <h1>{t("customerPortal.handover.title")}</h1>
        <p className="muted">{t("customerPortal.handover.subtitle")}</p>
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
          <p className="k">{t("customerPortal.handover.empty")}</p>
        </section>
      ) : (
        <ul className="card-list">
          {items.map((item) => (
            <li key={item.id} className="card">
              <div className="card-head">
                <h2>
                  {`${t("customerPortal.properties.field.unit")} ${textOrNone(
                    t,
                    item.unit_number
                  )}`}
                </h2>
                <PortalBadge
                  tone={handoverTone(item.status)}
                  label={enumText(locale, t, "customerPortal.handover.status.", item.status)}
                />
              </div>

              {/* --- ОМОДАГӢ: ҷумла + шумораи шартҳои кушода -------------- */}
              <p className="k">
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

              {/* --- ВОХӮРӢ ------------------------------------------------ */}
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

              <dl className="pairs">
                <dt>{t("customerPortal.handover.field.number")}</dt>
                <dd>{textOrNone(t, item.handover_number)}</dd>

                <dt>{t("customerPortal.handover.field.project")}</dt>
                <dd>{textOrNone(t, item.project_name)}</dd>

                <dt>{t("customerPortal.handover.field.acceptedAt")}</dt>
                <dd>{dateTimeOrNone(locale, t, item.accepted_at)}</dd>
              </dl>

              <Link className="row-link" href={`/handover/${item.id}`}>
                {t("customerPortal.handover.open")}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="card">
        <h2>{t("customerPortal.warranty.title")}</h2>
        <p className="k">{t("customerPortal.warranty.subtitle")}</p>
        <Link className="row-link" href="/warranty">
          {t("customerPortal.warranty.title")}
        </Link>
      </section>
    </>
  );
}
