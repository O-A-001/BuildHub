"use client";

// Таҳрири бино — `expected_version` ҳатмист, 409 бо refetch коркард мешавад.

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { bhLayout } from "@buildhub/ui";
import type { ApiErrorDetailField, Building, BuildingWriteBody } from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { apiMessage, fieldErrors, isStaleVersion } from "../../../projects/_shared/errors";
import { ErrorBox, Loading, PageHeader } from "../../../projects/_shared/state";
import { BuildingForm } from "../../../projects/_shared/BuildingForm";

export default function EditBuildingPage() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const router = useRouter();

  const [building, setBuilding] = useState<Building | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);

  const canUpdate = hasPermission("building.update");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setBuilding(await client.building(buildingId));
    } catch (err) {
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [buildingId, client, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (body: BuildingWriteBody) => {
    if (!building) return;
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      await client.updateBuilding(building.id, body, building.row_version);
      router.push(`/buildings/${building.id}`);
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
      if (isStaleVersion(err)) await load();
      setBusy(false);
    }
  };

  if (loading) return <Loading />;

  return (
    <div className="stack" style={{ maxWidth: bhLayout.readingMaxWidth }}>
      <PageHeader
        title={t("dialog.editBuildingTitle")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/buildings/${buildingId}`, label: building?.name ?? buildingId },
        ]}
      />
      <ErrorBox message={error} details={details} onRetry={() => void load()} />
      {!canUpdate ? (
        <ErrorBox message={t("error.permission_denied")} />
      ) : (
        building && (
          <BuildingForm
            key={`${building.id}-${building.row_version}`}
            initial={building}
            busy={busy}
            submitLabel={t("common.save")}
            onSubmit={(body) => void submit(body)}
            onCancel={() => router.push(`/buildings/${building.id}`)}
          />
        )
      )}
    </div>
  );
}
