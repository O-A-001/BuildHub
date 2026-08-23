"use client";

// Истифодаи ҳудудҳо (Phase 11.10) — `GET /api/v1/usage/`.
//
// *** ФОИЗ АЗ СЕРВЕР МЕОЯД ***
// `UsageView` `percent`-и БУТУНРО худаш ҳисоб мекунад ва барои ҳудуди `null`
// онро `null` мемонад. Саҳифа онро аз нав НАМЕШУМОРАД: ду ҷои гирдкунӣ ду
// рақами гуногун медоданд ва корбар дар ду экран ду фоизи гуногунро мебинад.
//
// *** «БЕМАҲДУДИЯТ» ВА «100%» ДУ ҲОЛАТИ ҶУДОЯНД ***
// `limit === null` -> навор пур намешавад, `aria-valuemax` умуман гузошта
// намешавад («то куҷо» ҷавоб надорад) ва матни «бемаҳдудият» меояд.
// `limit === 0` бошад маънои «тамоман манъ» дорад ва сервер барои он
// `percent = 100` медиҳад — навор ПУР нишон дода мешавад. Омехта кардани онҳо
// ё ҳамаро мебаст, ё ҳамаро мекушод.
//
// *** ЧАРО БАННЕРИ `over_limit_since` ***
// Пасткунии МАҶБУРӢ (`change-plan?force=true`) маълумотро НЕСТ намекунад —
// ба ҷои он ширкат ба ҳолати «аз ҳадди план болотар» меафтад. Бе баннер
// корбар танҳо чанд навори сурхро медид ва намедонист, ки ин ҳолати
// расмии обуна аст ва аз кай давом мекунад.

import { useAuth } from "@buildhub/auth";
import type { SaasUsage } from "@buildhub/types";
import { Panel } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../features/saas/navigation";
import {
  SAAS_NAMESPACES,
  SAAS_PERMISSIONS,
  SaasErrorState,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  SaasStatusBadge,
  UsageMeter,
  bytesText,
  countText,
  dateText,
  limitNameKey,
  useSaasError,
  useSaasQuery,
  useSaasSharedStyles,
} from "../../../features/saas/shared";
import { SUBSCRIPTION_STATUS_TONES } from "../../../features/saas/shared/styles";

export default function UsagePage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.usageView}>
      <UsageBody />
    </SaasGuard>
  );
}

function UsageBody() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();
  useSaasSharedStyles();

  const query = useSaasQuery<SaasUsage>(() => client.saas.usage.overview());
  const { data } = query;

  if (query.loading && data === null) {
    return <SaasLoadingState variant="panel" rows={6} label={t("saas.common.loading")} />;
  }

  if (query.error !== null && data === null) {
    return (
      <SaasErrorState
        variant={errors.isForbidden(query.error) ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error) || null}
        onRetry={query.reload}
      />
    );
  }

  if (data === null) return null;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.usage.title")}
        subtitle={t("saas.usage.subtitle")}
        breadcrumbs={saasNavTrail("/settings/usage").map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
        badges={
          data.status === "" ? null : (
            <SaasStatusBadge
              code={data.status}
              namespace={SAAS_NAMESPACES.subscriptionStatus}
              toneMap={SUBSCRIPTION_STATUS_TONES}
              withDot
            />
          )
        }
        meta={
          // Обунаи ғайрифаъол бояд ОШКОР бошад: вагарна ширкати боздошта
          // наворҳои сабзро мебинад ва сабабро намефаҳмад.
          data.is_active ? null : (
            <span className="muted">{t("saas.subscription.hint.suspended")}</span>
          )
        }
      />

      {/* Баннери «аз ҳад болотар» — ниг. сарлавҳаи файл. */}
      {data.over_limit_since === null ? null : (
        <SaasErrorState
          variant="plan_limit"
          message={`${t("saas.usage.overLimit")}: ${data.over_limit_resources
            .map((code) => limitLabel(t, code))
            .join(", ")}`}
          hint={`${t("saas.usage.overLimitHint")} (${dateText(locale, data.over_limit_since)})`}
          compact
        />
      )}

      {data.metrics.length === 0 ? (
        <SaasErrorState variant="notFound" message={t("saas.usage.empty")} compact />
      ) : (
        <Panel as="section" className="bhsa-groups" style={{ gap: 20 }}>
          {data.metrics.map((metric) => (
            <UsageMeter
              key={metric.resource}
              metric={metric.resource}
              used={metric.current}
              limit={metric.limit}
              // Ҳаҷм воҳиди худро дорад; боқӣ — шумораи оддӣ.
              formatValue={(value) =>
                metric.unit === "bytes"
                  ? bytesText(locale, value, t)
                  : countText(locale, value)
              }
              // `over_limit`-и СЕРВЕР, на муқоисаи маҳаллӣ: он `limit === 0`-ро
              // низ дуруст мешуморад, дар ҳоле ки `used > limit`-и клиент
              // барои `0/0` ҷавоби нодуруст медод.
              hint={metric.over_limit ? t("saas.usage.overLimitHint") : undefined}
            />
          ))}
        </Panel>
      )}

      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("saas.usage.unlimited")}: {t("saas.unit.unlimited")}
      </p>
    </div>
  );
}

/** Номи ҳудуд аз луғат; коди ношинос ҳеҷ гоҳ хом намебарояд. */
function limitLabel(t: (key: string) => string, code: string): string {
  const key = limitNameKey(code);
  const label = t(key);
  return label === key ? t("saas.usage.unknownMetric") : label;
}
