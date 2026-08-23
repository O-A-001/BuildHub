"use client";

// Бахшҳои формаи танзимоти сомона (танҳо намоиш ва controlled inputs).
//
// Ҳеҷ мантиқи бизнес ин ҷо нест: ҳар бахш ҳолати форма ва `onChange`-и қисман
// мегирад; сохтани бадани дархост дар `form.ts`, даъватҳои API дар
// `WebsiteSettingsPage.tsx`.

import React, { useId } from "react";
import type { PublicSiteLocale } from "@buildhub/types";
import { PUBLIC_SITE_LOCALES } from "@buildhub/types";
import { Button, IconClose, Panel, bhColors } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { fontOptions, pathSlugUrl, subdomainUrl, type SettingsFormState } from "./form";
import { usePublicSiteStyles } from "./styles";

export type FormPatch = Partial<SettingsFormState>;

export interface SectionProps {
  form: SettingsFormState;
  onChange: (patch: FormPatch) => void;
  /** Бе иҷозати `public_site.manage` ҳамаи майдонҳо хомӯшанд. */
  disabled: boolean;
}

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
  gap: 14,
};

const sectionStyle: React.CSSProperties = { display: "grid", gap: 14 };

/** Бахши форма — панел бо сарлавҳаи 15px. */
function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  usePublicSiteStyles();
  return (
    <Panel as="section" aria-label={label} style={sectionStyle}>
      <h2 className="bhcms-section-title">{label}</h2>
      {children}
    </Panel>
  );
}

/** Зерсарлавҳа дар дохили бахш — uppercase 12px. */
function Subtitle({ children }: { children: string }) {
  return <h3 className="bhcms-subtitle">{children}</h3>;
}

function TextField({
  label,
  value,
  onChange,
  disabled,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  type?: string;
}) {
  const id = useId();
  return (
    <span className="bhcms-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}

function CheckboxField({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <span className="bhcms-check">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <label htmlFor={id}>{label}</label>
    </span>
  );
}

/** Як ранг: интихобкунак (`type=color`) + майдони матнии hex (§24). */
function ColorField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const { t } = useLocale();
  const id = useId();
  // `input type=color` танҳо `#rrggbb`-и пурраро мефаҳмад; то пур шудани матн
  // қимати ҷориро нигоҳ медорем, вагарна браузер онро ба сиёҳ мепартофт.
  const pickerValue = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000";
  return (
    <span className="bhcms-field">
      <label htmlFor={id}>{label}</label>
      <span style={{ display: "flex", gap: 8 }}>
        <input
          type="color"
          style={{ width: 44, flex: "0 0 auto", padding: 4 }}
          aria-label={`${label} — ${t("websiteSettings.colorPicker")}`}
          value={pickerValue}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        <input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
    </span>
  );
}

function FontField({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <span className="bhcms-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {fontOptions(value).map((font) => (
          <option key={font} value={font}>
            {font}
          </option>
        ))}
      </select>
    </span>
  );
}

