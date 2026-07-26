"use client";

// Ҳуҷҷатҳои лоиҳа (боркунӣ, нишони «махфӣ», боргирӣ, ҳазф).
//
// ЭЗОҲ: ҳуҷҷати махфӣ бе иҷозати `project_document.view_confidential` аз
// backend умуман намеояд (404) — бинобар ин рӯйхат худаш филтр намекунад.

import { useCallback } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { DocumentWriteBody, UUID } from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { DocumentList } from "../../_shared/attachments";
import { ErrorBox, PageHeader } from "../../_shared/state";

export default function ProjectDocumentsPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { client, hasPermission } = useAuth();
  const { t } = useT();

  const canView = hasPermission("project_document.view");
  const canUpload = hasPermission("project_document.upload") && hasPermission("file.upload");
  const canDelete = hasPermission("project_document.delete");

  const list = useCallback(
    () => client.projectDocuments({ project: projectId, page_size: 100 }),
    [client, projectId]
  );
  const attach = useCallback(
    (body: DocumentWriteBody) => client.createProjectDocument({ ...body, project: projectId }),
    [client, projectId]
  );
  const remove = useCallback((id: UUID) => client.deleteProjectDocument(id), [client]);
  const download = useCallback((id: UUID) => client.projectDocumentDownload(id), [client]);

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.documents")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/projects/${projectId}`, label: t("common.details") },
        ]}
      />
      {canView ? (
        <DocumentList
          canUpload={canUpload}
          canDelete={canDelete}
          category="project-documents"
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
