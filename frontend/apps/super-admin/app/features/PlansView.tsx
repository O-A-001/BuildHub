"use client";

// Каталоги ПЛАНҲО (11.18) — рӯйхат, филтрҳо, архив ва тартиб.
//
// *** ЧАРО «АРХИВ» ДИАЛОГИ ТАСДИҚ ДОРАД, ВАЛЕ «ТАРТИБ» НЕ ***
// Архив плани омма ва каталоги фурӯшро тағйир медиҳад ва бо
// `active_subscriptions > 0` метавонад маънои «дигар ҳеҷ кас ин планро
// намехарад»-ро дошта бошад. Тартиб бошад танҳо намоиш аст ва бо як зарбаи
// муқобил баргардонида мешавад. Диалоги тасдиқ дар ҳар ду ҷо оператори
// ҳаррӯзаро ба зарбаи бефикр омӯхта мекард.
//
// *** ЧАРО ТАРТИБ ФАВРАН ФИРИСТОДА НАМЕШАВАД ***
// `POST plans/reorder/` тамоми рӯйхатро мегирад. Фиристодани он баъди ҲАР
// зарбаи «боло/поён» ба даҳҳо дархост дар як дақиқа мебурд ва scope-и
// `platform_write` (сахттарин ҳадди навиштани апп) зуд пур мешуд. Тартиб дар
// ҳолати маҳаллӣ ҷамъ мешавад ва бо тугмаи ошкор як бор фиристода мешавад.
//
// ҲЕҶ `parseFloat` ин ҷо нест: нархҳо сатри `Decimal(16,2)` мебошанд ва
// АЙНАН чоп мешаванд.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { platformStatusLabel } from "@buildhub/i18n";
import type { PlatformPlan, PlatformPlanFilters } from "@buildhub/types";
import { IconAdd, IconDown, IconEdit, IconUp } from "@buildhub/ui";
import { usePlatformAuth } from "../auth";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import {
  PlatformErrorView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
} from "./pageStates";
import { PLATFORM_PAGE_SIZE, triStateFlag, useUrlFilters } from "./urlFilters";

/** Ҷамъбасти ҳудудҳо барои сутуни ҷадвал — «3 аз 6». */
function limitsSummary(plan: PlatformPlan): string {
  const keys = Object.keys(plan.limits);
  const bounded = keys.filter((key) => plan.limits[key] !== null);
  return `${bounded.length}/${keys.length}`;
}

/** Шумораи имкониятҳои ФАЪОЛ (`true`), на ҳамаи калидҳо. */
function featureCount(plan: PlatformPlan): number {
  return Object.values(plan.entitlements).filter(Boolean).length;
}

