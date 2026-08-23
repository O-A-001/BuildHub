"use client";

// Реквизитҳои ҳисоббаробаркунӣ — `GET/PUT /api/v1/billing/profile/` (P0-2).
//
// *** ЧАРО НАБУДАНИ ИН ФОРМА ГАРДИШИ ҲИСОБНОМАРО МЕБАСТ ***
// `services_billing.require_profile` бе профил ҳисобнома НАМЕБАРОРАД, ва
// `GET /billing/profile/` барои ширкати бе профил коди МАХСУСИ
// `422 billing_profile_required` мебарорад. Backend онро ошкоро ҳамчун «UI
// бояд ҳамон формаро кушояд» тавсиф мекунад (`views_billing.py`) — вале форма
// вуҷуд надошт. Дар натиҷа корбар хатои тарҷумашударо мехонд («аввал профилро
// пур кунед») ва ҳеҷ ҷое надошт, ки онро пур кунад.
//
// *** ЧАРО 422 ИН ҶО ХАТО ҲИСОБ НАМЕШАВАД ***
// Он ҳолати МУНТАЗИРАИ ширкати нав аст, на нокомии сервер. Аз ин рӯ fetcher
// онро ба `{ profile: null }` табдил медиҳад ва саҳифа ба ҷои «хатогӣ рӯй
// дод» даъвати ошкори «реквизитҳоро пур кунед»-ро нишон медиҳад. Ҳамаи
// хатоҳои ДИГАР ҳамоно боло мебароянд.
//
// *** ЧАРО ФОРМА ДАР ҲАМОН ҶОЙ АСТ, НА ДАР ДИАЛОГ ***
// Ин ҳашт майдони матнист, ки якҷоя хонда мешаванд ва дар экрани 390px
// диалог онҳоро ба қуттии тангу ғелонда мепечонд. Панели ҷойивазкунанда ҳам
// дар мобил ва ҳам дар мизи корӣ ҳамон як сохторро нигоҳ медорад.
//
// *** ЧАРО ВАЛЮТА РӮЙХАТИ САХТКОДШУДА НЕСТ ***
// `SUPPORTED_CURRENCIES` дар backend зиндагӣ мекунад
// (`apps/common/utils/money.py`) ва ҳеҷ сарҳад онро ба frontend намедиҳад.
// Нусхаи дуюми рӯйхат дар мизоҷ рӯзи илова шудани валютаи нав хомӯшона кӯҳна
// мемонд. Аз ин рӯ майдон матнист ва қарори ниҳоиро СЕРВЕР мегӯяд —
// `upsert_profile` валютаи ношиносро бо `details.field = "currency"` рад
// мекунад ва хато маҳз дар паҳлӯи ҳамон майдон меафтад.

import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { BillingProfile, BillingProfileWriteBody } from "@buildhub/types";
import { Button, Panel, bhColors, bhFont } from "@buildhub/ui";
import { useLocale } from "../../locale";
import {
  EMPTY_TEXT,
  SAAS_PERMISSIONS,
  SaasErrorState,
  SaasField,
  SaasLoadingState,
  isBillingProfileMissingError,
  saasControlStyle,
  useSaasError,
  useSaasMutation,
  useSaasQuery,
} from "./shared";

/** Ҷавоби `GET`, ки ҳолати «ҳанӯз нест»-ро аз «ҳанӯз бор нашуд» ҶУДО мекунад. */
interface ProfileState {
  profile: BillingProfile | null;
}

/** Шакли форма — ҳамон ҳашт майдони `BillingProfileWriteSerializer`. */
interface ProfileForm {
  legal_name: string;
  tax_id: string;
  billing_email: string;
  address: string;
  city: string;
  country: string;
  currency: string;
  notes: string;
}

/** Валютаи пешфарзи худи МОДЕЛ (`BillingProfile.currency`), на тахмини UI. */
const DEFAULT_CURRENCY = "TJS";

function toForm(profile: BillingProfile | null): ProfileForm {
  return {
    legal_name: profile?.legal_name ?? "",
    tax_id: profile?.tax_id ?? "",
    billing_email: profile?.billing_email ?? "",
    address: profile?.address ?? "",
    city: profile?.city ?? "",
    country: profile?.country ?? "",
    currency: profile?.currency ?? DEFAULT_CURRENCY,
    notes: profile?.notes ?? "",
  };
}

