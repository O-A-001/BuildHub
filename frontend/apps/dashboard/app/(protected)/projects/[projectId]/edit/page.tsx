"use client";

// Таҳрири лоиҳа.
//
// Ҳар PATCH `expected_version` мефиристад (`client.updateProject` онро худаш
// илова мекунад). Ҳангоми 409 `stale_version` паёми маҳаллӣ нишон дода шуда,
// сабт аз нав бор мешавад — то корбар версияи нави онро бинад.

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { bhLayout } from "@buildhub/ui";
import type { ApiErrorDetailField, Project, ProjectWriteBody } from "@buildhub/types";
import { useT } from "../../../../components/i18nExtra";
import { apiMessage, fieldErrors, isStaleVersion } from "../../_shared/errors";
import { ErrorBox, Loading, PageHeader } from "../../_shared/state";
import { ProjectForm } from "../../_shared/ProjectForm";

export default function EditProjectPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const router = useRouter();

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);

  const canUpdate = hasPermission("project.update");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setProject(await client.project(projectId));
    } catch (err) {
      setError(apiMessage(locale, err));
    } finally {
      setLoading(false);
    }
  }, [client, locale, projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (body: ProjectWriteBody) => {
    if (!project) return;
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      await client.updateProject(project.id, body, project.row_version);
      router.push(`/projects/${project.id}`);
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
        title={t("dialog.editProjectTitle")}
        breadcrumbs={[
          { href: "/projects", label: t("nav.projects") },
          { href: `/projects/${projectId}`, label: project?.name ?? projectId },
        ]}
      />
      <ErrorBox message={error} details={details} onRetry={() => void load()} />
      {!canUpdate ? (
        <ErrorBox message={t("error.permission_denied")} />
      ) : (
        project && (
          <ProjectForm
            // `key` версияро дар бар мегирад: баъди refetch форма бо маълумоти
            // нав аз нав сохта мешавад.
            key={`${project.id}-${project.row_version}`}
            initial={project}
            busy={busy}
            submitLabel={t("common.save")}
            onSubmit={(body) => void submit(body)}
            onCancel={() => router.push(`/projects/${project.id}`)}
          />
        )
      )}
    </div>
  );
}
