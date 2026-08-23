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
// *** ЧАРО ДУ МАЙДОНИ UUID БА ИНТИХОБГАР ИВАЗ ШУДАНД ***
// Ин формаи хатарноктарини консол аст: он токени як корбарро ба дасти корбари
// дигар медиҳад. То ин мавҷ ҳар ду майдони калидии он («Ширкат», «Корбари
// ҳадаф») матни ОЗОД буданд ва оператор бояд ду UUID-и 36-ҳарфаро ДАСТӢ
// мегузошт. Ин на танҳо нороҳат, балки ХАТАРНОК аст: як ҳарфи хато дар
// `target_user` маънои кушодани сессия дар ҳисоби НОДУРУСТ дошт, ва хатои
// сервер («ёфт нашуд») аз хатои оператор («ҳисоби дигарро гирифтам») фарқ
// намекард. Ҳоло ҳар ду рӯйхати ПӮШИДА мебошанд ва рӯйхати корбарон маҳз аз
// ҳамон ширкате меояд, ки интихоб шуд — қимати номумкин умуман ворид намешавад.
//
// *** ЧАРО САҲИФАБАНДӢ ИЛОВА ШУД ***
// `page_size: 50`-и сахт навишташуда сатрҳои 51+-ро хомӯшона мепартофт.
// Дар журнали дастрасии cross-tenant сатри ноаён қобили қабул нест.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { formatDateTime } from "@buildhub/i18n";
import {
  SUPPORT_SESSION_DEFAULT_TTL_MINUTES,
  SUPPORT_SESSION_MAX_TTL_MINUTES,
  type PlatformCompanyUser,
  type SupportSession,
} from "@buildhub/types";
import { IconRefresh, IconWarning } from "@buildhub/ui";
import { usePlatformAuth } from "../../auth";
import { orDash } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import { useCompanyDirectory } from "../../features/companyDirectory";
import {
  PlatformEmptyView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
  PlatformTechnicalId,
} from "../../features/pageStates";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "../../features/urlFilters";
import { useLocale } from "../../locale";

function SupportSessionsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client, me } = usePlatformAuth();
  const { params, page, setParam, goToPage } = useUrlFilters("/support-sessions");
  const directory = useCompanyDirectory();

  const [rows, setRows] = useState<SupportSession[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  /** Вобастагии ОШКОРИ «аз нав хон» — филтрҳо баъди кушодани сессия иваз намешаванд. */
  const [reloadToken, setReloadToken] = useState(0);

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

  /** Корбарони ширкати ИНТИХОБШУДА — манбаи интихобгари «Корбари ҳадаф». */
  const [targetUsers, setTargetUsers] = useState<readonly PlatformCompanyUser[]>([]);
  const [targetUsersLoading, setTargetUsersLoading] = useState(false);

  const liveOnly = optionalFlag(params, "live") === true;

  const filters = useMemo(
    () => ({
      // `live` танҳо ҳангоми `"true"` кор мекунад — ҳамон рафтори
      // `request.query_params.get("live") == "true"`.
      ...(liveOnly ? { live: true as const } : {}),
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [liveOnly, page]
  );

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      setErrorKey(null);
      try {
        const data = await client.platform.supportSessions.list(filters);
        if (cancelled) return;
        setRows(data.results);
        setCount(data.count);
      } catch (error) {
        if (cancelled) return;
        setRows([]);
        setCount(null);
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, filters, locale, reloadToken]);

  /*
    Корбарони ширкати интихобшуда.

    `GET /platform/companies/{id}/` ягона ҷои системаест, ки рӯйхати
    корбарони як ширкатро БЕ tenant-и фаъол медиҳад, ва дарвозаи он
    `platform.company_view` мебошад — ҳамон ҳақе, ки феҳристи ширкатҳо
    талаб мекунад. Дархост танҳо ПАС аз интихоби ширкат меравад: то он лаҳза
    савол маъно надорад ва як дархости бефоидаи cross-tenant мебуд.
  */
  useEffect(() => {
    if (companyId === "") {
      setTargetUsers([]);
      return;
    }
    let cancelled = false;
    const load = async (): Promise<void> => {
      setTargetUsersLoading(true);
      try {
        const detail = await client.platform.companies.get(companyId);
        if (cancelled) return;
        setTargetUsers(detail.users);
      } catch {
        // Хатои ин ҷо формаро НАМЕШИКАНАД: интихобгар холӣ мемонад ва тугмаи
        // фиристодан ҳамоно ғайрифаъол аст, зеро `targetUser` пур намешавад.
        if (cancelled) return;
        setTargetUsers([]);
      } finally {
        if (!cancelled) setTargetUsersLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, companyId]);

  const onSubmit = useCallback(async () => {
    const trimmedReason = reason.trim();
    if (companyId === "" || targetUser === "") {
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
        company: companyId,
        target_user: targetUser,
        reason: trimmedReason,
        consent_ref: consentRef.trim(),
        // ОШКОРО фиристода мешавад — ниг. банди 1-и сарлавҳаи файл.
        read_only: readOnly,
        ttl_minutes: minutes,
      });
      setSuccessKey("platform.support.form.success");
      setReason("");
      setConsentRef("");
      setReloadToken((value) => value + 1);
    } catch (error) {
      setFormErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setSubmitting(false);
    }
  }, [client, companyId, consentRef, locale, readOnly, reason, targetUser, ttl]);

  const endSession = useCallback(
    async (sessionId: string) => {
      setErrorKey(null);
      try {
        await client.platform.supportSessions.end(sessionId, { reason: "manual" });
        setReloadToken((value) => value + 1);
      } catch (error) {
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      }
    },
    [client, locale]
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

  /**
   * Ширкат ҳамчун НОМ, на ҳамчун порчаи UUID.
   *
   * Агар ID дар феҳрист набошад (ширкати бойгонишуда ё феҳристи нопурра),
   * рамзи ПУРРАИ техникӣ чоп мешавад: он ақаллан қобили нусхабардорист,
   * бар хилофи «414d0c50…».
   */
  const companyCell = useCallback(
    (id: string): React.ReactElement => {
      const name = directory.nameOf(id);
      if (name !== null) return <span>{name}</span>;
      return <PlatformTechnicalId value={id} label={t("platform.common.technicalId")} />;
    },
    [directory, t]
  );

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.support.title")}
        subtitle={t("platform.support.subtitle")}
      />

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
          {/*
            Агар феҳрист дастрас нашавад, майдони матнӣ бармегардад: кушодани
            сессия амали ФАВРИИ дастгирист ва набудани рӯйхати ороишӣ набояд
            онро тамоман бозад.
          */}
          {directory.unavailable ? (
            <>
              <input
                id="session-company"
                type="text"
                value={companyId}
                onChange={(event) => setCompanyId(event.target.value.trim())}
              />
              <span className="muted">{t("platform.common.company.directoryUnavailable")}</span>
            </>
          ) : (
            <select
              id="session-company"
              value={companyId}
              disabled={directory.loading}
              onChange={(event) => {
                setCompanyId(event.target.value);
                // Корбари ҳадаф ба ширкати ПЕШИНА тааллуқ дошт — нигоҳ доштани
                // он маънои фиристодани ҷуфти номумкинро медошт.
                setTargetUser("");
              }}
            >
              <option value="">{t("platform.common.company.select")}</option>
              {directory.companies.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="field">
          <label htmlFor="session-target">{t("platform.support.form.targetUser")}</label>
          {directory.unavailable ? (
            <input
              id="session-target"
              type="text"
              value={targetUser}
              onChange={(event) => setTargetUser(event.target.value.trim())}
            />
          ) : (
            <select
              id="session-target"
              value={targetUser}
              disabled={companyId === "" || targetUsersLoading}
              onChange={(event) => setTargetUser(event.target.value)}
            >
              <option value="">{t("platform.support.form.targetUserSelect")}</option>
              {targetUsers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.email === "" ? user.id : user.email}
                </option>
              ))}
            </select>
          )}
          <span className="muted">
            {companyId !== "" && !targetUsersLoading && targetUsers.length === 0
              ? t("platform.support.form.targetUserEmpty")
              : t("platform.support.form.targetUserHint")}
          </span>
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

        <button type="submit" className="primary" disabled={submitting || reason.trim() === ""}>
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
            onChange={(event) => setParam("live", event.target.checked ? "true" : "")}
          />
        </div>
        <button type="button" onClick={() => setReloadToken((value) => value + 1)}>
          <IconRefresh size={16} />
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
        <PlatformEmptyView filtered={liveOnly} t={t} />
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
                  <td data-label={t("platform.support.column.createdAt")}>
                    {formatDateTime(locale, row.created_at)}
                  </td>
                  <td data-label={t("platform.support.column.company")}>
                    {companyCell(row.company_id)}
                  </td>
                  {/*
                    Оператор ва корбари ҳадаф ба ном табдил дода НАМЕШАВАНД:
                    ҳарду корбаранд ва ҳеҷ феҳристи глобалии корбар дар backend
                    вуҷуд надорад (`/memberships/` дар доираи як tenant аст).
                    Ба ҷои порчаи бефоидаи «78ea42d4…» рамзи ПУРРА чоп мешавад —
                    оператор метавонад онро нусхабардорӣ карда, дар саҳифаи
                    ширкат ҷустуҷӯ кунад.
                  */}
                  <td data-label={t("platform.support.column.actor")}>
                    <PlatformTechnicalId
                      value={row.actor_id}
                      label={t("platform.common.technicalId")}
                    />
                  </td>
                  <td data-label={t("platform.support.column.targetUser")}>
                    <PlatformTechnicalId
                      value={row.target_user_id}
                      label={t("platform.common.technicalId")}
                    />
                  </td>
                  <td data-label={t("platform.support.column.reason")}>{orDash(row.reason)}</td>
                  <td data-label={t("platform.support.column.mode")}>
                    {row.read_only
                      ? t("platform.support.mode.readOnly")
                      : t("platform.support.mode.readWrite")}
                  </td>
                  <td data-label={t("platform.support.column.expiresAt")}>
                    {formatDateTime(locale, row.expires_at)}
                  </td>
                  <td data-label={t("platform.support.column.state")}>
                    <PlatformStatusPlate code={row.is_live ? "active" : "expired"}>
                      {stateLabel(row)}
                    </PlatformStatusPlate>
                  </td>
                  <td data-label={t("platform.common.action.close")}>
                    {/* Қатъи сессияи дастгирӣ — амали хатарнок, сурх. */}
                    <button
                      type="button"
                      className="danger"
                      disabled={!row.is_live || !canEnd(row)}
                      title={canEnd(row) ? undefined : t("platform.support.action.endDenied")}
                      onClick={() => void endSession(row.id)}
                    >
                      <IconWarning size={16} />
                      {t("platform.support.action.end")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <PlatformPager
        page={page}
        count={count}
        pageSize={PLATFORM_PAGE_SIZE}
        onGo={goToPage}
        t={t}
      />
    </section>
  );
}

export default function SupportSessionsPage(): React.ReactElement {
  // `useSearchParams()` ҳатман дар дохили `Suspense` — вагарна `next build`
  // меафтад ва `tsc` инро НАМЕБИНАД (дарси Phase 8/9).
  return (
    <Suspense fallback={null}>
      <SupportSessionsView />
    </Suspense>
  );
}
