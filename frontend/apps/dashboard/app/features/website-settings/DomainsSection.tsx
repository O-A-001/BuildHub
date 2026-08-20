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
import { useLocale } from "../../locale";

const sectionStyle: React.CSSProperties = {
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "1rem",
  marginBottom: "1rem",
};

const codeStyle: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  background: "#f1f5f9",
  padding: "0.1rem 0.3rem",
  borderRadius: 4,
  wordBreak: "break-all",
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
    <section style={sectionStyle} aria-label={t("websiteSettings.domains")}>
      <h2>{t("websiteSettings.domains")}</h2>

      {domains.length === 0 ? (
        <p>{t("websiteSettings.domain.empty")}</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("websiteSettings.domain.name")}</th>
                <th>{t("websiteSettings.domain.type")}</th>
                <th>{t("websiteSettings.domain.state")}</th>
                <th>{t("websiteSettings.domain.tls")}</th>
                <th>{t("websiteSettings.domain.primary")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {domains.map((row) => (
                <tr key={row.id}>
                  <td>{row.domain}</td>
                  <td>{t(`websiteSettings.domain.type.${row.domain_type}`)}</td>
                  <td>
                    {t(`websiteSettings.domain.status.${row.status}`)}
                    {row.failure_reason !== "" ? (
                      <>
                        {" — "}
                        <span>{t(`websiteSettings.domain.reason.${row.failure_reason}`)}</span>
                      </>
                    ) : null}
                  </td>
                  <td>{t(`websiteSettings.domain.tls.${row.tls_status}`)}</td>
                  <td>{row.is_primary ? t("common.yes") : t("common.no")}</td>
                  <td>
                    {canManage && (row.status === "pending" || row.status === "failed") ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${t("websiteSettings.domain.verify")}: ${row.domain}`}
                        onClick={() => onVerify(row.id)}
                      >
                        {t("websiteSettings.domain.verify")}
                      </button>
                    ) : null}
                    {canManage && row.status === "verified" ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`${t("websiteSettings.domain.activate")}: ${row.domain}`}
                        onClick={() => onActivate(row.id)}
                      >
                        {t("websiteSettings.domain.activate")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {needSetup.length > 0 ? (
        <div style={{ marginTop: "0.75rem" }}>
          {needSetup.map((row) => {
            const dns = row.dns_instructions;
            if (dns === null) return null;
            return (
              <details key={row.id} style={{ marginBottom: "0.5rem" }}>
                <summary>{`${t("websiteSettings.domain.dnsTitle")}: ${row.domain}`}</summary>
                <p>{t("websiteSettings.domain.dnsHint")}</p>
                <ol>
                  <li>
                    <p>{t("websiteSettings.domain.dns.txtStep")}</p>
                    <dl>
                      <dt>{t("websiteSettings.domain.dns.recordType")}</dt>
                      <dd style={codeStyle}>{dns.txt_record_type}</dd>
                      <dt>{t("websiteSettings.domain.dns.recordName")}</dt>
                      <dd style={codeStyle}>{dns.txt_record_name}</dd>
                      <dt>{t("websiteSettings.domain.dns.recordValue")}</dt>
                      <dd style={codeStyle}>{dns.txt_record_value}</dd>
                    </dl>
                  </li>
                  <li>
                    <p>{t("websiteSettings.domain.dns.targetStep")}</p>
                    <dl>
                      <dt>{t("websiteSettings.domain.dns.recordType")}</dt>
                      <dd style={codeStyle}>{dns.target_record_type}</dd>
                      <dt>{t("websiteSettings.domain.dns.recordName")}</dt>
                      <dd style={codeStyle}>{dns.target_record_name}</dd>
                      <dt>{t("websiteSettings.domain.dns.recordValue")}</dt>
                      <dd style={codeStyle}>{dns.target_record_value}</dd>
                    </dl>
                    {dns.apex_requires_a_record ? (
                      <p>{t("websiteSettings.domain.dns.apexWarning")}</p>
                    ) : null}
                  </li>
                </ol>
                <p>{t("websiteSettings.domain.dns.propagationHint")}</p>
                <p>
                  {row.last_checked_at === null
                    ? t("websiteSettings.domain.notChecked")
                    : `${t("websiteSettings.domain.lastChecked")}: ${row.last_checked_at}`}
                </p>
                {row.status === "verified" ? (
                  <p>{t("websiteSettings.domain.activateWarning")}</p>
                ) : null}
              </details>
            );
          })}
        </div>
      ) : null}

      {canManage ? (
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", marginTop: "0.75rem" }}>
          <span style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            <label htmlFor={domainId}>{t("websiteSettings.domain.name")}</label>
            <input
              id={domainId}
              type="text"
              value={domain}
              disabled={busy}
              onChange={(event) => setDomain(event.target.value)}
            />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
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
          <button type="button" disabled={busy || domain.trim() === ""} onClick={submit}>
            {t("websiteSettings.domain.add")}
          </button>
        </div>
      ) : null}
    </section>
  );
}
