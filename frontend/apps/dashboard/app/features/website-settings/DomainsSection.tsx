"use client";

// Ҷадвали доменҳо: танҳо намоиш + илова + тугмаи тасдиқ (§24 — CMS-и пурра НЕ).
//
// Тасдиқ қадами ДАСТИСТ: тугма `POST /public-site/domains/{id}/verify/`-ро
// даъват мекунад ва сервер token-ро месанҷад — ҳеҷ auto-verify дар UI нест.

import React, { useId, useState } from "react";
import type { CompanyDomainDto, CompanyDomainType } from "@buildhub/types";
import { useLocale } from "../../locale";

const sectionStyle: React.CSSProperties = {
  border: "1px solid #e2e8f0",
  borderRadius: 8,
  padding: "1rem",
  marginBottom: "1rem",
};

const DOMAIN_TYPES: readonly CompanyDomainType[] = ["custom", "subdomain", "path"];

export interface DomainsSectionProps {
  domains: readonly CompanyDomainDto[];
  /** Иҷозати `public_site.manage_domain` — бе он танҳо намоиш. */
  canManage: boolean;
  onAdd: (domain: string, domainType: CompanyDomainType) => void;
  onVerify: (id: string) => void;
  busy: boolean;
}

export function DomainsSection({ domains, canManage, onAdd, onVerify, busy }: DomainsSectionProps) {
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

  return (
    <section style={sectionStyle} aria-label={t("websiteSettings.domains")}>
      <h2>{t("websiteSettings.domains")}</h2>

      {domains.length === 0 ? (
        <p>{t("websiteSettings.domain.empty")}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{t("websiteSettings.domain.name")}</th>
              <th>{t("websiteSettings.domain.type")}</th>
              <th>{t("websiteSettings.domain.state")}</th>
              <th>{t("websiteSettings.domain.primary")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {domains.map((row) => (
              <tr key={row.id}>
                <td>{row.domain}</td>
                <td>{t(`websiteSettings.domain.type.${row.domain_type}`)}</td>
                <td>{t(`websiteSettings.domain.status.${row.status}`)}</td>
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
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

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
