"use client";

// Санҷиши нав.
//
// *** ЧАРО ШАБЛОН ИНТИХОБ КАРДАН МУҲИМ АСТ ***
// Ҳангоми сохтан бандҳои шаблон ҳамон лаҳза НУСХА гирифта мешаванд
// (`template_snapshot`). Ин маънои онро дорад, ки тағйири баъдии шаблон
// санҷиши кушодаро НАМЕШИКАНАД — вале ҳамчунин маънои онро дорад, ки шаблони
// нодуруст баъд аз сохтан иваз намешавад. Барои ҳамин интихоб дар формаи
// сохтан аст, на дар таҳрир.
//
// *** ЧАРО `inspection_type` ИХТИЁРӢ АСТ ***
// Агар шаблон дода шавад, навъ аз он гирифта мешавад
// (`InspectionCreateSerializer` онро `required=False` эълон мекунад). Маҷбур
// кардани корбар ду маротиба ҳамон чизро интихоб кунад — роҳи мустақим ба
// маълумоти ба ҳам номувофиқ.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import { INSPECTION_TYPES, type InspectionCreateBody } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  ConstructionErrorState,
  ConstructionField,
  ConstructionLocationPicker,
  ConstructionPageHeader,
  constructionColors,
  controlStyle,
  locationOption,
  useConstructionError,
  useConstructionMutation,
} from "../../../../features/construction/shared";
import {
  QUALITY_NAMESPACES,
  QUALITY_PERMISSIONS,
  QualityGuard,
  qualityRoutes,
  useActiveTemplates,
  useProjectLocations,
  useProjectOptions,
} from "../../../../features/construction/quality";

function InspectionCreateContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const errors = useConstructionError();

  const projects = useProjectOptions();
  const templates = useActiveTemplates();

  const [project, setProject] = useState(search.get("project") ?? "");
  const locations = useProjectLocations(project);

  const [form, setForm] = useState({
    template: "",
    location: search.get("location") ?? "",
    title: "",
    inspection_type: "",
    scheduled_at: "",
    notes: "",
  });

  const patch = (next: Partial<typeof form>): void => setForm((prev) => ({ ...prev, ...next }));

  const create = useConstructionMutation(
    (body: InspectionCreateBody) => client.construction.inspections.create(body),
    { onSuccess: (inspection) => router.push(qualityRoutes.inspection(inspection.id)) }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const disabled = create.loading;
  const templateRows = templates.data?.results ?? [];
  const selectedTemplate = templateRows.find((row) => row.id === form.template);

  const submit = (event: React.FormEvent): void => {
    event.preventDefault();
    void create.mutate({
      project,
      title: form.title.trim(),
      notes: form.notes,
      ...(form.template === "" ? {} : { template: form.template }),
      ...(form.location === "" ? {} : { location: form.location }),
      // Навъ танҳо он гоҳ фиристода мешавад, ки шаблон НЕСТ — вагарна ду
      // манбаи ҳақиқат пайдо мешуд.
      ...(form.template === "" && form.inspection_type !== ""
        ? { inspection_type: form.inspection_type as InspectionCreateBody["inspection_type"] }
        : {}),
      // `datetime-local` минтақаи вақт надорад; `DateTimeField`-и DRF сатри
      // бе минтақаро дар `TIME_ZONE`-и сервер мефаҳмад — ҳамон рафторе, ки
      // корбар аз тақвими худ интизор аст.
      ...(form.scheduled_at === "" ? {} : { scheduled_at: form.scheduled_at }),
    });
  };

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.inspections.createTitle")}
        backHref={qualityRoutes.inspections}
        backLabel={t("construction.inspections.title")}
        breadcrumbs={[
          { label: t("construction.inspections.title"), href: qualityRoutes.inspections },
          { label: t("construction.inspections.createTitle") },
        ]}
      />

      <form className="bhq-form" onSubmit={submit} noValidate>
        <ConstructionField
          label={t("construction.common.project")}
          htmlFor="inspection-project"
          required
          error={fieldErrors.project}
        >
          {({ describedBy, invalid, required }) => (
            <select
              id="inspection-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              required={required}
              disabled={disabled}
              value={project}
              onChange={(event) => {
                setProject(event.target.value);
                patch({ location: "" });
              }}
            >
              <option value="">{t("construction.common.selectProject")}</option>
              {(projects.data?.results ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.inspections.field.template")}
          htmlFor="inspection-template"
          hint={t("construction.inspections.template.versionHint")}
          error={fieldErrors.template}
        >
          {({ describedBy, invalid }) => (
            <select
              id="inspection-template"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              disabled={disabled || templates.loading}
              value={form.template}
              onChange={(event) => patch({ template: event.target.value })}
            >
              <option value="">{t("construction.common.notSet")}</option>
              {templateRows.map((row) => (
                <option key={row.id} value={row.id}>
                  {`${row.code} — ${row.name} (v${row.version})`}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        {selectedTemplate === undefined ? (
          <ConstructionField
            label={t("construction.inspections.field.inspectionType")}
            htmlFor="inspection-type"
            error={fieldErrors.inspection_type}
          >
            {({ describedBy, invalid }) => (
              <select
                id="inspection-type"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                value={form.inspection_type}
                onChange={(event) => patch({ inspection_type: event.target.value })}
              >
                <option value="">{t("construction.common.notSet")}</option>
                {INSPECTION_TYPES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.inspectionType}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: constructionColors.textMuted }}>
            {`${t("construction.inspections.field.inspectionType")}: ${t(
              `${QUALITY_NAMESPACES.inspectionType}.${selectedTemplate.inspection_type}`
            )} · ${selectedTemplate.items.length} ${t("construction.common.rows")}`}
          </p>
        )}

        <ConstructionLocationPicker
          id="inspection-location"
          label={t("construction.inspections.field.location")}
          value={form.location}
          onChange={(value) => patch({ location: value })}
          options={(locations.data?.results ?? []).map(locationOption)}
          loading={locations.loading}
          loadFailed={locations.error !== null && locations.error !== undefined}
          showKindFilter
          disabled={disabled || project === ""}
          hint={project === "" ? t("construction.common.noProjectSelected") : undefined}
          error={fieldErrors.location}
          testId="inspection-location-picker"
        />

        <ConstructionField
          label={t("construction.inspections.field.title")}
          htmlFor="inspection-title"
          required
          error={fieldErrors.title}
        >
          {({ describedBy, invalid, required }) => (
            <input
              id="inspection-title"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              required={required}
              disabled={disabled}
              maxLength={255}
              value={form.title}
              onChange={(event) => patch({ title: event.target.value })}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.inspections.field.scheduledAt")}
          htmlFor="inspection-scheduled"
          error={fieldErrors.scheduled_at}
        >
          {({ describedBy, invalid }) => (
            <input
              id="inspection-scheduled"
              type="datetime-local"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              disabled={disabled}
              value={form.scheduled_at}
              onChange={(event) => patch({ scheduled_at: event.target.value })}
            />
          )}
        </ConstructionField>

        <ConstructionField
          label={t("construction.inspections.field.notes")}
          htmlFor="inspection-notes"
          error={fieldErrors.notes}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="inspection-notes"
              style={{ ...controlStyle(invalid), minHeight: 96 }}
              aria-describedby={describedBy}
              disabled={disabled}
              value={form.notes}
              onChange={(event) => patch({ notes: event.target.value })}
            />
          )}
        </ConstructionField>

        {create.error === null || create.error === undefined ? null : (
          <ConstructionErrorState
            variant={errors.isBusinessRule(create.error) ? "businessRule" : "error"}
            message={errors.message(create.error)}
            requestId={errors.requestId(create.error)}
            requiredPermission={errors.requiredPermission(create.error)}
            compact
          />
        )}

        <div className="bhq-actions">
          <button
            type="submit"
            className="bhc-focusable"
            disabled={disabled || project === "" || form.title.trim() === ""}
            style={{
              padding: "10px 20px",
              borderRadius: 8,
              border: "none",
              background: constructionColors.accent,
              color: "#fff",
              fontWeight: 700,
              cursor: "pointer",
              minHeight: 44,
            }}
          >
            {disabled ? t("construction.common.saving") : t("construction.common.create")}
          </button>
          <Link
            href={qualityRoutes.inspections}
            className="bhc-focusable"
            style={{
              padding: "10px 20px",
              borderRadius: 8,
              border: `1px solid ${constructionColors.borderStrong}`,
              textDecoration: "none",
              color: constructionColors.text,
              display: "inline-flex",
              alignItems: "center",
              minHeight: 44,
            }}
          >
            {t("construction.common.cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function ConstructionInspectionCreatePage() {
  return (
    <QualityGuard code={QUALITY_PERMISSIONS.manage}>
      <InspectionCreateContent />
    </QualityGuard>
  );
}