export function PlansView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client, hasPlatformPermission } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } =
    useUrlFilters("/plans");

  const [rows, setRows] = useState<PlatformPlan[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Плане, ки диалоги архиви он кушода аст (`null` — диалог пӯшида). */
  const [archiveTarget, setArchiveTarget] = useState<PlatformPlan | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [archiving, setArchiving] = useState(false);

  /** Тартиби МАҲАЛЛӢ — то фиристодан. `null` = тағйире нест. */
  const [order, setOrder] = useState<PlatformPlan[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  /** Танҳо `platform.plan_manage` ҳақи навиштан медиҳад (ниг. `views_plans.py`). */
  const canManage = hasPlatformPermission("platform.plan_manage");

  const filters = useMemo<PlatformPlanFilters>(
    () => ({
      archived: triStateFlag(params, "archived"),
      is_public: triStateFlag(params, "is_public"),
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
      const data = await client.platform.plans.list(filters);
      setRows(data.results);
      setCount(data.count);
      // Ҳар боркунии нав тартиби маҳаллиро бекор мекунад: он ба рӯйхати
      // КӮҲНА тааллуқ дошт ва омехтани онҳо планро ба ҷои бегона мебурд.
      setOrder(null);
    } catch (caught) {
      setRows([]);
      setCount(null);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, filters, locale]);

  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      if (cancelled) return;
      await load();
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const visible = order ?? rows;

  const move = useCallback(
    (index: number, direction: -1 | 1) => {
      const target = index + direction;
      const current = order ?? rows;
      if (target < 0 || target >= current.length) return;
      const next = [...current];
      const moved = next[index];
      const swapped = next[target];
      if (moved === undefined || swapped === undefined) return;
      next[index] = swapped;
      next[target] = moved;
      setOrder(next);
      setNotice(null);
    },
    [order, rows],
  );

  const saveOrder = useCallback(async () => {
    if (order === null) return;
    setSavingOrder(true);
    setError(null);
    try {
      // `sort_order` аз рӯи МАВҚЕИ ҷорӣ дар рӯйхат сохта мешавад, на аз
      // қимати кӯҳна: сервер онҳоро ҳамон тавр мегирад, ки корбар мебинад.
      await client.platform.plans.reorder(
        order.map((plan, index) => ({ id: plan.id, sort_order: index })),
      );
      setNotice(t("platform.plans.reorder.success"));
      await load();
    } catch (caught) {
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setSavingOrder(false);
    }
  }, [client, load, locale, order, t]);

  const confirmArchive = useCallback(async () => {
    if (archiveTarget === null) return;
    setArchiving(true);
    setError(null);
    try {
      await client.platform.plans.archive(archiveTarget.id, {
        reason: archiveReason.trim(),
      });
      setArchiveTarget(null);
      setArchiveReason("");
      setNotice(t("platform.plans.archive.success"));
      await load();
    } catch (caught) {
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setArchiving(false);
    }
  }, [archiveReason, archiveTarget, client, load, locale, t]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.plans.title")}
        subtitle={t("platform.plans.subtitle")}
        actions={
          canManage ? (
            <Link href="/plans/new" className="btn primary">
              <IconAdd size={16} />
              {t("platform.plans.action.create")}
            </Link>
          ) : undefined
        }
      />

      <div className="filters">
        <div className="field">
          <label htmlFor="plans-search">
            {t("platform.plans.searchLabel")}
          </label>
          <input
            id="plans-search"
            type="search"
            placeholder={t("platform.plans.searchPlaceholder")}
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
          <label htmlFor="plans-archived">
            {t("platform.plans.filter.archived")}
          </label>
          {/*
            СЕ ҳолати ошкор, на чекбокс: `archived=false` дар backend маънои
            «танҳо ФАЪОЛ»-ро дорад ва он аз «ҳама» фарқ мекунад. Чекбокси
            дуҳолата ҳолати миёнаро дастнорас мекард.
          */}
          <select
            id="plans-archived"
            value={params.get("archived") ?? ""}
            onChange={(event) => setParam("archived", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            <option value="true">{t("platform.common.yes")}</option>
            <option value="false">{t("platform.common.no")}</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="plans-public">
            {t("platform.plans.filter.isPublic")}
          </label>
          <select
            id="plans-public"
            value={params.get("is_public") ?? ""}
            onChange={(event) => setParam("is_public", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            <option value="true">{t("platform.common.yes")}</option>
            <option value="false">{t("platform.common.no")}</option>
          </select>
        </div>

        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}

      {notice !== null ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}

      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {!loading && error === null && visible.length === 0 ? (
        <p className="muted">{t("platform.plans.empty")}</p>
      ) : null}

      {visible.length > 0 ? (
        <>
          {canManage ? (
            <div className="reorder">
              <p className="muted">{t("platform.plans.reorder.hint")}</p>
              {order !== null ? (
                <>
                  <p className="notice" role="status">
                    {t("platform.plans.reorder.pending")}
                  </p>
                  <button
                    type="button"
                    onClick={() => void saveOrder()}
                    disabled={savingOrder}
                  >
                    {savingOrder
                      ? t("platform.common.saving")
                      : t("platform.plans.action.saveOrder")}
                  </button>
                </>
              ) : null}
            </div>
          ) : null}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("platform.plans.column.code")}</th>
                  <th>{t("platform.plans.column.name")}</th>
                  <th>{t("platform.subscriptions.column.billingPeriod")}</th>
                  <th>{t("platform.plans.column.monthlyPrice")}</th>
                  <th>{t("platform.plans.column.annualPrice")}</th>
                  <th>{t("platform.plans.column.trialDays")}</th>
                  <th>{t("platform.plans.column.visibility")}</th>
                  <th>{t("platform.plans.column.state")}</th>
                  <th>{t("platform.plans.column.features")}</th>
                  <th>{t("platform.plans.column.limits")}</th>
                  <th>{t("platform.plans.column.sortOrder")}</th>
                  <th>{t("platform.plans.column.activeSubscriptions")}</th>
                  <th>{t("platform.common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((plan, index) => (
                  <tr key={plan.id}>
                    <td data-label={t("platform.plans.column.code")}>
                      {plan.code}
                    </td>
                    <td data-label={t("platform.plans.column.name")}>
                      {canManage ? (
                        <Link href={`/plans/${plan.id}`}>{plan.name}</Link>
                      ) : (
                        plan.name
                      )}
                    </td>
                    <td
                      data-label={t(
                        "platform.subscriptions.column.billingPeriod",
                      )}
                    >
                      {platformStatusLabel(
                        locale,
                        "billingPeriod",
                        plan.billing_period,
                      )}
                    </td>
                    {/* Сатри сервер АЙНАН чоп мешавад — ҳеҷ табдили ададӣ. */}
                    <td data-label={t("platform.plans.column.monthlyPrice")}>
                      {plan.monthly_price} {plan.currency}
                    </td>
                    <td data-label={t("platform.plans.column.annualPrice")}>
                      {plan.annual_price} {plan.currency}
                    </td>
                    <td data-label={t("platform.plans.column.trialDays")}>
                      {plan.trial_days}
                    </td>
                    <td data-label={t("platform.plans.column.visibility")}>
                      <PlatformStatusPlate code={plan.is_public ? "open" : "draft"}>
                        {plan.is_public
                          ? t("platform.plans.badge.public")
                          : t("platform.plans.badge.internal")}
                      </PlatformStatusPlate>
                    </td>
                    <td data-label={t("platform.plans.column.state")}>
                      <PlatformStatusPlate
                        code={
                          plan.is_archived
                            ? "archived"
                            : plan.is_active
                              ? "active"
                              : "pending"
                        }
                      >
                        {plan.is_archived
                          ? t("platform.plans.badge.archived")
                          : plan.is_active
                            ? t("platform.plans.badge.active")
                            : t("platform.plans.badge.inactive")}
                      </PlatformStatusPlate>
                    </td>
                    <td data-label={t("platform.plans.column.features")}>
                      {featureCount(plan)}
                    </td>
                    <td data-label={t("platform.plans.column.limits")}>
                      {limitsSummary(plan)}
                    </td>
                    <td data-label={t("platform.plans.column.sortOrder")}>
                      {plan.sort_order}
                      {canManage ? (
                        <>
                          <button
                            type="button"
                            aria-label={`${t("platform.plans.action.moveUp")}: ${plan.code}`}
                            disabled={index === 0}
                            onClick={() => move(index, -1)}
                          >
                            <IconUp size={14} />
                            {t("platform.plans.action.moveUp")}
                          </button>
                          <button
                            type="button"
                            aria-label={`${t("platform.plans.action.moveDown")}: ${plan.code}`}
                            disabled={index === visible.length - 1}
                            onClick={() => move(index, 1)}
                          >
                            <IconDown size={14} />
                            {t("platform.plans.action.moveDown")}
                          </button>
                        </>
                      ) : null}
                    </td>
                    <td
                      data-label={t(
                        "platform.plans.column.activeSubscriptions",
                      )}
                    >
                      {plan.active_subscriptions}
                    </td>
                    <td data-label={t("platform.common.actions")}>
                      {canManage ? (
                        <>
                          <Link href={`/plans/${plan.id}`} className="btn">
                            <IconEdit size={14} />
                            {t("platform.plans.action.edit")}
                          </Link>
                          {plan.is_archived ? null : (
                            <button
                              type="button"
                              onClick={() => {
                                setNotice(null);
                                setArchiveReason("");
                                setArchiveTarget(plan);
                              }}
                            >
                              {t("platform.plans.action.archive")}
                            </button>
                          )}
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}

      <PlatformPager
        page={page}
        count={count}
        pageSize={PLATFORM_PAGE_SIZE}
        onGo={goToPage}
        t={t}
      />

      {archiveTarget !== null ? (
        // Диалог — `role="dialog"` бо `aria-modal`: то тасдиқ ҳеҷ дархост
        // фиристода НАМЕШАВАД (тести компонентӣ маҳз инро месанҷад).
        <div
          className="dialog"
          role="dialog"
          aria-modal="true"
          aria-label={t("platform.plans.archive.title")}
        >
          <h2>{t("platform.plans.archive.title")}</h2>
          <p>{t("platform.plans.archive.question")}</p>
          <p className="muted">{t("platform.plans.archive.notice")}</p>
          <p>
            <strong>{archiveTarget.code}</strong> ·{" "}
            {platformStatusLabel(
              locale,
              "billingPeriod",
              archiveTarget.billing_period,
            )}
          </p>

          {archiveTarget.active_subscriptions > 0 ? (
            <p className="warning" role="alert">
              {t("platform.plans.archive.subscriptionsWarning")} (
              {t("platform.plans.column.activeSubscriptions")}:{" "}
              {archiveTarget.active_subscriptions})
            </p>
          ) : null}

          <div className="field">
            <label htmlFor="archive-reason">
              {t("platform.plans.archive.reasonLabel")}
            </label>
            <textarea
              id="archive-reason"
              value={archiveReason}
              onChange={(event) => setArchiveReason(event.target.value)}
            />
          </div>

          <div className="reorder dialog-footer">
            <button
              type="button"
              className="primary"
              onClick={() => void confirmArchive()}
              disabled={archiving}
            >
              {archiving
                ? t("platform.common.saving")
                : t("platform.common.action.confirm")}
            </button>
            <button
              type="button"
              onClick={() => {
                setArchiveTarget(null);
                setArchiveReason("");
              }}
            >
              {t("platform.common.action.cancel")}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
