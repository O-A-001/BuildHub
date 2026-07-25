"use client";

// Галереяи медиаи лоиҳа (боркунӣ, сурати асосӣ, тартиб, ҳазф).

import { useCallback } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { MediaWriteBody, UUID } from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { MediaGallery } from "../../_shared/attachments";
import { ErrorBox, PageHeader } from "../../_shared/state";

export default function ProjectMediaPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { client, hasPermission } = useAuth();
  const { t } = useT();

  const canView = hasPermission("project_media.view");
  const canUpload = hasPermission("project_media.upload") && hasPermission("file.upload");
  const canDelete = hasPermission("project_media.delete");

  const list = useCallback(
    () => client.projectMedia({ project: projectId, page_size: 100 }),
    [client, projectId]
  );
  const attach = useCallback(
    (body: MediaWriteBody) => client.createProjectMedia({ ...body, project: projectId }),
    [client, projectId]
  );
  const remove = useCallback((id: UUID) => client.deleteProjectMedia(id), [client]);

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.media")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/projects/${projectId}`, label: t("common.details") },
        ]}
      />
      {canView ? (
        <MediaGallery
          canUpload={canUpload}
          canDelete={canDelete}
          category="project-media"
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
