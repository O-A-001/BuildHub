"use client";

// Обунаҳои платформа (§21) — рӯйхат + СЕ мутатсия (Phase 17.2).
//
// *** ЭЗОҲИ КӮҲНАИ «ҲЕҶ ТУГМАИ МУТАТСИЯ НЕСТ» БАРТАРАФ ШУД ***
// То ин мавҷ ин ҷо навишта шуда буд: «дар `apps/platform_admin/urls.py` ҳеҷ
// `change-plan/`, `cancel/` ё `reactivate/` вуҷуд НАДОРАД… тугмае, ки ҳатман
// 404/405 мегирад, аз набудани тугма БАДТАР аст». Далел дуруст буд, вале
// хулосаи амалӣ не: «Кушодани ширкат» ҳеҷ ҷо намебурд, зеро сарҳади tenant-ӣ
// `request.company` мехоҳад ва оператори платформа узви ҳеҷ ширкат нест.
// Ҳоло ҳар се роҳ дар backend ҲАСТ (`services_billing_ops`) ва тугмаҳо ба
// сарҳади ВОҚЕӢ мезананд.
//
// *** ЧАРО ҲЕҶ ТУГМА АЗ РӮИ ҲОЛАТ ХОМӮШ НАМЕШАВАД ***
// Матритсаи «кадом амал имконпазир аст» дар мизоҷ ТАХМИН НАМЕШАВАД: онро
// `services_subscription` бо инвариантҳои худ ҳал мекунад (масалан
// `reactivate` танҳо барои обунаи бекоршуда ё «дар охири давра» маъно
// дорад). Нусхаи он дар frontend рӯзе аз аслаш ҷудо мешуд ва ё тугмаи
// зинда хомӯш мемонд, ё тугмаи мурда фаъол. Хатои сервер бо матни фаҳмо
// нишон дода мешавад — ҳамин ҳақиқати ЯГОНА аст.
//
// *** `expected_version` АЗ ҲАМОН САТР МЕОЯД ***
// `row.row_version`-и рӯйхат. 409 `saas_stale_version` маънои «касе пеш аз
// шумо ҳамин сатрро иваз кард»-ро дорад ва ягона ҷавоби дуруст навсозии
// саҳифа мебошад — маҳз ҳаминро матн мегӯяд.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_SUBSCRIPTION_STATUSES,
  type PlatformSubscriptionFilters,
  type PlatformSubscriptionRow,
} from "@buildhub/types";
import { IconWarning } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { orDash } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import { PlatformDialog } from "./PlatformDialog";
import {
  PlatformErrorView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
} from "./pageStates";
import { isStaleVersion, usePlatformMutation } from "./platformMutation";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "./urlFilters";

/** Кадом диалог кушода аст — ҳамеша барои ЯК сатр. */
type DialogKind = "changePlan" | "cancel" | "reactivate";

interface OpenDialog {
  kind: DialogKind;
  row: PlatformSubscriptionRow;
}

