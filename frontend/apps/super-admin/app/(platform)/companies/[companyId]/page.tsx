"use client";

// Тафсилоти ширкат — шаш бахши §17 + табчаи «Амалиёт» (§18).
//
// *** ЧАРО ТУГМА ТО ПУР ШУДАНИ САБАБ ҒАЙРИФАЪОЛ АСТ ***
// `services_platform._require_reason` сатри холиро бо 422
// (`company_suspension_reason_required`) рад мекунад. Фиристодани чунин
// дархост ду зарар дорад: як «тир»-и throttle-и `platform_suspend`
// (сахттарин ҳадди навиштан) бефоида мехӯрад ва оператор хатои техникӣ
// мебинад, дар ҳоле ки сабаб танҳо майдони холист. Гейт дар ҲАРДУ ҷо аст —
// `disabled` ва санҷиши ошкор пеш аз даъват.
//
// *** 409 ХАТОИ СИСТЕМА НЕСТ ***
// `company_already_suspended` ва `company_not_suspended` маънои онро доранд,
// ки оператори ДИГАР ҳамин корро пештар кард. Матн маҳз ҳаминро мегӯяд ва
// маълумот аз нав хонда мешавад, то экран ҳақиқати ҷориро нишон диҳад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_USAGE_METRICS,
  type PlatformCompanyDetail,
  type PlatformSuspensionAction,
} from "@buildhub/types";
import { IconBack, IconRefresh, IconWarning } from "@buildhub/ui";
import { usePlatformAuth } from "../../../auth";
import { formatBytes, orDash } from "../../../components/platformValue";
import { platformErrorKey } from "../../../errors";
import {
  PlatformPageHeader,
  PlatformStatusPlate,
  PlatformTechnicalId,
} from "../../../features/pageStates";
import { useLocale } from "../../../locale";

const TABS = [
  "overview",
  "subscription",
  "usage",
  "users",
  "security",
  "audit",
  "actions",
] as const;

type Tab = (typeof TABS)[number];

