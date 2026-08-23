"use client";

// Муқоиса ва ИВАЗИ план (Phase 11.10) — `GET /plans/`,
// `GET /subscriptions/plan-change-preview/`, `POST /subscriptions/change-plan/`.
//
// =============================================================================
// ЧАРО `over_limits` АЗ СЕРВЕР МЕОЯД, НА АЗ ҲИСОБИ КЛИЕНТ
// =============================================================================
//
// Нусхаи аввали ин саҳифа (пеш аз мавҷи биллинг) рӯйхати вайроншавандаро
// ХУДАШ мешумурд: `usage[code] > plan.limits[code]`. Ин ягона роҳи мавҷуда
// буд, вале ду камбудии ҷиддӣ дошт:
//
//   1. қоидаи ВОҚЕИИ backend мураккабтар аст (ҳудуди `null` = бемаҳдудият,
//      ҳудуди `0` = манъи пурра, ва худи `preview_plan_change` инчунин
//      `direction`/`blocked`-ро ҳисоб мекунад);
//   2. ду манбаи ҳақиқат дер ё зуд ҷудо мешуданд — UI мегуфт «ҳама хуб», ва
//      сервер 409 `downgrade_usage_exceeded` медод.
//
// Ҳоло `plan-change-preview/` вуҷуд дорад ва он маҳз ҳамон ҳисобро мекунад,
// ки худи `change_plan` иҷро хоҳад кард. Иҷозати он `subscription.view` аст,
// на `change` — маҳз барои он ки корбар САБАБИ хомӯш будани тугмаро БИБИНАД.
//
// =============================================================================
// ДУ ДАРВОЗАИ ҲАТМИИ ТУГМАИ «ГУЗАРИШ»
// =============================================================================
//
//   * `expected_version` (§32) — аз `Subscription.row_version`-и ҳамон
//     ҷавоби `current/`. Бе он ду дархости ҳамзамон ҳарду мегузаштанд ва
//     ширкат ду бор ҳисоб мегирифт;
//   * `Idempotency-Key` — view `@idempotent(scope="saas_change_plan")` дорад.
//     Такрори шабакавии дархости ПУЛ бе калид ду амали молиявӣ месохт.
//
// `force` дарвозаи ОШКОРИ §12 аст: пасткунӣ ҳатто вақте иҷозат дода мешавад,
// ки истифода аз ҳадди нав зиёд бошад. Маълумот НЕСТ намешавад — ширкат ба
// ҳолати «аз ҳад болотар» меафтад (`over_limit_since`). Маҳз ҳамин ҷумла дар
// диалог ҳатмист, вагарна корбар аз тарси гум кардани маълумот план иваз
// намекунад.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { LIMIT_CODES, type Plan, type SaasPlanChangePreview, type Subscription } from "@buildhub/types";
import { bhColors, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../../features/saas/navigation";
import {
  EMPTY_TEXT,
  PlanCard,
  SAAS_PERMISSIONS,
  SaasDialog,
  SaasErrorState,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  bytesText,
  countText,
  limitNameKey,
  saasRoutes,
  useEntitlements,
  useSaasError,
  useSaasMutation,
  useSaasQuery,
  useSaasSharedStyles,
} from "../../../../features/saas/shared";

export default function PlansPage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.view}>
      <PlansBody />
    </SaasGuard>
  );
}

