"use client";

// Сессияҳои дастгирӣ (§19) — рӯйхат + кушодани сессияи нав.
//
// *** СЕ ҚАРОРИ ОШКОР ***
// 1. `read_only` ПЕШФАРЗ ФАЪОЛ аст ва ошкоро фиристода мешавад. Пешфарзи
//    сервер низ `True` аст, вале такя ба пешфарзи ноаён барои майдоне, ки
//    «хондан ё навиштан дар ҳисоби бегона»-ро ҳал мекунад, қобили қабул
//    нест: ҳар дархост бояд нияти худро ОШКОРО гӯяд.
// 2. TTL > 60 умуман ФИРИСТОДА НАМЕШАВАД. `createPlatformSupportSessionsApi`
//    онро пеш аз шабака бо `SupportSessionTtlRangeError` рад мекунад, ва ин
//    ҷо `max` -и майдон низ ҳамон ҳадро мегузорад. Сабаб: дархости кушодани
//    сессия дар scope-и `platform_impersonate` меравад — сахттарин throttle-и
//    система, ва як дархости пешакӣ маҳкум оператороро дар лаҳзаи зарурӣ бе
//    имконият мемонад.
// 3. Огоҳии «сессия сабт мешавад» ҲАМЕША дар DOM аст, на танҳо дар диалог.
//    Он қисми модели амниятист: оператор бояд пеш аз ҳар зарба бидонад, ки
//    амали ӯ ном ва мӯҳлат дорад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@buildhub/i18n";
import {
  SUPPORT_SESSION_DEFAULT_TTL_MINUTES,
  SUPPORT_SESSION_MAX_TTL_MINUTES,
  type SupportSession,
} from "@buildhub/types";
import { usePlatformAuth } from "../../auth";
import { orDash, shortId } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import { useLocale } from "../../locale";