export function SubscriptionsView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } =
    useUrlFilters("/subscriptions");

  const [rows, setRows] = useState<PlatformSubscriptionRow[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [planCode, setPlanCode] = useState("");
  const [reason, setReason] = useState("");
  const [force, setForce] = useState(false);
  const [atPeriodEnd, setAtPeriodEnd] = useState(true);
  const mutation = usePlatformMutation(locale, "platform.common.error");

  const filters = useMemo<PlatformSubscriptionFilters>(
    () => ({
      status: (params.get("status") ??
        "") as PlatformSubscriptionFilters["status"],
      plan_code: params.get("plan_code") ?? "",
      trial: optionalFlag(params, "trial"),
      past_due: optionalFlag(params, "past_due"),
      search: params.get("q") ?? "",
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [page, params],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await client.platform.billing.subscriptions(filters);
      setRows(data.results);
      setCount(data.count);
    } catch (caught) {
      setRows([]);
      setCount(null);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, filters, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDialog = useCallback(
    (kind: DialogKind, row: PlatformSubscriptionRow) => {
      mutation.reset();
      // Ҳар кушодан майдонҳоро аз нав мегузорад: қимати кӯҳна аз сатри
      // ДИГАР меомад ва оператор онро надида тасдиқ мекард.
      setPlanCode(kind === "changePlan" ? row.plan_code : "");
      setReason("");
      setForce(false);
      setAtPeriodEnd(true);
      setDialog({ kind, row });
    },
    [mutation],
  );

  const submit = useCallback(async () => {
    if (dialog === null) return;
    const { kind, row } = dialog;
    const ok = await mutation.run(async () => {
      if (kind === "changePlan") {
        return client.platform.billing.changePlan(row.id, {
          plan_code: planCode.trim(),
          // Версия аз ҲАМИН сатр — ҳеҷ «охирин»-и хаёлӣ.
          expected_version: row.row_version,
          force,
          reason: reason.trim(),
        });
      }
      if (kind === "cancel") {
        return client.platform.billing.cancelSubscription(row.id, {
          // ОШКОРО фиристода мешавад: майдони фаромӯшшуда набояд ҳеҷ гоҳ
          // маънои «фавран хомӯш кун»-ро гирад.
          at_period_end: atPeriodEnd,
          reason: reason.trim(),
        });
      }
      return client.platform.billing.reactivateSubscription(row.id, {
        reason: reason.trim(),
      });
    }, "platform.subscriptions.done");

    if (ok) {
      setDialog(null);
      await load();
    }
  }, [atPeriodEnd, client, dialog, force, load, mutation, planCode, reason]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.subscriptions.title")}
        subtitle={t("platform.subscriptions.subtitle")}
      />
      <p className="notice">{t("platform.billing.mutationNotice")}</p>
      <p className="muted">{t("platform.billing.serverDecides")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="subs-search">
            {t("platform.subscriptions.searchLabel")}
          </label>
          <input
            id="subs-search"
            type="search"
            placeholder={t("platform.subscriptions.searchPlaceholder")}
            defaultValue={params.get("q") ?? ""}
            key={query}
            onBlur={(event) => setParam("q", event.target.value.trim())}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                setParam("q", event.currentTarget.value.trim());
              }
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="subs-status">
            {t("platform.subscriptions.filter.status")}
          </label>
          <select
            id="subs-status"
            value={params.get("status") ?? ""}
            onChange={(event) => setParam("status", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {PLATFORM_SUBSCRIPTION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {platformStatusLabel(locale, "subscriptionStatus", status)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="subs-plan">
            {t("platform.subscriptions.filter.planCode")}
          </label>
          <input
            id="subs-plan"
            type="text"
            defaultValue={params.get("plan_code") ?? ""}
            key={`plan-${query}`}
            onBlur={(event) => setParam("plan_code", event.target.value.trim())}
          />
        </div>

        <div className="field">
          <label htmlFor="subs-trial">
            {t("platform.subscriptions.filter.trial")}
          </label>
          <input
            id="subs-trial"
            type="checkbox"
            checked={params.get("trial") === "true"}
            onChange={(event) =>
              setParam("trial", event.target.checked ? "true" : "")
            }
          />
        </div>

        <div className="field">
          <label htmlFor="subs-past-due">
            {t("platform.subscriptions.filter.pastDue")}
          </label>
          <input
            id="subs-past-due"
            type="checkbox"
            checked={params.get("past_due") === "true"}
            onChange={(event) =>
              setParam("past_due", event.target.checked ? "true" : "")
            }
          />
          <span className="muted">
            {t("platform.subscriptions.filter.pastDueHint")}
          </span>
        </div>

        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {dialog !== null ? (
        <PlatformDialog
          titleId="subs-dialog-title"
          title={t(`platform.subscriptions.dialog.${dialog.kind}`)}
          footer={
            <>
              {/* Бекоркунии обуна амали хатарнок аст — сурх; боқимонда асосӣ. */}
              <button
                type="button"
                className={dialog.kind === "cancel" ? "danger" : "primary"}
                onClick={() => void submit()}
                disabled={mutation.busy}
              >
                {dialog.kind === "cancel" ? <IconWarning size={16} /> : null}
                {mutation.busy
                  ? t("platform.billing.saving")
                  : t("platform.billing.action.submit")}
              </button>
              <button
                type="button"
                onClick={() => setDialog(null)}
                disabled={mutation.busy}
              >
                {t("platform.billing.action.close")}
              </button>
            </>
          }
        >
          <p className="muted">{dialog.row.company_name}</p>

          {dialog.kind === "changePlan" ? (
            <>
              <div className="field">
                <label htmlFor="subs-new-plan">
                  {t("platform.subscriptions.field.planCode")}
                </label>
                <input
                  id="subs-new-plan"
                  type="text"
                  value={planCode}
                  onChange={(event) => setPlanCode(event.target.value)}
                />
                <span className="muted">
                  {t("platform.subscriptions.field.planCodeHint")}
                </span>
              </div>
              {/*
                Версия НАМОЁН аст: ҳангоми 409 оператор мебинад, ки кадом
                рақамро дар даст дошт ва чаро сервер онро рад кард.
              */}
              <p className="muted">
                {t("platform.subscriptions.column.rowVersion")}:{" "}
                {dialog.row.row_version}
              </p>
              {/*
                `force` ТАНҲО пас аз ҷавоби сервер маъно дорад. То он даме, ки
                сервер `force_allowed`-ро ошкоро нагуфтааст, чекбокс дида
                намешавад — вагарна он ба «тугмаи гузаштан аз ҳама қоида»
                табдил меёфт.
              */}
              {mutation.forceAllowed ? (
                <div className="field">
                  <label htmlFor="subs-force">
                    {t("platform.subscriptions.field.force")}
                  </label>
                  <input
                    id="subs-force"
                    type="checkbox"
                    checked={force}
                    onChange={(event) => setForce(event.target.checked)}
                  />
                  <span className="muted">
                    {t("platform.subscriptions.field.forceHint")}
                  </span>
                </div>
              ) : null}
            </>
          ) : null}

          {dialog.kind === "cancel" ? (
            <div className="field">
              <label htmlFor="subs-at-period-end">
                {t("platform.subscriptions.field.atPeriodEnd")}
              </label>
              <input
                id="subs-at-period-end"
                type="checkbox"
                checked={atPeriodEnd}
                onChange={(event) => setAtPeriodEnd(event.target.checked)}
              />
              {/*
                Огоҳии хомӯш кардани ФАВРӢ ҳамчун `.warning` меистад, на
                `.error`: ин носозӣ нест, балки маълумоти қарорсоз.
              */}
              {!atPeriodEnd ? (
                <p className="warning">
                  {t("platform.subscriptions.field.atPeriodEndHint")}
                </p>
              ) : (
                <span className="muted">
                  {t("platform.subscriptions.field.atPeriodEndHint")}
                </span>
              )}
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="subs-reason">
              {t("platform.billing.field.reasonOptional")}
            </label>
            <input
              id="subs-reason"
              type="text"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>

          {mutation.error !== null ? (
            <PlatformErrorView state={mutation.error} t={t} />
          ) : null}
          {isStaleVersion(mutation.error) ? (
            <p className="warning">
              {t("platform.subscriptions.staleVersion")}
            </p>
          ) : null}

          {mutation.overLimits.length > 0 ? (
            <div className="table-wrap">
              <p className="warning">
                {t("platform.subscriptions.overLimits.title")}
              </p>
              <table>
                <thead>
                  <tr>
                    <th>{t("platform.subscriptions.overLimits.resource")}</th>
                    <th>{t("platform.subscriptions.overLimits.current")}</th>
                    <th>{t("platform.subscriptions.overLimits.limit")}</th>
                  </tr>
                </thead>
                <tbody>
                  {mutation.overLimits.map((row) => (
                    <tr key={row.resource}>
                      <td
                        data-label={t(
                          "platform.subscriptions.overLimits.resource",
                        )}
                      >
                        {t(`saas.limits.${row.resource}.name`)}
                      </td>
                      <td
                        data-label={t(
                          "platform.subscriptions.overLimits.current",
                        )}
                      >
                        {row.current}
                      </td>
                      <td
                        data-label={t(
                          "platform.subscriptions.overLimits.limit",
                        )}
                      >
                        {row.limit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </PlatformDialog>
      ) : null}

      {mutation.successKey !== "" && dialog === null ? (
        <p className="success">{t(mutation.successKey)}</p>
      ) : null}

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}
      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}
      {!loading && error === null && rows.length === 0 ? (
        <p className="muted">{t("platform.common.noResults")}</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.subscriptions.column.company")}</th>
                <th>{t("platform.subscriptions.column.plan")}</th>
                <th>{t("platform.subscriptions.column.status")}</th>
                <th>{t("platform.subscriptions.column.billingPeriod")}</th>
                <th>{t("platform.subscriptions.column.trialEndsAt")}</th>
                <th>{t("platform.subscriptions.column.currentPeriodEnd")}</th>
                <th>{t("platform.subscriptions.column.renewal")}</th>
                <th>{t("platform.subscriptions.column.graceUntil")}</th>
                <th>{t("platform.subscriptions.column.mrr")}</th>
                <th>{t("platform.subscriptions.column.rowVersion")}</th>
                <th>{t("platform.common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t("platform.subscriptions.column.company")}>
                    <Link href={`/companies/${row.company_id}`}>
                      {row.company_name}
                    </Link>
                  </td>
                  <td data-label={t("platform.subscriptions.column.plan")}>
                    {row.plan_name === ""
                      ? t("platform.subscriptions.noPlan")
                      : `${row.plan_name} (${row.plan_code})`}
                  </td>
                  <td data-label={t("platform.subscriptions.column.status")}>
                    <PlatformStatusPlate code={row.status}>
                      {platformStatusLabel(
                        locale,
                        "subscriptionStatus",
                        row.status,
                      )}
                    </PlatformStatusPlate>
                  </td>
                  <td
                    data-label={t(
                      "platform.subscriptions.column.billingPeriod",
                    )}
                  >
                    {row.billing_period === ""
                      ? "—"
                      : platformStatusLabel(
                          locale,
                          "billingPeriod",
                          row.billing_period,
                        )}
                  </td>
                  <td
                    data-label={t("platform.subscriptions.column.trialEndsAt")}
                  >
                    {orDash(formatDateTime(locale, row.trial_ends_at))}
                  </td>
                  <td
                    data-label={t(
                      "platform.subscriptions.column.currentPeriodEnd",
                    )}
                  >
                    {orDash(formatDateTime(locale, row.current_period_end))}
                  </td>
                  <td data-label={t("platform.subscriptions.column.renewal")}>
                    {row.cancel_at_period_end
                      ? t("platform.subscriptions.renewal.cancels")
                      : t("platform.subscriptions.renewal.auto")}
                  </td>
                  <td
                    data-label={t("platform.subscriptions.column.graceUntil")}
                  >
                    {orDash(formatDateTime(locale, row.grace_until))}
                  </td>
                  {/* Сатри `Decimal` АЙНАН — ҳеҷ табдили ададӣ. */}
                  <td data-label={t("platform.subscriptions.column.mrr")}>
                    {row.mrr}
                  </td>
                  {/* Версия сутуни намоён аст: маҳз он ба `change-plan/` меравад. */}
                  <td
                    data-label={t("platform.subscriptions.column.rowVersion")}
                  >
                    {row.row_version}
                  </td>
                  <td data-label={t("platform.common.actions")}>
                    {/*
                      Ҳар се тугма ҲАМЕША дастрасанд — сервер қарор мегирад
                      (ниг. docstring-и модул). Танҳо ҳангоми дархости фаъол
                      қулф мешаванд, то ду фиристодан ҳамзамон нашавад.
                    */}
                    <button
                      type="button"
                      disabled={mutation.busy}
                      onClick={() => openDialog("changePlan", row)}
                    >
                      {t("platform.subscriptions.action.changePlan")}
                    </button>
                    <button
                      type="button"
                      className="danger"
                      disabled={mutation.busy}
                      onClick={() => openDialog("cancel", row)}
                    >
                      <IconWarning size={16} />
                      {t("platform.subscriptions.action.cancel")}
                    </button>
                    <button
                      type="button"
                      disabled={mutation.busy}
                      onClick={() => openDialog("reactivate", row)}
                    >
                      {t("platform.subscriptions.action.reactivate")}
                    </button>
                    <Link href={`/companies/${row.company_id}`}>
                      {t("platform.billing.openCompany")}
                    </Link>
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
