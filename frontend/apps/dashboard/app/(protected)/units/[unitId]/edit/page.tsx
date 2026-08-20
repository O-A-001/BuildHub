"use client";

// Таҳрири воҳид. `PATCH /units/{id}/` ҳатман `expected_version` мефиристад
// (api-client инро худаш замима мекунад); ҳангоми 409 паёми маҳаллисозишуда
// нишон дода мешавад, маълумот аз нав гирифта мешавад ва ба корбар возеҳ
// пешниҳод мешавад, ки тағйироти худро такрор дохил кунад.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { Unit, UnitCreateInput } from "@buildhub/types";
import { UnitForm } from "../../../../components/unit/UnitForm";
import { useApiError } from "../../../../components/unit/useApiError";
import { useRouteId } from "../../../../components/unit/useRouteId";
import { useUnitLocale } from "../../../../components/unit/unitI18n";

export default function EditUnitPage() {
  const unitId = useRouteId("unitId");
  const { client, hasPermission } = useAuth();
  const { t } = useUnitLocale();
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
    return <div className="error">{t("error.permission_denied")}</div>;
  }
  if (loading && !unit) return <div>{t("common.loading")}</div>;
  if (!unit) return <div role="alert" className="error">{error ?? t("error.not_found")}</div>;

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>
          {t("dialog.editUnitTitle")}: {unit.number}
        </h1>
        <Link href={`/units/${unit.id}`}>{t("common.back")}</Link>
      </div>
      {error && <div role="alert" className="error">{error}</div>}
      {stale && (
        <div className="row">
          <span className="muted">{t("units.form.staleReloaded")}</span>
          <button type="button" onClick={load} disabled={busy}>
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
