"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Branch } from "@buildhub/types";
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

export default function BranchesPage() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  useCoreSharedStyles();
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

  if (loading) return <Loading rows={4} />;
  if (error) {
    return (
      <div className="stack">
        <PageHeader title={t("nav.branches")} />
        <ErrorBox message={error} />
      </div>
    );
  }

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.branches")}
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
              <th>{t("field.name")}</th>
              <th>{t("field.code")}</th>
              <th>{t("field.status")}</th>
              <th>{t("field.headOffice")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td style={{ fontWeight: 500 }}>
                  <CellLabel label={t("field.name")} />
                  {b.name}
                </td>
                <td>
                  <CellLabel label={t("field.code")} />
                  <code>{b.code}</code>
                </td>
                <td>
                  <CellLabel label={t("field.status")} />
                  <Badge tone={b.status === "active" ? "success" : "muted"}>
                    {enumLabel(locale, "branchStatus", b.status)}
                  </Badge>
                </td>
                <td>
                  <CellLabel label={t("field.headOffice")} />
                  {b.is_head_office ? t("common.yes") : t("common.no")}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <TableEmpty colSpan={4} />}
          </tbody>
        </table>
      </div>
    </div>
  );
}
