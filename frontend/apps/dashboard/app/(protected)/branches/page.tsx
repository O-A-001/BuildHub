"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Branch } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { enumLabel, errorMessage } from "@buildhub/i18n";
import { useLocale } from "../../locale";

export default function BranchesPage() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<Branch[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    client
      .branches()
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
  if (error) return <div role="alert" className="error">{error}</div>;

  return (
    <div className="stack">
      <h1>{t("nav.branches")}</h1>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("field.name")}</th>
              <th>{t("field.code")}</th>
              <th>{t("field.status")}</th>
              <th>{t("field.headOffice")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>{b.name}</td>
                <td>{b.code}</td>
                <td>{enumLabel(locale, "branchStatus", b.status)}</td>
                <td>{b.is_head_office ? t("common.yes") : t("common.no")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