export function BillingProfileSection() {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const errors = useSaasError();

  const canManage = hasPermission(SAAS_PERMISSIONS.billingManage);

  const query = useSaasQuery<ProfileState>(async () => {
    try {
      return { profile: await client.saas.billing.profile() };
    } catch (raised: unknown) {
      // Ширкати НАВ — на хато. Ниг. сарлавҳаи файл.
      if (isBillingProfileMissingError(raised)) return { profile: null };
      throw raised;
    }
  });

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(() => toForm(null));
  const [saved, setSaved] = useState(false);

  const save = useSaasMutation(
    (body: BillingProfileWriteBody) => client.saas.billing.updateProfile(body),
    {
      onSuccess: (next: BillingProfile) => {
        query.setData({ profile: next });
        setEditing(false);
        setSaved(true);
      },
    }
  );

  const profile = query.data?.profile ?? null;

  const startEditing = useCallback(() => {
    setForm(toForm(query.data?.profile ?? null));
    setSaved(false);
    save.reset();
    setEditing(true);
  }, [query.data, save]);

  const onSubmit = useCallback(() => {
    void save.mutate({
      // *** ЧАРО ВЕРСИЯ АЗ `query.data` МЕОЯД, НА АЗ ҲОЛАТИ ФОРМА ***
      //
      // Реквизити ҳисобнома ҳуҷҷати молиявист ва backend `expected_version`-ро
      // ҲАТМӢ талаб мекунад (§32): бе он ду маъмури ҳамзамон хомӯшона аз болои
      // ҳам менавиштанд.
      //
      // Профили ҳанӯз НАБУДА `0` мегирад — ҳамон қарордоди сервер, ки барои
      // «сохтан» ва «навсозӣ» ЯК роҳ мемонад.
      //
      // Қимат аз ҷавоби ОХИРИНИ сервер гирифта мешавад, на аз нусхаи вақти
      // кушодани форма: пас аз ҳар нигоҳдорӣ `query.setData` версияи навро
      // мегузорад, ва таҳрири дуюм бе аз нав боркунӣ кор мекунад.
      expected_version: query.data?.profile?.row_version ?? 0,
      legal_name: form.legal_name.trim(),
      tax_id: form.tax_id.trim(),
      billing_email: form.billing_email.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      country: form.country.trim(),
      // Backend худаш `upper()` мекунад, вале фиристодани шакли ниҳоӣ ба
      // корбар маҳз ҳамон чизеро нишон медиҳад, ки нигоҳ дошта шуд.
      currency: form.currency.trim().toUpperCase(),
      notes: form.notes.trim(),
    });
  }, [form, query.data, save]);

  const fieldErrors = errors.fieldErrors(save.error);
  // Ҳисобномаи бе номи ҳуқуқӣ ҳуҷҷати нопурра аст — ҳамон ҷумлаи
  // `services_billing.require_profile`.
  const canSubmit = form.legal_name.trim() !== "" && !save.loading;

  if (query.loading && query.data === null) {
    return <SaasLoadingState variant="inline" rows={3} label={t("saas.common.loading")} />;
  }

  if (query.error !== null && query.data === null) {
    return (
      <SaasErrorState
        variant={errors.isForbidden(query.error) ? "forbidden" : "error"}
        message={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        onRetry={query.reload}
        compact
      />
    );
  }

  return (
    <Panel as="section" style={{ display: "grid", gap: 10 }} data-testid="billing-profile">
      <div className="row" style={{ justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: bhFont.size.cardTitle, fontWeight: 600 }}>
          {t("saas.billing.profile")}
        </h2>
        {canManage && !editing ? (
          <Button variant="secondary" size="sm" data-testid="billing-profile-edit" onClick={startEditing}>
            {profile === null ? t("saas.billing.profileFill") : t("saas.billing.profileEdit")}
          </Button>
        ) : null}
      </div>

      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t("saas.billing.profileHint")}
      </p>

      {editing ? (
        <ProfileFields
          form={form}
          fieldErrors={fieldErrors}
          pending={save.loading}
          onChange={(patch) => setForm((previous) => ({ ...previous, ...patch }))}
        />
      ) : profile === null ? (
        <div className="stack" style={{ gap: 4 }} data-testid="billing-profile-missing">
          <strong>{t("saas.billing.profileMissing")}</strong>
          <span className="muted" style={{ fontSize: 13 }}>
            {t("saas.billing.profileMissingHint")}
          </span>
        </div>
      ) : (
        <dl style={{ margin: 0, display: "grid" }}>
          <Row label={t("saas.billing.legalName")} value={profile.legal_name} />
          <Row label={t("saas.billing.taxId")} value={profile.tax_id} />
          <Row label={t("saas.billing.contactEmail")} value={profile.billing_email} />
          <Row label={t("saas.billing.address")} value={profile.address} />
          <Row label={t("saas.billing.city")} value={profile.city} />
          <Row label={t("saas.billing.country")} value={profile.country} />
          <Row label={t("saas.billing.currency")} value={profile.currency} />
          <Row label={t("saas.billing.notes")} value={profile.notes} />
        </dl>
      )}

      {editing ? (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <Button
            variant="primary"
            data-testid="billing-profile-save"
            onClick={onSubmit}
            disabled={!canSubmit}
          >
            {save.loading ? t("saas.common.saving") : t("saas.common.action.save")}
          </Button>
          <Button
            variant="secondary"
            data-testid="billing-profile-cancel"
            onClick={() => setEditing(false)}
            disabled={save.loading}
          >
            {t("saas.common.action.cancel")}
          </Button>
        </div>
      ) : null}

      {saved && !editing ? (
        <p role="status" style={{ margin: 0, fontWeight: 600 }}>
          {t("saas.billing.profileSaved")}
        </p>
      ) : null}

      {/*
        Хатои УМУМӢ (не аз майдон) — масалан 403 ё нокомии шабака. Хатои
        майдонӣ дар паҳлӯи ҳамон майдон меистад ва ин ҷо такрор намешавад.
      */}
      {save.error === null || Object.keys(fieldErrors).length > 0 ? null : (
        <p data-testid="billing-profile-error" role="alert" className="error" style={{ margin: 0 }}>
          {errors.message(save.error)}
        </p>
      )}
    </Panel>
  );
}

