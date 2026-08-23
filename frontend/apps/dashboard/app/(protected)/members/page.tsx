"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Membership } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { enumLabel, errorMessage } from "@buildhub/i18n";
import { Badge } from "@buildhub/ui";
import { useCoreSharedStyles } from "../../components/coreStyles";
import { useLocale } from "../../locale";
import { ErrorBox, Loading, PageHeader, TableEmpty } from "../projects/_shared/state";

function CellLabel({ label }: { label: string }) {
  return (
    <span className="bhcore-cell-label" aria-hidden="true">
      {label}
    </span>
  );
}

export default function MembersPage() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  useCoreSharedStyles();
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

  if (loading) return <Loading rows={4} />;
  if (error) {
    return (
      <div className="stack">
        <PageHeader title={t("nav.members")} />
        <ErrorBox message={error} />
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.members")}
        meta={
          <span>
            {t("common.total")}: {rows.length}
          </span>
        }
      />
      <div className="bhcore-table-wrap">
        <table className="bhcore-table">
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
                <td style={{ fontWeight: 500 }}>
                  <CellLabel label={t("field.user")} />
                  {m.user.full_name || m.user.email}
                </td>
                <td>
                  <CellLabel label={t("field.roles")} />
                  <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }}>
                    {m.roles.map((role) => (
                      <Badge key={role} tone="neutral">
                        {role}
                      </Badge>
                    ))}
                  </span>
                </td>
                <td>
                  <CellLabel label={t("field.status")} />
                  <Badge tone={m.status === "active" ? "success" : "muted"}>
                    {enumLabel(locale, "membershipStatus", m.status)}
                  </Badge>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <TableEmpty colSpan={3} />}
          </tbody>
        </table>
      </div>
    </div>
  );
}
