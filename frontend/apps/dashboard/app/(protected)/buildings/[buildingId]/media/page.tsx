"use client";

// Галереяи медиаи бино.
//
// ЭЗОҲ: барои Бино ҳамон рамзҳои иҷозати `project_media.*` истифода мешаванд —
// дар `apps/permissions/constants.py` рамзҳои алоҳидаи `building_media.*` нест.

import { useCallback } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { MediaWriteBody, UUID } from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { MediaGallery } from "../../../projects/_shared/attachments";
import { ErrorBox, PageHeader } from "../../../projects/_shared/state";

export default function BuildingMediaPage() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t } = useT();

  const canView = hasPermission("project_media.view");
  const canUpload = hasPermission("project_media.upload") && hasPermission("file.upload");
  const canDelete = hasPermission("project_media.delete");

  const list = useCallback(
    () => client.buildingMedia({ building: buildingId, page_size: 100 }),
    [buildingId, client]
  );
  const attach = useCallback(
    (body: MediaWriteBody) => client.createBuildingMedia({ ...body, building: buildingId }),
    [buildingId, client]
  );
  const remove = useCallback((id: UUID) => client.deleteBuildingMedia(id), [client]);

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.media")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/buildings/${buildingId}`, label: t("common.details") },
        ]}
      />
      {canView ? (
        <MediaGallery
          canUpload={canUpload}
          canDelete={canDelete}
          category="building-media"
          list={list}
          attach={attach}
          remove={remove}
        />
      ) : (
        <ErrorBox message={t("error.permission_denied")} />
      )}
    </div>
  );
}
