"use client";

// Обуна ва пардохт (Phase 11) — `GET /api/v1/subscriptions/current/`.
//
// *** ЧАРО БЛОКИ ҲИСОБНОМАҲО ДАРХОСТИ ҶУДО ДОРАД ***
// Ҳисобнома захираи ДИГАР аст (`billing/invoices/`) ва иҷозати ХУДАШРО
// дорад. Гузоштани он ба ҳамон дархости `subscriptions/current/` маънои онро
// дошт, ки корбари бе `billing.view` тамоми саҳифаро гум мекунад. Ва
// нокомии рӯйхати ҳисобнома тамоми саҳифаро НАМЕШИКАНАД: плани ҷорӣ ва
// истифода ҳамоно нишон дода мешаванд.
//
// Ҳамаи чизи дигаре, ки саҳифа ваъда медиҳад — плани ҷорӣ, ҳолат, давра,
// санаи навсозӣ, рӯзҳои trial, блоки хусусиятҳо ва блоки истифода — дар ҲАМОН
// ЯК ҷавоби `subscriptions/current/` ҳаст (serializer қасдан ҳамаро як ҷо
// меорад, то саҳифа се дархост нафиристад).

import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import {
  FEATURE_CODES,
  LIMIT_CODES,
  type BillingInvoice,
  type Subscription,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../features/saas/navigation";
import {
  EMPTY_TEXT,
  SAAS_NAMESPACES,
  SAAS_PERMISSIONS,
  SaasErrorState,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  SaasStatCard,
  SaasStatusBadge,
  UsageMeter,
  bytesText,
  countText,
  dateText,
  featureNameKey,
  moneyText,
  saasRoutes,
  useSaasError,
  useSaasQuery,
} from "../../../features/saas/shared";
import {
  INVOICE_STATUS_TONES,
  SUBSCRIPTION_STATUS_TONES,
} from "../../../features/saas/shared/styles";
import { SubscriptionActions } from "../../../features/saas/subscriptionActions";
import { BillingProfileSection } from "../../../features/saas/billingProfile";

export default function BillingPage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.billingView}>
      <BillingBody />
    </SaasGuard>
  );
}

function BillingBody() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();

  const query = useSaasQuery<Subscription>(() => client.saas.subscription.current());
  const { data } = query;

  if (query.loading && data === null) {
    return <SaasLoadingState variant="panel" rows={8} label={t("saas.common.loading")} />;
  }

  // 404 `subscription_not_found` ҳолати НОРМАЛӢ аст (ширкати мероси то
  // Phase 11), на хатои сервер — матни он ҳам бояд дигар бошад.
  if (query.error !== null && data === null) {
    const missing = errors.isNotFound(query.error);
    return (
      <SaasErrorState
        variant={missing ? "notFound" : errors.isForbidden(query.error) ? "forbidden" : "error"}
        title={missing ? t("saas.subscription.none") : undefined}
        message={missing ? t("saas.subscription.noneHint") : errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        onRetry={query.reload}
        action={
          missing ? <Link href={saasRoutes.plans}>{t("saas.plan.catalogTitle")}</Link> : undefined
        }
      />
    );
  }

  if (data === null) return null;

  const plan = data.plan;
  const currency = plan?.currency ?? "";
  const priceText =
    plan === null
      ? EMPTY_TEXT
      : moneyText(
          locale,
          plan.billing_period === "annual" ? plan.annual_price : plan.monthly_price,
          currency
        );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.subscription.title")}
        subtitle={t("saas.subscription.subtitle")}
        breadcrumbs={saasNavTrail(saasRoutes.billing).map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
        badges={
          <SaasStatusBadge
            code={data.status}
            namespace={SAAS_NAMESPACES.subscriptionStatus}
            toneMap={SUBSCRIPTION_STATUS_TONES}
            withDot
          />
        }
        actions={<Link href={saasRoutes.plans}>{t("saas.common.action.changePlan")}</Link>}
        meta={<span className="muted">{t(`saas.subscription.hint.${data.status}`)}</span>}
      />

      {/* --- рақамҳои асосӣ --- */}
      <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
        <SaasStatCard
          label={t("saas.subscription.plan")}
          value={plan?.name ?? data.plan_code ?? EMPTY_TEXT}
          hint={
            data.previous_plan_code === ""
              ? undefined
              : `${t("saas.subscription.previousPlan")}: ${data.previous_plan_code}`
          }
        />
        <SaasStatCard
          label={t("saas.billing.amount")}
          value={priceText}
          hint={plan === null ? undefined : t(`saas.billingPeriod.${plan.billing_period}`)}
        />
        <SaasStatCard
          label={t("saas.subscription.currentPeriod")}
          value={`${dateText(locale, data.current_period_start)} — ${dateText(
            locale,
            data.current_period_end
          )}`}
          hint={
            data.cancel_at_period_end
              ? // `cancel_at_period_end` ва `status="cancelled"` ДУ чизи
                // гуногунанд — обуна ҳоло КОР МЕКУНАД.
                t("saas.subscription.cancelAtPeriodEnd")
              : `${t("saas.subscription.renewsAt")}: ${dateText(locale, data.current_period_end)}`
          }
        />
        {data.is_trial ? (
          <SaasStatCard
            label={t("saas.trial.title")}
            value={
              data.trial_days_left === null
                ? EMPTY_TEXT
                : `${countText(locale, data.trial_days_left)} ${t("saas.unit.day")}`
            }
            hint={`${t("saas.trial.endsAt")}: ${dateText(locale, data.trial_ends_at)}`}
          />
        ) : null}
        {data.grace_until === null ? null : (
          <SaasStatCard
            label={t("saas.subscription.graceUntil")}
            value={dateText(locale, data.grace_until)}
            hint={t("saas.subscription.hint.grace_period")}
          />
        )}
      </div>

      {/* --- хусусиятҳо: Included / Upgrade required --- */}
      <section className="stack" style={{ gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 15 }}>{t("saas.plan.features")}</h2>
        <div className="row" style={{ gap: 24, flexWrap: "wrap", alignItems: "flex-start" }}>
          <FeatureList
            title={t("saas.plan.features")}
            codes={FEATURE_CODES.filter((code) => data.effective_entitlements[code] === true)}
            enabled
          />
          <FeatureList
            title={t("saas.common.action.upgrade")}
            codes={FEATURE_CODES.filter((code) => data.effective_entitlements[code] !== true)}
            enabled={false}
          />
        </div>
      </section>

      {/* --- истифода: ҳамон рақамҳои ҳамон ҷавоб --- */}
      <section className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 15 }}>{t("saas.usage.title")}</h2>
          <Link href={saasRoutes.usage}>{t("saas.common.action.manage")}</Link>
        </div>
        {LIMIT_CODES.map((code) => (
          <UsageMeter
            key={code}
            metric={code}
            used={data.usage[code] ?? 0}
            limit={data.effective_limits[code] ?? null}
            formatValue={(value) =>
              // `storage_bytes` ягона метрикаи воҳиди `bytes` аст.
              code === "storage_bytes" ? bytesText(locale, value, t) : countText(locale, value)
            }
          />
        ))}
      </section>

      {/*
        --- бекор кардан ва барқарор кардани обуна (P0-1) ---
        Ҷавоби `cancel`/`reactivate` ҲАМОН `SubscriptionSerializer` аст,
        бинобар ин он мустақим ба `query.setData` меафтад — саҳифа бе дархости
        дуюм ва бе F5 ҳолати НАВРО нишон медиҳад.
      */}
      <SubscriptionActions subscription={data} onChanged={query.setData} />

      {/* --- реквизитҳои ҳисоббаробаркунӣ (P0-2) --- */}
      <BillingProfileSection />

      {/* --- рӯйхати КӮТОҲИ ҳисобномаҳо --- */}
      <RecentInvoices />
    </div>
  );
}

