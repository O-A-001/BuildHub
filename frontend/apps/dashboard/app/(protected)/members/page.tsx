"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Membership } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { enumLabel, errorMessage } from "@buildhub/i18n";
import { useLocale } from "../../locale";

export default function MembersPage() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const [rows, setRows] = useState<Membership[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    client
      .memberships()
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
      <h1>{t("nav.members")}</h1>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("field.user")}</th>
              <th>{t("field.roles")}</th>
              <th>{t("field.status")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td>{m.user.full_name || m.user.email}</td>
                <td>{m.roles.join(", ")}</td>
                <td>{enumLabel(locale, "membershipStatus", m.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
