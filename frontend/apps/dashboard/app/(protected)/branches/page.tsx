"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Branch } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { errorMessage } from "@buildhub/i18n";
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
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="stack">
      <h1>{t("nav.branches")}</h1>
      <table>
        <thead>
          <tr>
            <th>Ном</th>
            <th>Код</th>
            <th>Ҳолат</th>
            <th>Бош офис</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td>{b.name}</td>
              <td>{b.code}</td>
              <td>{b.status}</td>
              <td>{b.is_head_office ? "✓" : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
