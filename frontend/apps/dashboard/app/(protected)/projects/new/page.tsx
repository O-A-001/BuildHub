"use client";

// Сохтани лоиҳаи нав. Ҳангоми сохтан `expected_version` лозим нест — он танҳо
// барои тағйири сабти мавҷуда ҳатмист.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import { bhLayout } from "@buildhub/ui";
import type { ApiErrorDetailField, ProjectWriteBody } from "@buildhub/types";
import { useT } from "../../../components/i18nExtra";
import { apiMessage, fieldErrors, planLimitDetail, type PlanLimitDetail } from "../_shared/errors";
import { ErrorBox, PageHeader } from "../_shared/state";
import { ProjectForm } from "../_shared/ProjectForm";

export default function NewProjectPage() {
  const { client, hasPermission } = useAuth();
  const { t, locale } = useT();
  const router = useRouter();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ApiErrorDetailField[]>([]);
  const [planLimit, setPlanLimit] = useState<PlanLimitDetail | null>(null);

  const canCreate = hasPermission("project.create");

  const submit = async (body: ProjectWriteBody) => {
    setBusy(true);
    setError(null);
    setDetails([]);
    setPlanLimit(null);
    try {
      const created = await client.createProject(body);
      router.push(`/projects/${created.id}`);
    } catch (err) {
      setError(apiMessage(locale, err));
      setDetails(fieldErrors(err));
      setPlanLimit(planLimitDetail(err));
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ maxWidth: bhLayout.readingMaxWidth }}>
      <PageHeader
        title={t("dialog.createProjectTitle")}
        breadcrumbs={[{ href: "/projects", label: t("nav.projects") }]}
      />
      {canCreate ? (
        <>
          <ErrorBox message={error} details={details} planLimit={planLimit} />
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