export default function SupportSessionsPage() {
  const { locale, t } = useLocale();
  const { client, me } = usePlatformAuth();

  const [rows, setRows] = useState<SupportSession[]>([]);
  const [liveOnly, setLiveOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // --- форма ---
  const [companyId, setCompanyId] = useState("");
  const [targetUser, setTargetUser] = useState("");
  const [reason, setReason] = useState("");
  const [consentRef, setConsentRef] = useState("");
  const [readOnly, setReadOnly] = useState(true);
  const [ttl, setTtl] = useState(String(SUPPORT_SESSION_DEFAULT_TTL_MINUTES));
  const [submitting, setSubmitting] = useState(false);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  const [successKey, setSuccessKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorKey(null);
    try {
      const data = await client.platform.supportSessions.list(
        liveOnly ? { live: true, page_size: 50 } : { page_size: 50 }
      );
      setRows(data.results);
    } catch (error) {
      setRows([]);
      setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, liveOnly, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const onSubmit = useCallback(async () => {
    const trimmedReason = reason.trim();
    if (companyId.trim() === "" || targetUser.trim() === "") {
      setFormErrorKey("platform.errors.validation_error");
      return;
    }
    if (trimmedReason === "") {
      setFormErrorKey("platform.errors.support_session_reason_required");
      return;
    }
    const minutes = Number(ttl);
    // Гейти маҳаллӣ: қимати берун аз ҳудуд умуман фиристода намешавад.
    if (!Number.isInteger(minutes) || minutes <= 0 || minutes > SUPPORT_SESSION_MAX_TTL_MINUTES) {
      setFormErrorKey("platform.errors.support_session_ttl_invalid");
      return;
    }

    setFormErrorKey(null);
    setSuccessKey(null);
    setSubmitting(true);
    try {
      await client.platform.supportSessions.create({
        company: companyId.trim(),
        target_user: targetUser.trim(),
        reason: trimmedReason,
        consent_ref: consentRef.trim(),
        // ОШКОРО фиристода мешавад — ниг. банди 1-и сарлавҳаи файл.
        read_only: readOnly,
        ttl_minutes: minutes,
      });
      setSuccessKey("platform.support.form.success");
      setReason("");
      setConsentRef("");
      await load();
    } catch (error) {
      setFormErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setSubmitting(false);
    }
  }, [client, companyId, consentRef, load, locale, readOnly, reason, targetUser, ttl]);

  const endSession = useCallback(
    async (sessionId: string) => {
      setErrorKey(null);
      try {
        await client.platform.supportSessions.end(sessionId, { reason: "manual" });
        await load();
      } catch (error) {
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      }
    },
    [client, load, locale]
  );

  /*
    Кӣ тугмаи «бастан»-ро мебинад.

    Сервер аз ин мавҷ ҷудо мекунад: сессияро СОҲИБИ он (`actor`) ё
    `super_admin` мебандад. Танҳо `platform.impersonate` доштан кофӣ нест —
    вагарна ҳар оператор метавонист кори ҳамкори худро дар мобайн бибуррад.
    Ин ҷо ҳамон қоида ОЙИНА мешавад: дарвозаи ҳақиқӣ сервер аст ва рад кардани
    ӯ ҳамоно ҳамчун паёми фаҳмо нишон дода мешавад.
  */
  const canEnd = (row: SupportSession): boolean => {
    if (me === null) return false;
    return row.actor_id === me.user.id || me.role === "super_admin";
  };

  const stateLabel = (row: SupportSession): string => {
    if (row.is_live) return t("platform.support.state.live");
    if (row.revoked_at !== null) return t("platform.support.state.ended");
    return t("platform.support.state.expired");
  };

  return (
    <section>
      <h1>{t("platform.support.title")}</h1>
      <p className="muted">{t("platform.support.subtitle")}</p>

      {/* Огоҳии ДОИМӢ — ҳеҷ гоҳ пӯшида намешавад. */}
      <p className="notice" role="note">
        {t("platform.support.notice")}
      </p>
      <p className="notice" role="note">
        {t("platform.support.readOnlyNotice")}
      </p>

      {/*
        `noValidate` ҚАСДАН: майдони `ttl` `max={60}` дорад ва бе ин байрақ
        браузер (ва jsdom) фиристодани форма-ро УМУМАН бозмедорад ва ба ҷои он
        ҳубобчаи хабари ХУДРО нишон медиҳад. Он хабар аз забони БРАУЗЕР меояд,
        на аз луғати мо — оператори тоҷикзабон матни англисиро медид ва §127
        вайрон мешуд. Бо `noValidate` санҷиш ба коди мо мегузарад ва ҳамон
        матнеро медиҳад, ки backend бо `support_session_ttl_invalid` медиҳад.
        Атрибутҳои `min`/`max` мемонанд: онҳо ба spinner ва ба технологияи
        ёрирасон ҳудуди воқеиро мегӯянд.
      */}
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmit();
        }}
      >
        <h2>{t("platform.support.form.title")}</h2>

        <div className="field">
          <label htmlFor="session-company">{t("platform.support.form.company")}</label>
          <input
            id="session-company"
            type="text"
            value={companyId}
            onChange={(event) => setCompanyId(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="session-target">{t("platform.support.form.targetUser")}</label>
          <input
            id="session-target"
            type="text"
            value={targetUser}
            onChange={(event) => setTargetUser(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="session-reason">
            {t("platform.support.form.reason")} ({t("platform.common.required")})
          </label>
          <textarea
            id="session-reason"
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <span className="muted">{t("platform.support.form.reasonHint")}</span>
        </div>

        <div className="field">
          <label htmlFor="session-consent">{t("platform.support.form.consentRef")}</label>
          <input
            id="session-consent"
            type="text"
            value={consentRef}
            onChange={(event) => setConsentRef(event.target.value)}
          />
          <span className="muted">{t("platform.support.form.consentRefHint")}</span>
        </div>

        <div className="field">
          <label htmlFor="session-readonly">{t("platform.support.form.readOnly")}</label>
          <input
            id="session-readonly"
            type="checkbox"
            checked={readOnly}
            onChange={(event) => setReadOnly(event.target.checked)}
          />
        </div>

        <div className="field">
          <label htmlFor="session-ttl">{t("platform.support.form.ttl")}</label>
          <input
            id="session-ttl"
            type="number"
            min={1}
            max={SUPPORT_SESSION_MAX_TTL_MINUTES}
            value={ttl}
            onChange={(event) => setTtl(event.target.value)}
          />
          <span className="muted">{t("platform.support.form.ttlHint")}</span>
        </div>

        {formErrorKey !== null ? (
          <p className="error" role="alert">
            {t(formErrorKey)}
          </p>
        ) : null}
        {successKey !== null ? (
          <p className="success" role="status">
            {t(successKey)}
          </p>
        ) : null}

        <button
          type="submit"
          className="primary"
          disabled={submitting || reason.trim() === ""}
        >
          {submitting
            ? t("platform.support.form.submitting")
            : t("platform.support.form.submit")}
        </button>
      </form>

      <div className="filters">
        <div className="field">
          <label htmlFor="session-live">{t("platform.support.filter.liveOnly")}</label>
          <input
            id="session-live"
            type="checkbox"
            checked={liveOnly}
            onChange={(event) => setLiveOnly(event.target.checked)}
          />
        </div>
        <button type="button" onClick={() => void load()}>
          {t("platform.common.action.refresh")}
        </button>
      </div>

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {!loading && rows.length === 0 && errorKey === null ? (
        <p className="muted">{t("platform.common.empty")}</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.support.column.createdAt")}</th>
                <th>{t("platform.support.column.company")}</th>
                <th>{t("platform.support.column.actor")}</th>
                <th>{t("platform.support.column.targetUser")}</th>
                <th>{t("platform.support.column.reason")}</th>
                <th>{t("platform.support.column.mode")}</th>
                <th>{t("platform.support.column.expiresAt")}</th>
                <th>{t("platform.support.column.state")}</th>
                <th>{t("platform.common.action.close")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{formatDateTime(locale, row.created_at)}</td>
                  <td title={row.company_id}>{shortId(row.company_id)}</td>
                  <td title={row.actor_id}>{shortId(row.actor_id)}</td>
                  <td title={row.target_user_id}>{shortId(row.target_user_id)}</td>
                  <td>{orDash(row.reason)}</td>
                  <td>
                    {row.read_only
                      ? t("platform.support.mode.readOnly")
                      : t("platform.support.mode.readWrite")}
                  </td>
                  <td>{formatDateTime(locale, row.expires_at)}</td>
                  <td>{stateLabel(row)}</td>
                  <td>
                    <button
                      type="button"
                      disabled={!row.is_live || !canEnd(row)}
                      title={canEnd(row) ? undefined : t("platform.support.action.endDenied")}
                      onClick={() => void endSession(row.id)}
                    >
                      {t("platform.support.action.end")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