interface ProfileFieldsProps {
  form: ProfileForm;
  fieldErrors: Record<string, string>;
  pending: boolean;
  onChange: (patch: Partial<ProfileForm>) => void;
}

function ProfileFields({ form, fieldErrors, pending, onChange }: ProfileFieldsProps) {
  const { t } = useLocale();

  return (
    <div
      className="stack"
      style={{
        gap: 10,
        // Ду сутун дар экрани васеъ ва як сутун дар мобил — бе ҳеҷ
        // `matchMedia`-и JS, ки дар 390px `isMobile:false` медод.
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
      }}
    >
      <SaasField
        label={t("saas.billing.legalName")}
        htmlFor="profile-legal-name"
        hint={t("saas.billing.legalNameHint")}
        error={fieldErrors.legal_name}
        required
      >
        {({ describedBy, invalid }) => (
          <input
            id="profile-legal-name"
            data-testid="profile-legal-name"
            type="text"
            value={form.legal_name}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ legal_name: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField
        label={t("saas.billing.taxId")}
        htmlFor="profile-tax-id"
        error={fieldErrors.tax_id}
      >
        {({ describedBy, invalid }) => (
          <input
            id="profile-tax-id"
            data-testid="profile-tax-id"
            type="text"
            value={form.tax_id}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ tax_id: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField
        label={t("saas.billing.contactEmail")}
        htmlFor="profile-billing-email"
        hint={t("saas.billing.contactEmailHint")}
        error={fieldErrors.billing_email}
      >
        {({ describedBy, invalid }) => (
          <input
            id="profile-billing-email"
            data-testid="profile-billing-email"
            type="email"
            value={form.billing_email}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ billing_email: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField
        label={t("saas.billing.address")}
        htmlFor="profile-address"
        error={fieldErrors.address}
      >
        {({ describedBy, invalid }) => (
          <input
            id="profile-address"
            data-testid="profile-address"
            type="text"
            value={form.address}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ address: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField label={t("saas.billing.city")} htmlFor="profile-city" error={fieldErrors.city}>
        {({ describedBy, invalid }) => (
          <input
            id="profile-city"
            data-testid="profile-city"
            type="text"
            value={form.city}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ city: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField
        label={t("saas.billing.country")}
        htmlFor="profile-country"
        error={fieldErrors.country}
      >
        {({ describedBy, invalid }) => (
          <input
            id="profile-country"
            data-testid="profile-country"
            type="text"
            value={form.country}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ country: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField
        label={t("saas.billing.currency")}
        htmlFor="profile-currency"
        hint={t("saas.billing.currencyHint")}
        error={fieldErrors.currency}
      >
        {({ describedBy, invalid }) => (
          <input
            id="profile-currency"
            data-testid="profile-currency"
            type="text"
            maxLength={3}
            value={form.currency}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ currency: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>

      <SaasField label={t("saas.billing.notes")} htmlFor="profile-notes" error={fieldErrors.notes}>
        {({ describedBy, invalid }) => (
          <textarea
            id="profile-notes"
            data-testid="profile-notes"
            rows={2}
            value={form.notes}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            disabled={pending}
            onChange={(event) => onChange({ notes: event.target.value })}
            style={saasControlStyle(invalid)}
          />
        )}
      </SaasField>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        padding: "6px 0",
        borderBottom: `1px solid ${bhColors.border}`,
        fontSize: 13,
      }}
    >
      <dt style={{ margin: 0, color: bhColors.textMuted }}>{label}</dt>
      <dd style={{ margin: 0, fontWeight: 600, textAlign: "right", overflowWrap: "anywhere" }}>
        {value || EMPTY_TEXT}
      </dd>
    </div>
  );
}
