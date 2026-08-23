"use client";

// Танзимоти ширкат (Phase 11) — `GET/PATCH /api/v1/companies/current/`.
//
// Се бахши саҳифа маҳз ҳамон се қадами онбординганд ва ҳамон майдонҳоро
// мехонанд: `company_profile` (маълумоти асосӣ), `regional` (минтақа/асъор/
// забон) ва `branding`. Ин такрор нест — саҳифаи танзимот ҳамон ҳолатро БАЪД
// аз онбординг идора мекунад.
//
// *** ДУ ИҶОЗАТИ ГУНОГУН ***
// `CurrentCompanyView` барои `GET` рамзи `company.view` ва барои `PATCH`
// рамзи `company.manage_settings`-ро талаб мекунад. Реестри навигатсия
// бошад `company.manage`-ро дорад (он «оё банд дар меню бошад»-ро ҳал
// мекунад). Аз ин рӯ гейти саҳифа `company.manage` мемонад, вале ФОРМА
// алоҳида бо `company.manage_settings` баста мешавад — вагарна корбар
// формаро пур мекард ва ҳангоми нигоҳ доштан 403 мегирифт.
//
// *** ЧАРО БРЕНДИНГ ИН ҶО ФОРМА НЕСТ ***
// Логотип ва рангҳо ба `PublicSiteSettings` тааллуқ доранд, на ба `Company`
// (`_branding_applied`-и онбординг маҳз ҳамон ҷоро мехонад) ва сарҳади онҳо
// `/public-site/…` аст, ки саҳифаи худро дорад (`/settings/website`).
// Нусхаи дуюми ҳамон форма ду манбаи ҳақиқат месохт; ба ҷои он ин ҷо истинод
// ҳаст.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { LOCALES } from "@buildhub/i18n";
import type { CompanyProfile, CompanyUpdateBody } from "@buildhub/types";
import { Button, IconForward, Panel, bhColors, bhFont } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { saasNavTrail, type SaasNavTrailItem } from "../../../features/saas/navigation";
import {
  EMPTY_TEXT,
  SAAS_PERMISSIONS,
  SaasErrorState,
  SaasField,
  SaasGuard,
  SaasLoadingState,
  SaasPageHeader,
  dateText,
  saasControlStyle,
  useSaasError,
  useSaasMutation,
  useSaasQuery,
} from "../../../features/saas/shared";

/** Рамзи иҷозати НАВИШТАН — он аз `company.manage`-и меню ФАРҚ мекунад. */
const MANAGE_SETTINGS = "company.manage_settings";

export default function CompanySettingsPage() {
  return (
    <SaasGuard code={SAAS_PERMISSIONS.companyManage}>
      <CompanySettingsBody />
    </SaasGuard>
  );
}

