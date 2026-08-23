"use client";

// Ҷадвали доменҳо: намоиш + илова + тасдиқи DNS + фаъолкунии дастӣ.
//
// Тасдиқ ба сервер меравад: он сабти `TXT`-и зонаи домейнро мехонад. Барои
// ҳамин ин ҷо дастури DNS нишон дода мешавад — бе он корбар намедонад, ки
// чиро дар куҷо гузорад ва тасдиқ ҳеҷ гоҳ гузашта наметавонад.
//
// 【Ваъдаи дурӯғ дода намешавад】Тасдиқи DNS домейнро ФАЪОЛ намекунад. Он
// танҳо моликиятро исбот мекунад; барои хизматрасонии воқеӣ ҳанӯз танзими
// `server_name` ва сертификат лозим аст, ки платформа онҳоро ХУДКОР насб
// намекунад. Барои ҳамин `verified` алоҳида нишон дода мешавад ва тугмаи
// «Фаъол кардан» бо огоҳии ошкоро меояд.

import React, { useId, useState } from "react";
import type {
  CompanyDomainDto,
  CompanyDomainType,
} from "@buildhub/types";
import { Badge, Button, IconAdd, Panel, type BhTone } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { usePublicSiteStyles } from "./styles";

/** Оҳанги ҳолати домейн — ранг танҳо матни ҳолатро такрор мекунад. */
const DOMAIN_STATUS_TONES: Readonly<Record<string, BhTone>> = {
  pending: "neutral",
  verified: "info",
  active: "success",
  failed: "danger",
  disabled: "muted",
};

const DOMAIN_TYPES: readonly CompanyDomainType[] = ["custom", "subdomain", "path"];

export interface DomainsSectionProps {
  domains: readonly CompanyDomainDto[];
  /** Иҷозати `public_site.manage_domain` — бе он танҳо намоиш. */
  canManage: boolean;
  onAdd: (domain: string, domainType: CompanyDomainType) => void;
  onVerify: (id: string) => void;
  /** `verified` → `active`: эълони оператор, ки nginx/TLS насб шудааст. */
  onActivate: (id: string) => void;
  busy: boolean;
}

