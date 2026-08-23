"use client";

// Таҳрири воҳид. `PATCH /units/{id}/` ҳатман `expected_version` мефиристад
// (api-client инро худаш замима мекунад); ҳангоми 409 паёми маҳаллисозишуда
// нишон дода мешавад, маълумот аз нав гирифта мешавад ва ба корбар возеҳ
// пешниҳод мешавад, ки тағйироти худро такрор дохил кунад.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { IconBack } from "@buildhub/ui";
import { useInventoryStyles } from "../../../../components/coreStyles";
import { PageHeader } from "../../../projects/_shared/state";
import type { Unit, UnitCreateInput } from "@buildhub/types";
import { UnitForm } from "../../../../components/unit/UnitForm";
import { useApiError } from "../../../../components/unit/useApiError";
import { useRouteId } from "../../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../../components/unit/unitI18n";
import { ErrorBanner, LoadingBlock } from "../../../../components/unit/ui";

export default function EditUnitPage() {
  const unitId = useRouteId("unitId");
  const { client, hasPermission } = useAuth();
  const { t } = useUnitLocale();
  useInventoryStyles();
  const router = useRouter();
  const { error, setError, fail } = useApiError();
  const [unit, setUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);

  const load = useCallback(() => {
    if (!unitId) return;
    setLoading(true);
    client
      .unit(unitId)
      .then(setUnit)
      .catch(fail)
      .finally(() => setLoading(false));
  }, [client, unitId, fail]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (body: UnitCreateInput) => {
    if (busy || !unit) return;
    setBusy(true);
    setError(null);
    setStale(false);
    try {
      await client.updateUnit(unit.id, body, unit.row_version);
      router.push(`/units/${unit.id}`);
    } catch (raised) {
      // `fail` барои 409 `true` бармегардонад — он гоҳ сабти нав гирифта мешавад.
      if (fail(raised)) {
        setStale(true);
        load();
      }
      setBusy(false);
    }
  };

  if (!hasPermission("unit.update")) {
    return <ErrorBanner message={t("error.permission_denied")} />;
  }
  if (loading && !unit) return <LoadingBlock />;
  if (!unit) return <ErrorBanner message={error ?? t("error.not_found")} />;

  return (
    <div className="stack">
      <PageHeader
        title={`${t("dialog.editUnitTitle")}: ${unit.number}`}
        breadcrumbs={[
          { href: "/units", label: t("nav.units") },
          { href: `/units/${unit.id}`, label: unit.number },
        ]}
      >
        <Link href={`/units/${unit.id}`} className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("common.back")}
        </Link>
      </PageHeader>
      <ErrorBanner message={error} />
      {stale && (
        <div className="row">
          <span className="muted">{t("units.form.staleReloaded")}</span>
          <button type="button" className="bh-btn" data-variant="secondary" onClick={load} disabled={busy}>
            {t("units.form.reload")}
          </button>
        </div>
      )}
      <UnitForm
        key={unit.row_version}
        mode="edit"
        initial={unit}
        busy={busy}
        onSubmit={(body) => void submit(body)}
        onInvalid={setError}
        onCancel={() => router.push(`/units/${unit.id}`)}
      />
    </div>
  );
}