export function BrandingSection({
  form,
  onChange,
  disabled,
  onUploadLogo,
  uploadError,
}: SectionProps & {
  /** Боркунии логотип тавассути pipeline-и мавҷудаи files (presign → PUT → complete). */
  onUploadLogo: (file: File) => void;
  uploadError: string | null;
}) {
  const { t } = useLocale();
  const uploadId = useId();
  return (
    <Section label={t("websiteSettings.branding")}>
      <div style={gridStyle}>
        <TextField
          label={t("websiteSettings.siteName")}
          value={form.siteName}
          disabled={disabled}
          onChange={(value) => onChange({ siteName: value })}
        />
        <TextField
          label={t("websiteSettings.tagline")}
          value={form.tagline}
          disabled={disabled}
          onChange={(value) => onChange({ tagline: value })}
        />
      </div>

      <Subtitle>{t("websiteSettings.colors")}</Subtitle>
      <div style={gridStyle}>
        <ColorField
          label={t("websiteSettings.color.primary")}
          value={form.primaryColor}
          disabled={disabled}
          onChange={(value) => onChange({ primaryColor: value })}
        />
        <ColorField
          label={t("websiteSettings.color.secondary")}
          value={form.secondaryColor}
          disabled={disabled}
          onChange={(value) => onChange({ secondaryColor: value })}
        />
        <ColorField
          label={t("websiteSettings.color.accent")}
          value={form.accentColor}
          disabled={disabled}
          onChange={(value) => onChange({ accentColor: value })}
        />
        <ColorField
          label={t("websiteSettings.color.background")}
          value={form.backgroundColor}
          disabled={disabled}
          onChange={(value) => onChange({ backgroundColor: value })}
        />
        <ColorField
          label={t("websiteSettings.color.surface")}
          value={form.surfaceColor}
          disabled={disabled}
          onChange={(value) => onChange({ surfaceColor: value })}
        />
        <ColorField
          label={t("websiteSettings.color.text")}
          value={form.textColor}
          disabled={disabled}
          onChange={(value) => onChange({ textColor: value })}
        />
      </div>

      <Subtitle>{t("websiteSettings.fonts")}</Subtitle>
      <div style={gridStyle}>
        <FontField
          label={t("websiteSettings.font.heading")}
          value={form.headingFont}
          disabled={disabled}
          onChange={(value) => onChange({ headingFont: value })}
        />
        <FontField
          label={t("websiteSettings.font.body")}
          value={form.bodyFont}
          disabled={disabled}
          onChange={(value) => onChange({ bodyFont: value })}
        />
      </div>

      <Subtitle>{t("websiteSettings.logo")}</Subtitle>
      <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <span className="bhcms-field" style={{ flex: "1 1 220px" }}>
          <label htmlFor={uploadId}>{t("websiteSettings.logoUpload")}</label>
          <input
            id={uploadId}
            type="file"
            accept="image/*"
            disabled={disabled}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUploadLogo(file);
              // Ҳамон файлро дубора интихоб кардан мумкин бошад.
              event.target.value = "";
            }}
          />
        </span>
        {/* На UUID-и хушк, балки ҳолати фаҳмо: бор шуд → «Нигоҳ доштан» лозим. */}
        {form.logo !== null ? (
          <span
            role="status"
            style={{ fontSize: 13, fontWeight: 600, color: bhColors.positive }}
          >
            {t("websiteSettings.logoReady")}
          </span>
        ) : (
          <span className="muted" style={{ fontSize: 13 }}>
            {t("websiteSettings.logoNone")}
          </span>
        )}
        {form.logo !== null && !disabled ? (
          <Button
            variant="ghost"
            size="sm"
            icon={<IconClose size={14} />}
            onClick={() => onChange({ logo: null })}
          >
            {t("websiteSettings.logoClear")}
          </Button>
        ) : null}
        {uploadError ? (
          <span role="alert" className="error" style={{ fontWeight: 600, fontSize: 12 }}>
            {uploadError}
          </span>
        ) : null}
      </div>
    </Section>
  );
}

export function ContactsSection({ form, onChange, disabled }: SectionProps) {
  const { t } = useLocale();
  return (
    <Section label={t("websiteSettings.contacts")}>
      <div style={gridStyle}>
        <TextField
          label={t("websiteSettings.contact.phone")}
          value={form.phone}
          disabled={disabled}
          onChange={(value) => onChange({ phone: value })}
        />
        <TextField
          label={t("websiteSettings.contact.email")}
          value={form.email}
          disabled={disabled}
          onChange={(value) => onChange({ email: value })}
        />
        <TextField
          label={t("field.address")}
          value={form.address}
          disabled={disabled}
          onChange={(value) => onChange({ address: value })}
        />
        <TextField
          label={t("websiteSettings.contact.whatsapp")}
          value={form.whatsapp}
          disabled={disabled}
          onChange={(value) => onChange({ whatsapp: value })}
        />
        <TextField
          label={t("websiteSettings.contact.telegram")}
          value={form.telegram}
          disabled={disabled}
          onChange={(value) => onChange({ telegram: value })}
        />
        <TextField
          label={t("websiteSettings.contact.instagram")}
          value={form.instagram}
          disabled={disabled}
          onChange={(value) => onChange({ instagram: value })}
        />
        <TextField
          label={t("websiteSettings.contact.facebook")}
          value={form.facebook}
          disabled={disabled}
          onChange={(value) => onChange({ facebook: value })}
        />
        <TextField
          label={t("websiteSettings.contact.youtube")}
          value={form.youtube}
          disabled={disabled}
          onChange={(value) => onChange({ youtube: value })}
        />
      </div>
    </Section>
  );
}

