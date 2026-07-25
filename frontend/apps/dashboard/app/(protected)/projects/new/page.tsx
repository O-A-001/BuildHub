"use client";

// Сохтани лоиҳаи нав. Ҳангоми сохтан `expected_version` лозим нест — он танҳо
// барои тағйири сабти мавҷуда ҳатмист.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { ApiErrorDetailField, ProjectWriteBody } from "@buildhub/types";
import { useT } from "../../../components/i18nExtra";
import { apiMessage, fieldErrors } from "../_shared/errors";
import { ErrorBox, PageHeader } from "../_shared/state";
import { ProjectForm } from "../_shared/ProjectForm";

export default function NewProjectPage() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const router = useRouter();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);

  const canCreate = hasPermission("project.create");

  const submit = async (body: ProjectWriteBody) => {
    setBusy(true);
    setError(null);
    setDetails([]);
    try {
      const created = await client.createProject(body);
      router.push(`/projects/${created.id}`);
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title={t("dialog.createProjectTitle")}
        breadcrumbs={[{ href: "/projects", label: t("nav.projects") }]}
      />
      {canCreate ? (
        <>
          <ErrorBox message={error} details={details} />
          <ProjectForm
            busy={busy}
            submitLabel={t("common.create")}
            onSubmit={(body) => void submit(body)}
            onCancel={() => router.push("/projects")}
          />
        </>
      ) : (
        <ErrorBox message={t("error.permission_denied")} />
      )}
    </div>
  );
}