function PlansBody() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();
  useSaasSharedStyles();
  // Снапшоти имкониятҳо — маҳз ҳамин чиз менюи болоиро месозад.
  const entitlements = useEntitlements();

  const canChange = hasPermission(SAAS_PERMISSIONS.changePlan);

  const plans = useSaasQuery<Plan[]>(() => client.saas.plans.list());
  // Обунаи ҷорӣ метавонад НАБОШАД (404) — каталог ҳамоно кор мекунад.
  const subscription = useSaasQuery<Subscription | null>(() =>
    client.saas.subscription.current().catch(() => null)
  );

  const [target, setTarget] = useState<Plan | null>(null);
  const [preview, setPreview] = useState<SaasPlanChangePreview | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [force, setForce] = useState(false);

  // Калиди идемпотентӣ ба ҳадафи ҶОРӢ баста мешавад: такрори ҳамон гузариш
  // бехатар аст, вале плани ДИГАР калиди нав мегирад (вагарна сервер 409
  // `idempotency_key_conflict` медод — `_hash_request` баданро hash мекунад).
  const keyRef = useRef<{ plan: string; key: string } | null>(null);

  const currentCode = subscription.data?.plan_code ?? "";
  const rowVersion = subscription.data?.row_version ?? null;

  // Пеш аз ҳар кушодани диалог — preview-и СЕРВЕР.
  useEffect(() => {
    if (target === null) return;
    let cancelled = false;
    setPreview(null);
    setPreviewError(null);
    setForce(false);
    client.saas.subscription
      .planChangePreview(target.code)
      .then((result) => {
        if (!cancelled) setPreview(result);
      })
      .catch((raised: unknown) => {
        if (!cancelled) setPreviewError(raised);
      });
    return () => {
      cancelled = true;
    };
  }, [client, target]);

  const change = useSaasMutation(
    ({ planCode, version, forced }: { planCode: string; version: number; forced: boolean }) => {
      if (keyRef.current === null || keyRef.current.plan !== planCode) {
        keyRef.current = { plan: planCode, key: newKey() };
      }
      return client.saas.subscription.changePlan(
        { plan_code: planCode, expected_version: version, force: forced },
        keyRef.current.key
      );
    },
    {
      onSuccess: (result: Subscription) => {
        subscription.setData(result);
        setTarget(null);
        // *** БЕ ИН САТР МЕНЮ ТО RELOAD-и САҲИФА КӮҲНА МЕМОНАД ***
        // Плани нав модулҳои навро мекушояд (ё мебандад), вале снапшоти
        // `entitlements/` дар хотираи провайдер аз плани ПЕШИНА мемонад.
        // Корбар «Такмил додан»-ро мезад, паёми муваффақият мегирифт ва
        // ҳамоно банди «Молия»-ро намедид — то он даме ки браузерро F5
        // мекард. Сервер аллакай ҳақиқати навро дорад; ин ҷо танҳо онро
        // аз нав мепурсем.
        entitlements.reload();
      },
    }
  );

  const onConfirm = useCallback(() => {
    if (target === null || rowVersion === null) return;
    void change.mutate({ planCode: target.code, version: rowVersion, forced: force });
  }, [change, force, rowVersion, target]);

  if (plans.loading && plans.data === null) {
    return <SaasLoadingState variant="panel" rows={4} label={t("saas.common.loading")} />;
  }

  if (plans.error !== null && plans.data === null) {
    return (
      <SaasErrorState
        message={errors.message(plans.error)}
        requestId={errors.requestId(plans.error)}
        onRetry={plans.reload}
      />
    );
  }

  const rows = plans.data ?? [];
  const overLimits = preview?.over_limits ?? [];
  // Гузариш вақте баста мешавад, ки сервер `blocked` гуфта бошад ва корбар
  // ҳанӯз дарвозаи `force`-ро накушода бошад.
  const blocked = preview !== null && preview.blocked && !force;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.plan.catalogTitle")}
        subtitle={t("saas.plan.catalogSubtitle")}
        breadcrumbs={saasNavTrail(saasRoutes.plans).map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
      />

      {rows.length === 0 ? (
        <SaasErrorState variant="notFound" message={t("saas.plan.notPublic")} compact />
      ) : (
        <div className="bhsa-plans">
          {rows.map((plan) => (
            <PlanCard
              key={plan.code}
              code={plan.code}
              serverName={plan.name}
              description={plan.description}
              price={plan.monthly_price}
              currency={plan.currency}
              period={plan.billing_period}
              features={Object.entries(plan.entitlements)
                .filter(([, enabled]) => enabled)
                .map(([code]) => code)}
              current={plan.code === currentCode}
              // Бе иҷозати `subscription.change` тугма баста мемонад — сервер
              // ҳамоно 403 медод ва корбар сабабро намедид.
              disabled={!canChange}
              actionLabel={t("saas.common.action.changePlan")}
              onAction={() => setTarget(plan)}
              footer={
                <span style={{ fontSize: 12, color: bhColors.textMuted }}>
                  {t("saas.plan.trialDays")}: {countText(locale, plan.trial_days)}
                </span>
              }
            />
          ))}
        </div>
      )}

      <SaasDialog
        open={target !== null}
        title={t("saas.common.action.changePlan")}
        message={target === null ? "" : `${t("saas.subscription.plan")}: ${target.name}`}
        pending={change.loading}
        error={change.error === null ? null : errors.message(change.error)}
        confirmLabel={
          preview?.direction === "downgrade"
            ? t("saas.common.action.downgrade")
            : t("saas.common.action.upgrade")
        }
        cancelLabel={t("saas.common.action.cancel")}
        // Версия ҲАТМИСТ: бе он дархост 400 мегирифт.
        confirmDisabled={blocked || rowVersion === null}
        danger={preview?.direction === "downgrade"}
        onConfirm={onConfirm}
        onCancel={() => {
          change.reset();
          setTarget(null);
        }}
      >
        <div className="stack" style={{ gap: 12 }}>
          {previewError !== null ? (
            <SaasErrorState
              message={errors.message(previewError)}
              requestId={errors.requestId(previewError)}
              compact
            />
          ) : preview === null ? (
            <SaasLoadingState variant="inline" rows={2} />
          ) : (
            <p className="muted" style={{ margin: 0 }} data-direction={preview.direction}>
              {t("saas.subscription.changedAt")}: {preview.effective} · {preview.proration}
            </p>
          )}

          {overLimits.length > 0 ? (
            <section
              className="stack"
              style={{
                gap: 8,
                padding: "12px 14px",
                borderRadius: 8,
                border: `1px solid ${bhColors.border}`,
                borderLeft: `3px solid ${bhColors.warning}`,
                background: bhColors.surfaceMuted,
              }}
              data-testid="downgrade-over-limits"
            >
              <strong style={{ fontSize: 13 }}>{t("saas.errors.downgrade_usage_exceeded")}</strong>
              <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 2, fontSize: 13 }}>
                {overLimits.map((row) => (
                  <li key={row.resource} data-over-limit={row.resource} style={numericStyle}>
                    {limitLabel(t, row.resource)}:{" "}
                    {row.resource === "storage_bytes"
                      ? `${bytesText(locale, row.current, t)} ${t("saas.usage.of")} ${bytesText(locale, row.limit, t)}`
                      : `${countText(locale, row.current)} ${t("saas.usage.of")} ${countText(locale, row.limit)}`}
                  </li>
                ))}
              </ul>
              {/* Муҳимтарин ҷумлаи диалог: маълумот НЕСТ намешавад. */}
              <p className="muted" style={{ margin: 0 }}>
                {t("saas.usage.overLimitHint")}
              </p>
              {/* Дарвозаи ОШКОРИ §12 — на байрақи пинҳон. */}
              <label className="row" style={{ gap: 8 }}>
                <input
                  type="checkbox"
                  data-testid="downgrade-force"
                  checked={force}
                  onChange={(event) => setForce(event.target.checked)}
                />
                <span>{t("saas.common.confirmIrreversible")}</span>
              </label>
            </section>
          ) : null}

          {target === null ? null : (
            <section className="stack" style={{ gap: 6 }}>
              <strong
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  letterSpacing: "0.04em",
                  textTransform: "uppercase",
                  color: bhColors.textMuted,
                }}
              >
                {t("saas.plan.limits")}
              </strong>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", fontSize: 13 }}>
                {LIMIT_CODES.map((code) => {
                  const limit = target.limits[code];
                  return (
                    <li
                      key={code}
                      data-plan-limit={code}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: "5px 0",
                        borderBottom: `1px solid ${bhColors.border}`,
                      }}
                    >
                      <span style={{ color: bhColors.textMuted }}>{limitLabel(t, code)}</span>
                      <span style={{ ...numericStyle, fontWeight: 600 }}>
                        {limit === null || limit === undefined
                          ? t("saas.unit.unlimited")
                          : code === "storage_bytes"
                            ? bytesText(locale, limit, t)
                            : countText(locale, limit)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </SaasDialog>
    </div>
  );
}

/**
 * Калиди идемпотентӣ.
 *
 * `crypto.randomUUID` дар ҳамаи браузерҳои ҳадафӣ ҳаст, вале дар муҳити тест
 * метавонад набошад — ва набудани он набояд ивази планро вайрон кунад.
 * Fallback сифати криптографӣ надорад ва ба он ниёз ҳам нест: калид танҳо
 * бояд ЯГОНА бошад.
 */
function newKey(): string {
  const cryptoRef = globalThis.crypto as Crypto | undefined;
  if (cryptoRef !== undefined && typeof cryptoRef.randomUUID === "function") {
    return cryptoRef.randomUUID();
  }
  return `bh-plan-${Date.now().toString(16)}-${Math.floor(Math.random() * 0x100000000).toString(16)}`;
}

/** Номи ҳудуд аз луғат; коди ношинос ҳеҷ гоҳ хом намебарояд. */
function limitLabel(t: (key: string) => string, code: string): string {
  const key = limitNameKey(code);
  const label = t(key);
  return label === key ? t("saas.usage.unknownMetric") : label || EMPTY_TEXT;
}