/**
 * Панҷ ҳисобномаи ОХИРИН.
 *
 * Дархости ҶУДО, на қисми `subscriptions/current/`: ҳисобнома захираи дигар
 * аст (`billing/invoices/`) ва бо иҷозати ХУДАШ меояд. Нокомии он тамоми
 * саҳифаро НАМЕШИКАНАД — плани ҷорӣ ва истифода ҳамоно нишон дода мешаванд.
 */
function RecentInvoices() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();

  const query = useSaasQuery<BillingInvoice[]>(async () => {
    const page = await client.saas.billing.invoices({ page: 1, page_size: 5 });
    return page.results;
  });

  return (
    <section className="stack" style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 15 }}>{t("saas.billing.invoices")}</h2>
        <Link href={saasRoutes.invoices}>{t("saas.common.action.manage")}</Link>
      </div>

      {query.loading && query.data === null ? (
        <SaasLoadingState variant="inline" rows={3} />
      ) : query.error !== null ? (
        <SaasErrorState
          message={errors.message(query.error)}
          requestId={errors.requestId(query.error)}
          onRetry={query.reload}
          compact
        />
      ) : (query.data ?? []).length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          {t("saas.billing.noInvoices")} · {t("saas.billing.noInvoicesHint")}
        </p>
      ) : (
        <ul className="stack" style={{ margin: 0, paddingLeft: 18, gap: 4 }}>
          {(query.data ?? []).map((invoice) => (
            <li key={invoice.id} data-invoice={invoice.id}>
              <span>{invoice.number}</span> · <span>{dateText(locale, invoice.issued_at)}</span> ·{" "}
              {/* Сатри ХОМИ сервер — ҳеҷ `parseFloat`. */}
              <span data-amount={invoice.total}>
                {moneyText(locale, invoice.total, invoice.currency)}
              </span>{" "}
              ·{" "}
              <SaasStatusBadge
                code={invoice.status}
                namespace={SAAS_NAMESPACES.invoiceStatus}
                toneMap={INVOICE_STATUS_TONES}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FeatureList({
  title,
  codes,
  enabled,
}: {
  title: string;
  codes: readonly string[];
  enabled: boolean;
}) {
  const { t } = useLocale();
  if (codes.length === 0) return null;

  return (
    <div className="stack" style={{ gap: 4, minWidth: 220 }}>
      <h3 style={{ margin: 0, fontSize: 13 }}>{title}</h3>
      <ul
        className="stack"
        data-feature-group={enabled ? "included" : "upgrade"}
        style={{ margin: 0, paddingLeft: 18, gap: 2, fontSize: 13 }}
      >
        {codes.map((code) => {
          const key = featureNameKey(code);
          const label = t(key);
          return (
            <li key={code} data-feature={code} data-enabled={enabled ? "true" : "false"}>
              {label === key ? code : label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