export function LocalesSection({ form, onChange, disabled }: SectionProps) {
  const { t } = useLocale();
  const defaultId = useId();

  const toggleLocale = (code: PublicSiteLocale, checked: boolean) => {
    const next = checked
      ? [...form.supportedLocales, code]
      : form.supportedLocales.filter((item) => item !== code);
    // Тартибро мувофиқи PUBLIC_SITE_LOCALES устувор нигоҳ медорем.
    const ordered = PUBLIC_SITE_LOCALES.filter((item) => next.includes(item));
    if (ordered.length === 0) return; // ақаллан як забон — қатъиян
    const patch: FormPatch = { supportedLocales: ordered };
    if (!ordered.includes(form.defaultLocale)) {
      // Забони пешфарз бояд ∈ supported монад (қоидаи backend §4).
      const fallback = ordered[0];
      if (fallback !== undefined) patch.defaultLocale = fallback;
    }
    onChange(patch);
  };

  return (
    <Section label={t("websiteSettings.locales")}>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {PUBLIC_SITE_LOCALES.map((code) => {
          const checked = form.supportedLocales.includes(code);
          const lastOne = checked && form.supportedLocales.length === 1;
          return (
            <CheckboxField
              key={code}
              label={t(`locale.${code}`)}
              checked={checked}
              disabled={disabled || lastOne}
              onChange={(value) => toggleLocale(code, value)}
            />
          );
        })}
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("websiteSettings.localeRequired")}
      </p>
      <span className="bhcms-field" style={{ maxWidth: 280 }}>
        <label htmlFor={defaultId}>{t("websiteSettings.defaultLocale")}</label>
        <select
          id={defaultId}
          value={form.defaultLocale}
          disabled={disabled}
          onChange={(event) => onChange({ defaultLocale: event.target.value as PublicSiteLocale })}
        >
          {form.supportedLocales.map((code) => (
            <option key={code} value={code}>
              {t(`locale.${code}`)}
            </option>
          ))}
        </select>
      </span>
    </Section>
  );
}

export function SeoSection({ form, onChange, disabled }: SectionProps) {
  const { t } = useLocale();
  return (
    <Section label={t("websiteSettings.seo")}>
      <div style={gridStyle}>
        <TextField
          label={t("websiteSettings.seo.title")}
          value={form.seoTitle}
          disabled={disabled}
          onChange={(value) => onChange({ seoTitle: value })}
        />
        <TextField
          label={t("websiteSettings.seo.description")}
          value={form.seoDescription}
          disabled={disabled}
          onChange={(value) => onChange({ seoDescription: value })}
        />
        <TextField
          label={t("websiteSettings.seo.keywords")}
          value={form.seoKeywords}
          disabled={disabled}
          onChange={(value) => onChange({ seoKeywords: value })}
        />
      </div>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <CheckboxField
          label={t("websiteSettings.seo.robotsIndex")}
          checked={form.robotsIndex}
          disabled={disabled}
          onChange={(value) => onChange({ robotsIndex: value })}
        />
        <CheckboxField
          label={t("websiteSettings.seo.robotsFollow")}
          checked={form.robotsFollow}
          disabled={disabled}
          onChange={(value) => onChange({ robotsFollow: value })}
        />
      </div>
    </Section>
  );
}

export function AddressingSection({ form, onChange, disabled }: SectionProps) {
  const { t } = useLocale();
  const subUrl = subdomainUrl(form.subdomain);
  const pathUrl = pathSlugUrl(form.pathSlug);
  return (
    <Section label={t("websiteSettings.addressing")}>
      <div style={gridStyle}>
        <TextField
          label={t("websiteSettings.subdomain")}
          value={form.subdomain}
          disabled={disabled}
          onChange={(value) => onChange({ subdomain: value })}
        />
        <TextField
          label={t("websiteSettings.pathSlug")}
          value={form.pathSlug}
          disabled={disabled}
          onChange={(value) => onChange({ pathSlug: value })}
        />
      </div>
      {/* URL-и пурра — танҳо намоиш, то маъмур бидонад сомона дар куҷо мебарояд. */}
      <p className="muted" style={{ margin: 0, fontSize: 13, overflowWrap: "anywhere" }}>
        {t("websiteSettings.fullUrl")}: {subUrl !== "" ? <code>{subUrl}</code> : null}{" "}
        {pathUrl !== "" ? <code>{pathUrl}</code> : null}
      </p>
    </Section>
  );
}
