"use client";

// Сохтани воҳиди нав. `POST /units/` версия талаб намекунад (объект ҳанӯз нест),
// вале ҳамаи майдонҳо аз ҳамон формае меоянд, ки барои таҳрир истифода мешавад.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { IconBack } from "@buildhub/ui";
import { useInventoryStyles } from "../../../components/coreStyles";
import { PageHeader } from "../../projects/_shared/state";
import type { UnitCreateInput } from "@buildhub/types";
import { UnitForm } from "../../../components/unit/UnitForm";
import { useApiError } from "../../../components/unit/useApiError";
import { useUnitLocale } from "../../../components/unit/unitI18n";
import { ErrorBanner } from "../../../components/unit/ui";

export default function NewUnitPage() {
  const { client, hasPermission } = useAuth();
  const { t } = useUnitLocale();
  useInventoryStyles();
  const router = useRouter();
  const { error, setError, fail } = useApiError();
  const [busy, setBusy] = useState(false);

  if (!hasPermission("unit.create")) {
    return <ErrorBanner message={t("error.permission_denied")} />;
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
      <PageHeader
        title={t("dialog.createUnitTitle")}
        breadcrumbs={[{ href: "/units", label: t("nav.units") }]}
      >
        <Link href="/units" className="bh-btn" data-variant="ghost">
          <IconBack size={16} />
          {t("units.common.backToList")}
        </Link>
      </PageHeader>
      <ErrorBanner message={error} />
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
