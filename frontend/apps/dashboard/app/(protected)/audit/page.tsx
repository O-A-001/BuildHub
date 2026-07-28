"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { AuditEvent } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { enumLabel, errorMessage } from "@buildhub/i18n";
import { useLocale } from "../../locale";

export default function AuditPage() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<AuditEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    client
      .auditEvents()
      .then((r) => active && setRows(r.results))
      .catch((e) =>
        active && setError(e instanceof ApiClientError ? errorMessage(locale, e.code, e.message) : "…")
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [client, locale]);

  if (loading) return <div>{t("common.loading")}</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="stack">
      <h1>{t("nav.audit")}</h1>
      <table>
        <thead>
          <tr>
            <th>{t("field.occurredAt")}</th>
            <th>{t("field.action")}</th>
            <th>{t("field.entity")}</th>
            <th>{t("field.severity")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td>{new Date(a.occurred_at).toLocaleString()}</td>
              <td>{a.action}</td>
              <td>{a.entity_type}</td>
              <td>{enumLabel(locale, "auditSeverity", a.severity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