export default function CompanyDetailPage() {
  const { locale, t } = useLocale();
  const { client, hasPlatformPermission } = usePlatformAuth();
  const routeParams = useParams();
  const companyId = String(routeParams.companyId ?? "");

  const [detail, setDetail] = useState<PlatformCompanyDetail | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // --- ҳолати диалоги амалиёт ---
  const [action, setAction] = useState<PlatformSuspensionAction | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionErrorKey, setActionErrorKey] = useState<string | null>(null);
  const [successKey, setSuccessKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorKey(null);
    try {
      setDetail(await client.platform.companies.get(companyId));
    } catch (error) {
      setDetail(null);
      setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, companyId, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitAction = useCallback(async () => {
    if (action === null) return;
    const trimmed = reason.trim();
    // Қулфи дуюм: тугма аллакай `disabled` аст, вале даъвати мустақим
    // (масалан аз тест ё аз клавиатура дар лаҳзаи дигар) низ бояд манъ бошад.
    if (trimmed === "") {
      setActionErrorKey("platform.common.reasonRequired");
      return;
    }
    setActionErrorKey(null);
    setSuccessKey(null);
    setSubmitting(true);
    try {
      if (action === "suspended") {
        await client.platform.companies.suspend(companyId, { reason: trimmed });
        setSuccessKey("platform.company.actions.suspendSuccess");
      } else {
        await client.platform.companies.reactivate(companyId, { reason: trimmed });
        setSuccessKey("platform.company.actions.reactivateSuccess");
      }
      setAction(null);
      setReason("");
      await load();
    } catch (error) {
      setActionErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      // 409 маънои «ҳолат аллакай дигар аст»-ро дорад — экранро бо ҳақиқати
      // сервер ҳамоҳанг мекунем, вагарна оператор тугмаи «мурда»-ро мезад.
      await load();
    } finally {
      setSubmitting(false);
    }
  }, [action, client, companyId, load, locale, reason]);

  if (loading) return <p className="muted">{t("platform.common.loading")}</p>;

  if (errorKey !== null || detail === null) {
    return (
      <section>
        <p className="error" role="alert">
          {t(errorKey ?? "platform.common.error")}
        </p>
        <Link href="/companies" className="page-back">
          <IconBack size={16} />
          {t("platform.common.action.back")}
        </Link>
      </section>
    );
  }

  const canSuspend = hasPlatformPermission("platform.company_suspend");
  const isSuspended = detail.overview.status === "suspended";

  return (
    <section>
      <PlatformPageHeader
        backHref="/companies"
        backLabel={t("platform.common.action.back")}
        title={detail.overview.name}
        badges={
          <PlatformStatusPlate code={detail.overview.status}>
            {platformStatusLabel(locale, "companyStatus", detail.overview.status)}
          </PlatformStatusPlate>
        }
        meta={<code className="tech-id">{detail.overview.slug}</code>}
      />

      <div className="tabs" role="tablist">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            onClick={() => setTab(name)}
          >
            {t(`platform.company.tab.${name}`)}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <dl className="kv">
          <dt>{t("platform.company.field.name")}</dt>
          <dd>{detail.overview.name}</dd>
          <dt>{t("platform.company.field.legalName")}</dt>
          <dd>{orDash(detail.overview.legal_name)}</dd>
          <dt>{t("platform.company.field.slug")}</dt>
          <dd>{detail.overview.slug}</dd>
          <dt>{t("platform.company.field.status")}</dt>
          <dd>
            <PlatformStatusPlate code={detail.overview.status}>
              {platformStatusLabel(locale, "companyStatus", detail.overview.status)}
            </PlatformStatusPlate>
          </dd>
          <dt>{t("platform.company.field.email")}</dt>
          <dd>{orDash(detail.overview.email)}</dd>
          <dt>{t("platform.company.field.phone")}</dt>
          <dd>{orDash(detail.overview.phone)}</dd>
          <dt>{t("platform.company.field.country")}</dt>
          <dd>{orDash(detail.overview.country)}</dd>
          <dt>{t("platform.company.field.baseCurrency")}</dt>
          <dd>{orDash(detail.overview.base_currency)}</dd>
          <dt>{t("platform.company.field.timezone")}</dt>
          <dd>{orDash(detail.overview.timezone)}</dd>
          <dt>{t("platform.company.field.createdAt")}</dt>
          <dd>{formatDateTime(locale, detail.overview.created_at)}</dd>
        </dl>
      ) : null}

      {tab === "subscription" ? (
        <dl className="kv">
          <dt>{t("platform.company.subscription.plan")}</dt>
          <dd>{orDash(detail.subscription.plan_code)}</dd>
          <dt>{t("platform.company.subscription.planName")}</dt>
          <dd>{orDash(detail.subscription.plan_name)}</dd>
          <dt>{t("platform.company.subscription.status")}</dt>
          <dd>
            {detail.subscription.status === "" ? (
              t("platform.companies.noSubscription")
            ) : (
              <PlatformStatusPlate code={detail.subscription.status}>
                {platformStatusLabel(locale, "subscriptionStatus", detail.subscription.status)}
              </PlatformStatusPlate>
            )}
          </dd>
          <dt>{t("platform.company.subscription.startsAt")}</dt>
          <dd>{orDash(formatDateTime(locale, detail.subscription.starts_at))}</dd>
          <dt>{t("platform.company.subscription.endsAt")}</dt>
          <dd>{orDash(formatDateTime(locale, detail.subscription.ends_at))}</dd>
          <dt>{t("platform.company.subscription.trialEndsAt")}</dt>
          <dd>{orDash(formatDateTime(locale, detail.subscription.trial_ends_at))}</dd>
          <dt>{t("platform.company.subscription.cancelAtPeriodEnd")}</dt>
          <dd>
            {detail.subscription.cancel_at_period_end
              ? t("platform.common.yes")
              : t("platform.common.no")}
          </dd>
        </dl>
      ) : null}

      {tab === "usage" ? (
        <div className="cards">
          {PLATFORM_USAGE_METRICS.map((metric) => (
            <div className="card" key={metric}>
              {t(`platform.company.usage.${metric}`)}
              <span className="value">
                {metric === "storage_bytes"
                  ? formatBytes(detail.usage.storage_bytes, t, locale)
                  : detail.usage[metric]}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {tab === "users" ? (
        <>
          <p className="muted">{t("platform.company.users.truncated")}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("platform.company.users.email")}</th>
                  <th>{t("platform.company.users.status")}</th>
                  <th>{t("platform.company.users.memberType")}</th>
                  <th>{t("platform.company.users.jobTitle")}</th>
                  <th>{t("platform.company.users.joinedAt")}</th>
                  <th>{t("platform.common.technicalId")}</th>
                </tr>
              </thead>
              <tbody>
                {detail.users.map((user) => (
                  <tr key={user.id}>
                    <td data-label={t("platform.company.users.email")}>{orDash(user.email)}</td>
                    <td data-label={t("platform.company.users.status")}>{orDash(user.status)}</td>
                    <td data-label={t("platform.company.users.memberType")}>
                      {orDash(user.member_type)}
                    </td>
                    <td data-label={t("platform.company.users.jobTitle")}>
                      {orDash(user.job_title)}
                    </td>
                    <td data-label={t("platform.company.users.joinedAt")}>
                      {orDash(formatDateTime(locale, user.joined_at))}
                    </td>
                    {/*
                      Рамзи корбар — ЯГОНА ҷои система, ки онро дода метавонад.
                      Саҳифаи «Дастаи платформа» маҳз ҳамин қиматро талаб
                      мекунад ва ҳеҷ ҷустуҷӯи глобалии корбар дар backend нест
                      (ниг. сарлавҳаи `members/page.tsx`). Бе ин сутун роҳи
                      гирифтани он танҳо DevTools мебуд.
                    */}
                    <td data-label={t("platform.common.technicalId")}>
                      <PlatformTechnicalId
                        value={user.id}
                        label={t("platform.common.technicalId")}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {tab === "security" ? (
        <>
          <div className="cards">
            <div className="card">
              {t("platform.company.security.membersTotal")}
              <span className="value">{detail.security.members_total}</span>
            </div>
            <div className="card">
              {t("platform.company.security.mfaEnabled")}
              <span className="value">{detail.security.mfa_enabled_users}</span>
            </div>
            <div className="card">
              {t("platform.company.security.activeSessions")}
              <span className="value">{detail.security.active_sessions}</span>
            </div>
          </div>

          <h2>{t("platform.company.security.suspensionHistory")}</h2>
          {detail.security.suspension_history.length === 0 ? (
            <p className="muted">{t("platform.company.security.noHistory")}</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("platform.company.audit.occurredAt")}</th>
                    <th>{t("platform.company.audit.action")}</th>
                    <th>{t("platform.common.reason")}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.security.suspension_history.map((row, index) => (
                    <tr key={`${row.created_at}-${index}`}>
                      <td data-label={t("platform.company.audit.occurredAt")}>
                        {formatDateTime(locale, row.created_at)}
                      </td>
                      <td data-label={t("platform.company.audit.action")}>
                        {platformStatusLabel(locale, "suspensionAction", row.action)}
                      </td>
                      <td data-label={t("platform.common.reason")}>{orDash(row.reason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {tab === "audit" ? (
        <>
          <p className="muted">{t("platform.company.audit.truncated")}</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("platform.company.audit.occurredAt")}</th>
                  <th>{t("platform.company.audit.action")}</th>
                  <th>{t("platform.company.audit.severity")}</th>
                  <th>{t("platform.company.audit.entity")}</th>
                </tr>
              </thead>
              <tbody>
                {detail.audit.map((row, index) => (
                  <tr key={`${row.occurred_at}-${index}`}>
                    <td data-label={t("platform.company.audit.occurredAt")}>
                      {formatDateTime(locale, row.occurred_at)}
                    </td>
                    <td data-label={t("platform.company.audit.action")}>{row.action}</td>
                    <td data-label={t("platform.company.audit.severity")}>
                      <PlatformStatusPlate code={row.severity}>
                        {platformStatusLabel(locale, "auditSeverity", row.severity)}
                      </PlatformStatusPlate>
                    </td>
                    <td data-label={t("platform.company.audit.entity")}>
                      {orDash(row.entity_type)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      {tab === "actions" ? (
        <>
          <h2>{t("platform.company.actions.title")}</h2>
          <p className="notice">{t("platform.company.actions.warning")}</p>

          {!canSuspend ? (
            <p className="muted">{t("platform.errors.platform_access_denied")}</p>
          ) : null}

          <div className="tools">
            <button
              type="button"
              className="danger"
              disabled={!canSuspend || isSuspended}
              onClick={() => {
                setAction("suspended");
                setReason("");
                setActionErrorKey(null);
                setSuccessKey(null);
              }}
            >
              <IconWarning size={16} />
              {t("platform.company.actions.suspend")}
            </button>
            <button
              type="button"
              disabled={!canSuspend || !isSuspended}
              onClick={() => {
                setAction("reactivated");
                setReason("");
                setActionErrorKey(null);
                setSuccessKey(null);
              }}
            >
              <IconRefresh size={16} />
              {t("platform.company.actions.reactivate")}
            </button>
          </div>

          {successKey !== null ? (
            <p className="success" role="status">
              {t(successKey)}
            </p>
          ) : null}

          {action !== null ? (
            <form
              className="form"
              onSubmit={(event) => {
                event.preventDefault();
                void submitAction();
              }}
            >
              <h2>
                {action === "suspended"
                  ? t("platform.company.actions.suspendTitle")
                  : t("platform.company.actions.reactivateTitle")}
              </h2>
              <p className="muted">{t("platform.common.irreversible")}</p>

              <div className="field">
                <label htmlFor="action-reason">
                  {t("platform.common.reason")} ({t("platform.common.required")})
                </label>
                <textarea
                  id="action-reason"
                  rows={3}
                  value={reason}
                  placeholder={t("platform.common.reasonPlaceholder")}
                  onChange={(event) => setReason(event.target.value)}
                />
                <span className="muted">{t("platform.common.reasonRequired")}</span>
              </div>

              {actionErrorKey !== null ? (
                <p className="error" role="alert">
                  {t(actionErrorKey)}
                </p>
              ) : null}

              <div className="tools">
                {/* Тасдиқи боздоштан сурх аст — амали хатарнок бояд аз дур
                    шинохта шавад; барқароркунӣ тугмаи асосии муқаррарист. */}
                <button
                  type="submit"
                  className={action === "suspended" ? "danger" : "primary"}
                  disabled={submitting || reason.trim() === ""}
                >
                  {action === "suspended" ? <IconWarning size={16} /> : null}
                  {submitting
                    ? t("platform.common.saving")
                    : t("platform.common.action.confirm")}
                </button>
                <button type="button" onClick={() => setAction(null)} disabled={submitting}>
                  {t("platform.common.action.cancel")}
                </button>
              </div>
            </form>
          ) : null}

          {/*
            *** ЧАРО РАМЗ ПУРРА ШУД ***
            `shortId()` «391e1015…» медод — қимате, ки на ном аст ва на қобили
            истифода. Ин сатр маҳз БАРОИ нусхабардорӣ вуҷуд дорад (масалан ба
            дархости дастгирӣ ё ба тикет), пас буридани он вазифаи ягонаи онро
            нест мекард.
          */}
          <p className="muted">
            {t("platform.common.technicalId")}:{" "}
            <PlatformTechnicalId
              value={detail.overview.id}
              label={t("platform.common.technicalId")}
            />
          </p>
        </>
      ) : null}
    </section>
  );
}
