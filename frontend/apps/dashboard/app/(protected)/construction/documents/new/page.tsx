"use client";

// Сохтани ҳуҷҷат — `POST /api/v1/construction/documents/`.
//
// *** ЧАРО МАЙДОНИ «ҲОЛАТ» ДАР ФОРМА НЕСТ ***
// `ConstructionDocumentCreateSerializer` `status`-ро УМУМАН қабул намекунад:
// ҳуҷҷати нав ҳамеша `draft` мешавад ва ҳар гузариш amali ҷудогонаи худро
// дорад (матритсаи гузариш дар `services_document`). Майдони «ҳолат» дар форма
// ба корбар ваъдаи дурӯғ медод — ва сервер онро хомӯшона нодида мегирифт.
//
// *** ЧАРО ИН ҶО `expected_version` НЕСТ ***
// Сатр ҳанӯз вуҷуд надорад — қулфи optimistic ба сатри МАВҶУД тааллуқ дорад.
// Ҳар mutation-и минбаъда (таҳрир, ревизия, тасдиқ) онро ҳатман мефиристад.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import {
  CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES,
  CONSTRUCTION_DOCUMENT_DISCIPLINES,
  CONSTRUCTION_DOCUMENT_TYPES,
  type ConstructionDocument,
  type ConstructionDocumentConfidentiality,
  type ConstructionDocumentCreateBody,
  type ConstructionDocumentDiscipline,
  type ConstructionDocumentType,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  ConstructionErrorState,
  ConstructionField,
  ConstructionPageHeader,
  controlStyle,
  useConstructionError,
  useConstructionMutation,
} from "../../../../features/construction/shared";
import {
  CodeSelect,
  ProjectSelect,
} from "../../../../features/construction/docs/components/DocsPrimitives";
import {
  DOCS_PERMISSIONS,
  docsRoutes,
} from "../../../../features/construction/docs/constants";
import { useProjectNames } from "../../../../features/construction/docs/hooks";
import { useDocsText } from "../../../../features/construction/docs/messages";

export default function ConstructionDocumentCreatePage() {
  const { client, hasPermission } = useAuth();
  const { t } = useLocale();
  const dt = useDocsText();
  const errors = useConstructionError();
  const router = useRouter();

  const canManage = hasPermission(DOCS_PERMISSIONS.manage);
  const projects = useProjectNames(canManage);

  const [project, setProject] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [docType, setDocType] = useState<string>("drawing");
  const [discipline, setDiscipline] = useState<string>("general");
  const [confidentiality, setConfidentiality] = useState<string>("internal");

  const create = useConstructionMutation<[ConstructionDocumentCreateBody], ConstructionDocument>(
    (body) => client.construction.documents.create(body),
    {
      onSuccess: (created) => {
        router.push(docsRoutes.document(created.id));
      },
    }
  );

  if (!canManage) {
    return (
      <div className="stack" style={{ gap: 16 }}>
        <ConstructionPageHeader
          title={t("construction.documents.createTitle")}
          backHref={docsRoutes.documents}
        />
        <ConstructionErrorState variant="forbidden" requiredPermission={DOCS_PERMISSIONS.manage} />
      </div>
    );
  }

  // Хатоҳои майдонҳо аз ҳамон ҷавоби сервер меоянд ва дар назди МАЙДОН нишон
  // дода мешаванд — паёми умумии «маълумот нодуруст» корбарро маҷбур мекард
  // тамоми формаро аз нав хонад.
  const fieldErrors = errors.fieldErrors(create.error);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void create.mutate({
      project,
      document_number: documentNumber,
      title,
      description,
      doc_type: docType as ConstructionDocumentType,
      discipline: discipline as ConstructionDocumentDiscipline,
      confidentiality: confidentiality as ConstructionDocumentConfidentiality,
    });
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.documents.createTitle")}
        backHref={docsRoutes.documents}
        breadcrumbs={[
          { label: t("construction.documents.title"), href: docsRoutes.documents },
          { label: t("construction.documents.createTitle") },
        ]}
      />

      <form onSubmit={submit} className="stack" style={{ gap: 14, maxWidth: 720 }} noValidate>
        <ProjectSelect
          id="document-create-project"
          value={project}
          onChange={setProject}
          options={projects.options}
          loading={projects.loading}
          loadFailed={projects.options.length === 0 && !projects.loading}
          required
          error={fieldErrors.project}
        />

        <ConstructionField
          label={t("construction.documents.field.documentNumber")}
          htmlFor="document-create-number"
          required
          error={fieldErrors.document_number}
        >
          {({ describedBy, invalid }) => (
            <input
              id="document-create-number"
              type="text"
              maxLength={64}
              value={documentNumber}
              onChange={(event) => setDocumentNumber(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.documents.field.title")}
          htmlFor="document-create-title"
          required
          error={fieldErrors.title}
        >
          {({ describedBy, invalid }) => (
            <input
              id="document-create-title"
              type="text"
              maxLength={255}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.documents.field.description")}
          htmlFor="document-create-description"
          error={fieldErrors.description}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="document-create-description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              style={controlStyle(invalid)}
            />
          )}
        </ConstructionField>

        <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
          <CodeSelect
            id="document-create-type"
            label={t("construction.documents.field.docType")}
            value={docType}
            onChange={setDocType}
            codes={CONSTRUCTION_DOCUMENT_TYPES}
            namespace="construction.documentType"
            allLabel={t("construction.common.select")}
            error={fieldErrors.doc_type}
          />
          <CodeSelect
            id="document-create-discipline"
            label={t("construction.documents.field.discipline")}
            value={discipline}
            onChange={setDiscipline}
            codes={CONSTRUCTION_DOCUMENT_DISCIPLINES}
            namespace="construction.discipline"
            allLabel={t("construction.common.select")}
            error={fieldErrors.discipline}
          />
          <CodeSelect
            id="document-create-confidentiality"
            label={t("construction.documents.field.confidentiality")}
            value={confidentiality}
            onChange={setConfidentiality}
            codes={CONSTRUCTION_DOCUMENT_CONFIDENTIALITIES}
            namespace="construction.confidentiality"
            allLabel={t("construction.common.select")}
            error={fieldErrors.confidentiality}
          />
        </div>

        {create.error !== null && Object.keys(fieldErrors).length === 0 ? (
          <ConstructionErrorState
            compact
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={create.loading}>
            {create.loading ? t("construction.common.submitInProgress") : t("construction.common.create")}
          </button>
          <Link href={docsRoutes.documents} className="bh-btn" data-variant="secondary">
            {t("construction.common.cancel")}
          </Link>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {dt("construction.documents.registryHint")}
        </p>
      </form>
    </div>
  );
}
