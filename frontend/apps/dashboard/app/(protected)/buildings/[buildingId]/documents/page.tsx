"use client";

// Ҳуҷҷатҳои бино (боркунӣ, нишони «махфӣ», боргирӣ, ҳазф).

import { useCallback } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { DocumentWriteBody, UUID } from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { DocumentList } from "../../../projects/_shared/attachments";
import { ErrorBox, PageHeader } from "../../../projects/_shared/state";

export default function BuildingDocumentsPage() {
  const params = useParams<{ buildingId: string }>();
  const buildingId = params.buildingId;
  const { client, hasPermission } = useAuth();
  const { t } = useT();

  const canView = hasPermission("project_document.view");
  const canUpload = hasPermission("project_document.upload") && hasPermission("file.upload");
  const canDelete = hasPermission("project_document.delete");

  const list = useCallback(
    () => client.buildingDocuments({ building: buildingId, page_size: 100 }),
    [buildingId, client]
  );
  const attach = useCallback(
    (body: DocumentWriteBody) => client.createBuildingDocument({ ...body, building: buildingId }),
    [buildingId, client]
  );
  const remove = useCallback((id: UUID) => client.deleteBuildingDocument(id), [client]);
  const download = useCallback((id: UUID) => client.buildingDocumentDownload(id), [client]);

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.documents")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/buildings/${buildingId}`, label: t("common.details") },
        ]}
      />
      {canView ? (
        <DocumentList
          canUpload={canUpload}
          canDelete={canDelete}
          category="building-documents"
          list={list}
          attach={attach}
          remove={remove}
          download={download}
        />
      ) : (
        <ErrorBox message={t("error.permission_denied")} />
      )}
    </div>
  );
}
