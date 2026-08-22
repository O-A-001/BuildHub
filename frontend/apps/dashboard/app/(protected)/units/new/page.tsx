"use client";

// Сохтани воҳиди нав. `POST /units/` версия талаб намекунад (объект ҳанӯз нест),
// вале ҳамаи майдонҳо аз ҳамон формае меоянд, ки барои таҳрир истифода мешавад.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { UnitCreateInput } from "@buildhub/types";
import { UnitForm } from "../../../components/unit/UnitForm";
import { useApiError } from "../../../components/unit/useApiError";
import { useUnitLocale } from "../../../components/unit/unitI18n";

export default function NewUnitPage() {
  const { client, hasPermission } = useAuth();
  const { t } = useUnitLocale();
  const router = useRouter();
  const { error, setError, fail } = useApiError();
  const [busy, setBusy] = useState(false);

  if (!hasPermission("unit.create")) {
    return <div className="error">{t("error.permission_denied")}</div>;
  }

  const submit = async (body: UnitCreateInput) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await client.createUnit(body);
      router.push(`/units/${created.id}`);
    } catch (raised) {
      fail(raised);
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>{t("dialog.createUnitTitle")}</h1>
        <Link href="/units">{t("units.common.backToList")}</Link>
      </div>
      {error && <div role="alert" className="error">{error}</div>}
      <UnitForm
        mode="create"
        busy={busy}
        onSubmit={(body) => void submit(body)}
        onInvalid={setError}
        onCancel={() => router.push("/units")}
      />
    </div>
  );
}
