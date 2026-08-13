"use client";

// Журнали аудити САТҲИ ПЛАТФОРМА.
//
// *** ЧАРО ФАҚАТ СЕ ФИЛТР ***
// `PlatformAuditView` маҳз `action`, `severity` ва `company`-ро мехонад.
// Ҳар калиди дигар (масалан бозаи сана) хомӯшона нодида гирифта мешавад ва
// оператор фикр мекард, ки филтр кор кард — рӯйхати ноқис бошад ба хулосаи
// нодуруст дар таҳқиқи ҳодиса мебурд. Аз ин рӯ форма маҳз ҳамон серо дорад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { useCallback, useEffect, useState } from "react";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import type { PlatformAuditEvent } from "@buildhub/types";
import { usePlatformAuth } from "../../auth";
import { orDash, shortId } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import { useLocale } from "../../locale";

const SEVERITIES = ["info", "notice", "warning", "critical"] as const;

export default function AuditPage() {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();

  const [rows, setRows] = useState<PlatformAuditEvent[]>([]);
  const [action, setAction] = useState("");
  const [severity, setSeverity] = useState("");
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorKey(null);
    try {
      const data = await client.platform.audit.list({
        action: action.trim() === "" ? undefined : action.trim(),
        severity: severity === "" ? undefined : severity,
        company: company.trim() === "" ? undefined : company.trim(),
        page_size: 50,
      });
      setRows(data.results);
    } catch (error) {
      setRows([]);
      setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [action, client, company, locale, severity]);

  useEffect(() => {
    void load();
    // Танҳо ҳангоми боркунӣ: филтрҳо бо тугмаи ошкор татбиқ мешаванд, то ҳар
    // ҳарфи навишташуда як дархости `platform_read` нахӯрад.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  return (
    <section>
      <h1>{t("platform.audit.title")}</h1>
      <p className="muted">{t("platform.audit.subtitle")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="audit-action">{t("platform.audit.filter.action")}</label>
          <input
            id="audit-action"
            type="text"
            value={action}
            onChange={(event) => setAction(event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="audit-severity">{t("platform.audit.filter.severity")}</label>
          <select
            id="audit-severity"
            value={severity}
            onChange={(event) => setSeverity(event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {SEVERITIES.map((code) => (
              <option key={code} value={code}>
                {platformStatusLabel(locale, "auditSeverity", code)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="audit-company">{t("platform.audit.filter.company")}</label>
          <input
            id="audit-company"
            type="text"
            value={company}
            onChange={(event) => setCompany(event.target.value)}
          />
        </div>

        <button type="button" onClick={() => void load()}>
          {t("platform.common.action.apply")}
        </button>
      </div>

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {!loading && rows.length === 0 && errorKey === null ? (
        <p className="muted">{t("platform.common.noResults")}</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.audit.column.occurredAt")}</th>
                <th>{t("platform.audit.column.action")}</th>
                <th>{t("platform.audit.column.severity")}</th>
                <th>{t("platform.audit.column.source")}</th>
                <th>{t("platform.audit.column.company")}</th>
                <th>{t("platform.audit.column.actor")}</th>
                <th>{t("platform.audit.column.entity")}</th>
                <th>{t("platform.audit.column.reason")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{formatDateTime(locale, row.occurred_at)}</td>
                  <td>{row.action}</td>
                  <td>{platformStatusLabel(locale, "auditSeverity", row.severity)}</td>
                  <td>{platformStatusLabel(locale, "auditSource", row.source)}</td>
                  <td title={row.company_id ?? ""}>
                    {row.company_id === null
                      ? t("platform.audit.noCompany")
                      : shortId(row.company_id)}
                  </td>
                  <td title={row.actor_id ?? ""}>{shortId(row.actor_id)}</td>
                  <td>{orDash(row.entity_label === "" ? row.entity_type : row.entity_label)}</td>
                  <td>{orDash(row.reason)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
