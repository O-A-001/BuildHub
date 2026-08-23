"use client";

// Нуқси нав — форма барои ТЕЛЕФОН.
//
// *** ЧАРО ФОРМА АЗ ПАРАМЕТРҲОИ URL ПУР МЕШАВАД ***
// Роҳи асосии пайдоиши нуқс — банди АФТОДАи санҷиш. Саҳифаи санҷиш ба ин ҷо
// бо `?project=…&location=…&source_inspection=…&title=…` мегузарад, то прораб
// ҳамон маълумотро дубора нанависад. Ҳамаи онҳо танҳо ПЕШФАРЗанд: корбар
// метавонад ҳар яке аз онҳоро иваз кунад.
//
// *** ЧАРО `source_inspection` ДАР БАДАН НЕСТ ***
// `DefectCreateSerializer` онро ҚАБУЛ НАМЕКУНАД — робита дар service ҳангоми
// сохтани нуқс аз санҷиш гузошта мешавад. Фиристодани он 400-и норавшан
// («майдони номаълум» дар режими қатъӣ) ё хомӯшона партофтан медод, бинобар
// ин мо онро танҳо НИШОН медиҳем ва дар бадан намефиристем.
//
// *** ЧАРО `expected_version` ИН ҶО НЕСТ ***
// Сатр ҳанӯз вуҷуд надорад — `DefectCreateSerializer` ин майдонро надорад.
// Ҳамаи mutation-ҳои дигари нуқс онро ДОРАНД.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import {
  DEFECT_CATEGORIES,
  DEFECT_PRIORITIES,
  DEFECT_RESPONSIBLE_PARTY_KINDS,
  DEFECT_SEVERITIES,
  type ConstructionLocationCreateBody,
  type DefectCreateBody,
} from "@buildhub/types";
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
  useProjectLocations,
  useProjectOptions,
} from "../../../../features/construction/quality";