function CompanySettingsBody() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useLocale();
  const errors = useSaasError();

  const canEdit = hasPermission(MANAGE_SETTINGS);

  const query = useSaasQuery<CompanyProfile>(() => client.saas.company.current());
  const { data, setData } = query;

  const [form, setForm] = useState<CompanyUpdateBody>({});
  const [saved, setSaved] = useState(false);

  // Форма аз ҷавоби сервер пур мешавад — ва ТАНҲО вақте ки ID иваз шавад.
  // Ҳар боркунии такрорӣ вагарна вуруди нимкораи корбарро мешуст.
  useEffect(() => {
    if (data === null) return;
    setForm({
      name: data.name,
      legal_name: data.legal_name,
      registration_number: data.registration_number,
      tax_number: data.tax_number,
      phone: data.phone,
      email: data.email,
      website: data.website,
      timezone: data.timezone,
      base_currency: data.base_currency,
      default_language: data.default_language,
    });
  }, [data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useSaasMutation((body: CompanyUpdateBody) => client.saas.company.update(body), {
    onSuccess: (result: CompanyProfile) => {
      setData(result);
      setSaved(true);
    },
  });

  const setField = useCallback(<K extends keyof CompanyUpdateBody>(
    key: K,
    value: CompanyUpdateBody[K]
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setSaved(false);
  }, []);

  if (query.loading && data === null) {
    return <SaasLoadingState variant="panel" rows={8} label={t("saas.common.loading")} />;
  }

  if (query.error !== null && data === null) {
    return (
      <SaasErrorState
        variant={errors.isForbidden(query.error) ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        onRetry={query.reload}
      />
    );
  }

  if (data === null) return null;

  const fieldErrors = errors.fieldErrors(save.error);

  return (
    <div className="stack" style={{ gap: 16 }}>
      <SaasPageHeader
        title={t("saas.company.title")}
        subtitle={t("saas.company.subtitle")}
        breadcrumbs={saasNavTrail("/settings/company").map((item: SaasNavTrailItem) => ({
          label: t(item.labelKey),
          href: item.href ?? undefined,
        }))}
      />

      <form
        className="stack"
        style={{ gap: 16 }}
        onSubmit={(event) => {
          event.preventDefault();
          void save.mutate(form);
        }}
      >
        <Panel as="section" style={{ display: "grid", gap: 14 }}>
          <SectionTitle>{t("saas.company.section.general")}</SectionTitle>

          <SaasField
            label={t("saas.company.field.name")}
            htmlFor="company-name"
            required
            error={fieldErrors.name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="company-name"
                value={form.name ?? ""}
                disabled={!canEdit}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                style={saasControlStyle(invalid)}
                onChange={(event) => setField("name", event.target.value)}
              />
            )}
          </SaasField>

          <SaasField
            label={t("saas.company.field.legalName")}
            htmlFor="company-legal-name"
            error={fieldErrors.legal_name}
          >
            {({ describedBy, invalid }) => (
              <input
                id="company-legal-name"
                value={form.legal_name ?? ""}
                disabled={!canEdit}
                aria-describedby={describedBy}
                style={saasControlStyle(invalid)}
                onChange={(event) => setField("legal_name", event.target.value)}
              />
            )}
          </SaasField>

          {/* `slug` ва `status` ТАНҲО-ХОНИШанд (`read_only_fields`) — майдони
              таҳрир барои онҳо ваъдаи дурӯғ мебуд. */}
          <div
            className="row"
            style={{
              gap: 24,
              flexWrap: "wrap",
              padding: "12px 14px",
              borderRadius: 8,
              background: bhColors.surfaceMuted,
              border: `1px solid ${bhColors.border}`,
            }}
          >
            <p className="stack" style={{ gap: 2, margin: 0, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: bhColors.textMuted }}>
                {t("saas.company.field.slug")}
              </span>
              <span data-testid="company-slug" style={{ fontWeight: 600 }}>
                {data.slug || EMPTY_TEXT}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>
                {t("saas.company.hint.slug")}
              </span>
            </p>
            <p className="stack" style={{ gap: 2, margin: 0, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: bhColors.textMuted }}>
                {t("saas.company.field.status")}
              </span>
              <span style={{ fontWeight: 600 }}>{data.status || EMPTY_TEXT}</span>
              <span className="muted" style={{ fontSize: 12 }}>
                {dateText(locale, data.created_at)}
              </span>
            </p>
          </div>

          <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            <SaasField
              label={t("saas.company.field.registrationNumber")}
              htmlFor="company-registration"
              style={{ flex: "1 1 200px" }}
              error={fieldErrors.registration_number}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-registration"
                  value={form.registration_number ?? ""}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("registration_number", event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.company.field.taxNumber")}
              htmlFor="company-tax"
              style={{ flex: "1 1 200px" }}
              error={fieldErrors.tax_number}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-tax"
                  value={form.tax_number ?? ""}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("tax_number", event.target.value)}
                />
              )}
            </SaasField>
          </div>

          <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            <SaasField
              label={t("saas.company.field.phone")}
              htmlFor="company-phone"
              style={{ flex: "1 1 180px" }}
              error={fieldErrors.phone}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-phone"
                  value={form.phone ?? ""}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("phone", event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.company.field.email")}
              htmlFor="company-email"
              style={{ flex: "1 1 200px" }}
              error={fieldErrors.email}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-email"
                  type="email"
                  value={form.email ?? ""}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("email", event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.company.field.website")}
              htmlFor="company-website"
              style={{ flex: "1 1 200px" }}
              error={fieldErrors.website}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-website"
                  value={form.website ?? ""}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("website", event.target.value)}
                />
              )}
            </SaasField>
          </div>
        </Panel>

        <Panel as="section" style={{ display: "grid", gap: 14 }}>
          <SectionTitle>{t("saas.company.section.regional")}</SectionTitle>

          <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
            <SaasField
              label={t("saas.company.field.timezone")}
              htmlFor="company-timezone"
              style={{ flex: "1 1 200px" }}
              error={fieldErrors.timezone}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-timezone"
                  value={form.timezone ?? ""}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("timezone", event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.company.field.currency")}
              htmlFor="company-currency"
              style={{ flex: "1 1 120px" }}
              error={fieldErrors.base_currency}
            >
              {({ describedBy, invalid }) => (
                <input
                  id="company-currency"
                  value={form.base_currency ?? ""}
                  maxLength={3}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) => setField("base_currency", event.target.value)}
                />
              )}
            </SaasField>

            <SaasField
              label={t("saas.company.field.language")}
              htmlFor="company-language"
              style={{ flex: "1 1 160px" }}
              error={fieldErrors.default_language}
            >
              {({ describedBy, invalid }) => (
                <select
                  id="company-language"
                  value={form.default_language ?? "tg"}
                  disabled={!canEdit}
                  aria-describedby={describedBy}
                  style={saasControlStyle(invalid)}
                  onChange={(event) =>
                    setField("default_language", event.target.value as "tg" | "ru")
                  }
                >
                  {/* Танҳо `tg`/`ru`: `Company.default_language` ҳамон ду
                      қиматро мегирад, ҳарчанд UI забони сеюм дорад. */}
                  {LOCALES.filter((code) => code === "tg" || code === "ru").map((code) => (
                    <option key={code} value={code}>
                      {t(`locale.${code}`)}
                    </option>
                  ))}
                </select>
              )}
            </SaasField>
          </div>
        </Panel>

        <Panel as="section" style={{ display: "grid", gap: 8 }}>
          <SectionTitle>{t("saas.company.section.branding")}</SectionTitle>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("saas.company.hint.branding")}
          </p>
          <p style={{ margin: 0 }}>
            <Link
              href="/settings/website"
              style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 500 }}
            >
              {t("saas.company.brandingLink")}
              <IconForward size={14} />
            </Link>
          </p>
        </Panel>

        {save.error !== null ? (
          <SaasErrorState
            variant={errors.isBusinessRule(save.error) ? "businessRule" : "error"}
            message={errors.message(save.error)}
            requestId={errors.requestId(save.error)}
            compact
          />
        ) : null}

        {saved ? (
          <p role="status" style={{ margin: 0 }}>
            {t("saas.company.saved")}
          </p>
        ) : null}

        <div className="row">
          <Button type="submit" variant="primary" disabled={!canEdit || save.loading}>
            {save.loading ? t("saas.common.saving") : t("saas.common.action.save")}
          </Button>
        </div>

        {canEdit ? null : (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("saas.common.requiredPermission")}: <code>{MANAGE_SETTINGS}</code>
          </p>
        )}
      </form>
    </div>
  );
}

/** Сарлавҳаи бахши форма — 15px, дар дохили панел. */
function SectionTitle({ children }: { children: string }) {
  return (
    <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>{children}</h2>
  );
}