export function DomainsSection({
  domains,
  canManage,
  onAdd,
  onVerify,
  onActivate,
  busy,
}: DomainsSectionProps) {
  const { t } = useLocale();
  usePublicSiteStyles();
  const [domain, setDomain] = useState("");
  const [domainType, setDomainType] = useState<CompanyDomainType>("custom");
  const domainId = useId();
  const typeId = useId();

  const submit = () => {
    const trimmed = domain.trim().toLowerCase();
    if (trimmed === "") return;
    onAdd(trimmed, domainType);
    setDomain("");
  };

  // Дастури DNS танҳо то фаъол шудани домейн лозим аст — пас аз он он
  // танҳо ғавғои визуалӣ мешавад.
  const needSetup = domains.filter(
    (row) => row.dns_instructions !== null && row.status !== "active"
  );

  return (
    <Panel as="section" aria-label={t("websiteSettings.domains")} style={{ display: "grid", gap: 14 }}>
      <h2 className="bhcms-section-title">{t("websiteSettings.domains")}</h2>

      {domains.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("websiteSettings.domain.empty")}
        </p>
      ) : (
        <div className="bhcms-table-wrap">
          <table className="bhcms-table">
            <thead>
              <tr>
                <th scope="col">{t("websiteSettings.domain.name")}</th>
                <th scope="col">{t("websiteSettings.domain.type")}</th>
                <th scope="col">{t("websiteSettings.domain.state")}</th>
                <th scope="col">{t("websiteSettings.domain.tls")}</th>
                <th scope="col">{t("websiteSettings.domain.primary")}</th>
                <th scope="col">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {domains.map((row) => (
                <tr key={row.id}>
                  <td>
                    <CellLabel>{t("websiteSettings.domain.name")}</CellLabel>
                    <strong style={{ overflowWrap: "anywhere" }}>{row.domain}</strong>
                  </td>
                  <td>
                    <CellLabel>{t("websiteSettings.domain.type")}</CellLabel>
                    <span>{t(`websiteSettings.domain.type.${row.domain_type}`)}</span>
                  </td>
                  <td>
                    <CellLabel>{t("websiteSettings.domain.state")}</CellLabel>
                    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                      <Badge tone={DOMAIN_STATUS_TONES[row.status] ?? "neutral"} withDot>
                        {t(`websiteSettings.domain.status.${row.status}`)}
                      </Badge>
                      {row.failure_reason !== "" ? (
                        <span className="muted" style={{ fontSize: 12 }}>
                          {t(`websiteSettings.domain.reason.${row.failure_reason}`)}
                        </span>
                      ) : null}
                    </span>
                  </td>
                  <td>
                    <CellLabel>{t("websiteSettings.domain.tls")}</CellLabel>
                    <span>{t(`websiteSettings.domain.tls.${row.tls_status}`)}</span>
                  </td>
                  <td>
                    <CellLabel>{t("websiteSettings.domain.primary")}</CellLabel>
                    <span>{row.is_primary ? t("common.yes") : t("common.no")}</span>
                  </td>
                  <td>
                    <CellLabel>{t("common.actions")}</CellLabel>
                    <span className="bhcms-toolbar">
                      {canManage && (row.status === "pending" || row.status === "failed") ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          aria-label={`${t("websiteSettings.domain.verify")}: ${row.domain}`}
                          onClick={() => onVerify(row.id)}
                        >
                          {t("websiteSettings.domain.verify")}
                        </Button>
                      ) : null}
                      {canManage && row.status === "verified" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          aria-label={`${t("websiteSettings.domain.activate")}: ${row.domain}`}
                          onClick={() => onActivate(row.id)}
                        >
                          {t("websiteSettings.domain.activate")}
                        </Button>
                      ) : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {needSetup.length > 0 ? (
        <div style={{ display: "grid", gap: 8 }}>
          {needSetup.map((row) => {
            const dns = row.dns_instructions;
            if (dns === null) return null;
            return (
              <details key={row.id} className="bhcms-note" data-kind="info">
                <summary style={{ fontWeight: 600 }}>
                  {`${t("websiteSettings.domain.dnsTitle")}: ${row.domain}`}
                </summary>
                <p className="muted" style={{ margin: "8px 0" }}>
                  {t("websiteSettings.domain.dnsHint")}
                </p>
                <ol style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 10 }}>
                  <li>
                    <p style={{ margin: "0 0 4px", fontWeight: 600 }}>
                      {t("websiteSettings.domain.dns.txtStep")}
                    </p>
                    <DnsRecords
                      type={dns.txt_record_type}
                      name={dns.txt_record_name}
                      value={dns.txt_record_value}
                    />
                  </li>
                  <li>
                    <p style={{ margin: "0 0 4px", fontWeight: 600 }}>
                      {t("websiteSettings.domain.dns.targetStep")}
                    </p>
                    <DnsRecords
                      type={dns.target_record_type}
                      name={dns.target_record_name}
                      value={dns.target_record_value}
                    />
                    {dns.apex_requires_a_record ? (
                      <p style={{ margin: "6px 0 0" }}>{t("websiteSettings.domain.dns.apexWarning")}</p>
                    ) : null}
                  </li>
                </ol>
                <p className="muted" style={{ margin: "8px 0 0" }}>
                  {t("websiteSettings.domain.dns.propagationHint")}
                </p>
                <p className="muted" style={{ margin: "4px 0 0" }}>
                  {row.last_checked_at === null
                    ? t("websiteSettings.domain.notChecked")
                    : `${t("websiteSettings.domain.lastChecked")}: ${row.last_checked_at}`}
                </p>
                {row.status === "verified" ? (
                  <p style={{ margin: "6px 0 0", fontWeight: 600 }}>
                    {t("websiteSettings.domain.activateWarning")}
                  </p>
                ) : null}
              </details>
            );
          })}
        </div>
      ) : null}

      {canManage ? (
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "flex-end",
            flexWrap: "wrap",
            paddingTop: 12,
            borderTop: "1px solid var(--bh-border)",
          }}
        >
          <span className="bhcms-field" style={{ flex: "1 1 220px" }}>
            <label htmlFor={domainId}>{t("websiteSettings.domain.name")}</label>
            <input
              id={domainId}
              type="text"
              value={domain}
              disabled={busy}
              onChange={(event) => setDomain(event.target.value)}
            />
          </span>
          <span className="bhcms-field" style={{ flex: "0 1 200px" }}>
            <label htmlFor={typeId}>{t("websiteSettings.domain.type")}</label>
            <select
              id={typeId}
              value={domainType}
              disabled={busy}
              onChange={(event) => setDomainType(event.target.value as CompanyDomainType)}
            >
              {DOMAIN_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`websiteSettings.domain.type.${value}`)}
                </option>
              ))}
            </select>
          </span>
          <Button
            variant="secondary"
            icon={<IconAdd size={16} />}
            disabled={busy || domain.trim() === ""}
            onClick={submit}
          >
            {t("websiteSettings.domain.add")}
          </Button>
        </div>
      ) : null}
    </Panel>
  );
}

/** Тамғаи ячейка барои намуди КОРТӢ (≤720px); дар миз пинҳон аст. */
function CellLabel({ children }: { children: string }) {
  return (
    <span className="bhcms-cell-label" aria-hidden="true">
      {children}
    </span>
  );
}

/** Се сабти DNS — навъ, ном, қимат — ҳамчун рӯйхати тавсифӣ бо мономатн. */
function DnsRecords({ type, name, value }: { type: string; name: string; value: string }) {
  const { t } = useLocale();
  const rows: ReadonlyArray<[string, string]> = [
    [t("websiteSettings.domain.dns.recordType"), type],
    [t("websiteSettings.domain.dns.recordName"), name],
    [t("websiteSettings.domain.dns.recordValue"), value],
  ];
  return (
    <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "4px 12px" }}>
      {rows.map(([label, text]) => (
        <React.Fragment key={label}>
          <dt className="muted" style={{ fontSize: 12 }}>
            {label}
          </dt>
          <dd style={{ margin: 0 }}>
            <code className="bhcms-mono">{text}</code>
          </dd>
        </React.Fragment>
      ))}
    </dl>
  );
}
