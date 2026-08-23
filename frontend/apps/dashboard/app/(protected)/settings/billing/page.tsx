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
import {
  IconCheck,
  IconForward,
  IconLock,
  Panel,
  bhColors,
  bhFont,
  numericStyle,
  useBhUiStyles,
} from "@buildhub/ui";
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
  useSaasSharedStyles,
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
  useSaasSharedStyles();
  useBhUiStyles();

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
          missing ? (
            <Link className="bh-btn" data-variant="primary" href={saasRoutes.plans}>
              {t("saas.plan.catalogTitle")}
            </Link>
          ) : undefined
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
        actions={
          // Истинод (на тугма): e2e ва корбар онро ҳамчун гузариш мешиносанд.
          <Link className="bh-btn" data-variant="primary" href={saasRoutes.plans}>
            {t("saas.common.action.changePlan")}
          </Link>
        }
        meta={<span>{t(`saas.subscription.hint.${data.status}`)}</span>}
      />

      {/* --- рақамҳои асосӣ --- */}
      <div className="bhsa-metrics">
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
            tone="info"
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
            tone="warning"
            label={t("saas.subscription.graceUntil")}
            value={dateText(locale, data.grace_until)}
            hint={t("saas.subscription.hint.grace_period")}
          />
        )}
      </div>

      {/* --- хусусиятҳо: Included / Upgrade required --- */}
      <Panel as="section" style={{ display: "grid", gap: 14 }}>
        <SectionTitle>{t("saas.plan.features")}</SectionTitle>
        <div className="bhsa-groups">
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
      </Panel>

      {/* --- истифода: ҳамон рақамҳои ҳамон ҷавоб --- */}
      <Panel as="section" style={{ display: "grid", gap: 16 }}>
        <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
          <SectionTitle>{t("saas.usage.title")}</SectionTitle>
          <SectionLink href={saasRoutes.usage}>{t("saas.common.action.manage")}</SectionLink>
        </div>
        <div className="bhsa-groups">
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
        </div>
      </Panel>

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
    <Panel as="section" style={{ display: "grid", gap: 12 }}>
      <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
        <SectionTitle>{t("saas.billing.invoices")}</SectionTitle>
        <SectionLink href={saasRoutes.invoices}>{t("saas.common.action.manage")}</SectionLink>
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
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("saas.billing.noInvoices")} · {t("saas.billing.noInvoicesHint")}
        </p>
      ) : (
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid" }}>
          {(query.data ?? []).map((invoice, index) => (
            <li
              key={invoice.id}
              data-invoice={invoice.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 12,
                padding: "10px 0",
                borderTop: index === 0 ? undefined : `1px solid ${bhColors.border}`,
                fontSize: 13,
              }}
            >
              <span style={{ fontWeight: 600, flex: "1 1 140px", minWidth: 0 }}>{invoice.number}</span>
              <span style={{ color: bhColors.textMuted }}>{dateText(locale, invoice.issued_at)}</span>
              {/* Сатри ХОМИ сервер — ҳеҷ `parseFloat`. */}
              <span data-amount={invoice.total} style={{ ...numericStyle, fontWeight: 600 }}>
                {moneyText(locale, invoice.total, invoice.currency)}
              </span>
              <SaasStatusBadge
                code={invoice.status}
                namespace={SAAS_NAMESPACES.invoiceStatus}
                toneMap={INVOICE_STATUS_TONES}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Сарлавҳаи бахш дар дохили панел — 15px, ҳамон андозаи корт. */
function SectionTitle({ children }: { children: string }) {
  return (
    <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>{children}</h2>
  );
}

/** Истиноди «идора кардан» дар кунҷи бахш — матни 13px бо тирча. */
function SectionLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 500 }}
    >
      {children}
      <IconForward size={14} />
    </Link>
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

  // Ранг ягона аломат нест: модули баста аломати қулф ва сарлавҳаи худро дорад.
  const Mark = enabled ? IconCheck : IconLock;
  return (
    <div className="stack" style={{ gap: 8, minWidth: 0 }}>
      <h3
        style={{
          margin: 0,
          fontSize: 12,
          fontWeight: 600,
          letterSpacing: "0.04em",
          textTransform: "uppercase",
          color: bhColors.textMuted,
        }}
      >
        {title}
      </h3>
      <ul className="bhsa-features" data-feature-group={enabled ? "included" : "upgrade"}>
        {codes.map((code) => {
          const key = featureNameKey(code);
          const label = t(key);
          return (
            <li
              key={code}
              data-feature={code}
              data-enabled={enabled ? "true" : "false"}
              style={{ color: enabled ? bhColors.text : bhColors.textMuted }}
            >
              <Mark
                size={14}
                style={{ color: enabled ? bhColors.positive : bhColors.textSubtle }}
              />
              <span>{label === key ? code : label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