function DefectCreateContent() {
  const { t } = useLocale();
  const { client } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const errors = useConstructionError();

  const projects = useProjectOptions();
  const [project, setProject] = useState<string>(search.get("project") ?? "");
  const locations = useProjectLocations(project);

  const [form, setForm] = useState({
    location: search.get("location") ?? "",
    title: search.get("title") ?? "",
    description: "",
    category: "",
    severity: "medium",
    priority: "",
    responsible_party: "",
    responsible_party_kind: "",
    due_date: "",
  });

  const sourceInspection = search.get("source_inspection") ?? "";

  const patch = (next: Partial<typeof form>): void => setForm((prev) => ({ ...prev, ...next }));

  const create = useConstructionMutation(
    (body: DefectCreateBody) => client.construction.defects.create(body),
    {
      onSuccess: (defect) => {
        // Ба саҳифаи худи нуқс — на ба рӯйхат: корбар одатан фавран далели
        // «то» бор мекунад ва масъул таъин мекунад.
        router.push(qualityRoutes.defect(defect.id));
      },
    }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const disabled = create.loading;
  const [creatingLocation, setCreatingLocation] = useState(false);

  const submit = (event: React.FormEvent): void => {
    event.preventDefault();
    // Қулфи submit-и дукарата дар худи `useConstructionMutation` аст (ref, на
    // `disabled`): байни клики аввал ва render-и нав чанд миллисония ҳаст.
    void create.mutate({
      project,
      location: form.location,
      title: form.title.trim(),
      description: form.description,
      // Майдонҳои ихтиёрии ХОЛӢ фиристода намешаванд: `ChoiceField`-и
      // `allow_blank` сатри холиро қабул мекунад, вале `due_date` не —
      // `""` ба `DateField` 400 медиҳад.
      ...(form.category === "" ? {} : { category: form.category as DefectCreateBody["category"] }),
      severity: form.severity as DefectCreateBody["severity"],
      ...(form.priority === "" ? {} : { priority: form.priority as DefectCreateBody["priority"] }),
      responsible_party: form.responsible_party,
      ...(form.responsible_party_kind === ""
        ? {}
        : {
            responsible_party_kind: form.responsible_party_kind as
              DefectCreateBody["responsible_party_kind"],
          }),
      ...(form.due_date === "" ? {} : { due_date: form.due_date }),
    });
  };

  const projectRows = projects.data?.results ?? [];
  const locationOptions = (locations.data?.results ?? []).map(locationOption);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <ConstructionPageHeader
        title={t("construction.defects.createTitle")}
        subtitle={t("construction.defects.subtitle")}
        backHref={qualityRoutes.defects}
        backLabel={t("construction.defects.title")}
        breadcrumbs={[
          { label: t("construction.defects.title"), href: qualityRoutes.defects },
          { label: t("construction.defects.createTitle") },
        ]}
      />

      {sourceInspection === "" ? null : (
        <p
          style={{
            margin: 0,
            padding: 12,
            borderRadius: 10,
            background: "#eff6ff",
            fontSize: 13,
          }}
        >
          {`${t("construction.defects.field.sourceInspection")}: `}
          <Link href={qualityRoutes.inspection(sourceInspection)} className="bhc-focusable">
            {sourceInspection}
          </Link>
        </p>
      )}

      <form className="bhq-form" onSubmit={submit} noValidate>
        <ConstructionField
          label={t("construction.common.project")}
          htmlFor="defect-project"
          required
          error={fieldErrors.project}
        >
          {({ describedBy, invalid, required }) => (
            <select
              id="defect-project"
              style={controlStyle(invalid)}
              aria-describedby={describedBy}
              required={required}
              disabled={disabled}
              value={project}
              onChange={(event) => {
                setProject(event.target.value);
                // Ҷойгиршавии лоиҳаи ПЕШИНА ба лоиҳаи нав тааллуқ надорад ва
                // сервер онро бо `construction_wrong_tenant`/404 рад мекард.
                patch({ location: "" });
              }}
            >
              <option value="">{t("construction.common.selectProject")}</option>
              {projectRows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>

        <ConstructionLocationPicker
          id="defect-location"
          label={t("construction.defects.field.location")}
          value={form.location}
          onChange={(value) => patch({ location: value })}
          options={locationOptions}
          loading={locations.loading}
          loadFailed={locations.error !== null && locations.error !== undefined}
          showKindFilter
          required
          disabled={disabled || project === ""}
          hint={project === "" ? t("construction.common.noProjectSelected") : undefined}
          error={fieldErrors.location}
          testId="defect-location-picker"
          creating={creatingLocation}
          onCreate={async (choice) => {
            // Ҷойгиршавии нав маҳз аз ҳамин ҷо: бе он тугмаи «Сохтан»-и нуқс
            // дар ширкати НАВ абадӣ хомӯш мемонад (ниг. шарҳи `onCreate`).
            if (project === "") return;
            setCreatingLocation(true);
            try {
              const created = await client.construction.locations.create({
                project,
                kind: choice.kind,
                ...(choice.zone === ""
                  ? {}
                  : { zone: choice.zone as ConstructionLocationCreateBody["zone"] }),
              });
              locations.reload();
              patch({ location: created.id });
            } finally {
              setCreatingLocation(false);
            }
          }}
        />

        <ConstructionField
          label={t("construction.defects.field.title")}
          htmlFor="defect-title"
          required
          error={fieldErrors.title}
        >
          {({ describedBy, invalid, required }) => (
            <input
              id="defect-title"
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
          label={t("construction.defects.field.description")}
          htmlFor="defect-description"
          error={fieldErrors.description}
        >
          {({ describedBy, invalid }) => (
            <textarea
              id="defect-description"
              style={{ ...controlStyle(invalid), minHeight: 96 }}
              aria-describedby={describedBy}
              disabled={disabled}
              value={form.description}
              onChange={(event) => patch({ description: event.target.value })}
            />
          )}
        </ConstructionField>

        <div className="bhq-grid-2">
          <ConstructionField
            label={t("construction.defects.field.severity")}
            htmlFor="defect-severity"
            error={fieldErrors.severity}
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-severity"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                value={form.severity}
                onChange={(event) => patch({ severity: event.target.value })}
              >
                {DEFECT_SEVERITIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectSeverity}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.field.priority")}
            htmlFor="defect-priority"
            error={fieldErrors.priority}
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-priority"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                value={form.priority}
                onChange={(event) => patch({ priority: event.target.value })}
              >
                <option value="">{t("construction.common.notSet")}</option>
                {DEFECT_PRIORITIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectPriority}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.field.category")}
            htmlFor="defect-category"
            error={fieldErrors.category}
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-category"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                value={form.category}
                onChange={(event) => patch({ category: event.target.value })}
              >
                <option value="">{t("construction.common.notSet")}</option>
                {DEFECT_CATEGORIES.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.defectCategory}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.field.dueDate")}
            htmlFor="defect-due"
            error={fieldErrors.due_date}
          >
            {({ describedBy, invalid }) => (
              <input
                id="defect-due"
                type="date"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                value={form.due_date}
                onChange={(event) => patch({ due_date: event.target.value })}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.field.responsibleParty")}
            htmlFor="defect-party"
            error={fieldErrors.responsible_party}
          >
            {({ describedBy, invalid }) => (
              <input
                id="defect-party"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                maxLength={255}
                value={form.responsible_party}
                onChange={(event) => patch({ responsible_party: event.target.value })}
              />
            )}
          </ConstructionField>

          <ConstructionField
            label={t("construction.defects.field.responsiblePartyKind")}
            htmlFor="defect-party-kind"
            error={fieldErrors.responsible_party_kind}
          >
            {({ describedBy, invalid }) => (
              <select
                id="defect-party-kind"
                style={controlStyle(invalid)}
                aria-describedby={describedBy}
                disabled={disabled}
                value={form.responsible_party_kind}
                onChange={(event) => patch({ responsible_party_kind: event.target.value })}
              >
                <option value="">{t("construction.common.notSet")}</option>
                {DEFECT_RESPONSIBLE_PARTY_KINDS.map((code) => (
                  <option key={code} value={code}>
                    {t(`${QUALITY_NAMESPACES.responsibleParty}.${code}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
        </div>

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
            disabled={disabled || project === "" || form.location === "" || form.title.trim() === ""}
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
            href={qualityRoutes.defects}
            className="bhc-focusable"
            style={{
              padding: "10px 20px",
              borderRadius: 8,
              border: `1px solid ${constructionColors.borderStrong}`,
              textDecoration: "none",
              color: constructionColors.text,
              minHeight: 44,
              display: "inline-flex",
              alignItems: "center",
            }}
          >
            {t("construction.common.cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function ConstructionDefectCreatePage() {
  // Сохтан иҷозати `manage`-ро талаб мекунад (`views_defect.required_permissions`),
  // на `view` — вагарна корбари танҳо-бинанда формаро мекушод ва баъди пур
  // кардани он 403 мегирифт.
  return (
    <QualityGuard code={QUALITY_PERMISSIONS.manage}>
      <DefectCreateContent />
    </QualityGuard>
  );
}
