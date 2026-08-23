"use client";

// Экрани «Нуқсҳо» — `/field/defects`.
//
// =============================================================================
// *** ЧАРО ФИЛТРҲО ДАР СЕРВЕР ВА МАҲЗ ҲАМИНҲО ***
// =============================================================================
//
// `DefectFilter`-и backend беҳтарин филтри лоиҳа аст ва он маҳз ба саволҳои
// прораб ҷавоб медиҳад: `overdue=true` («чӣ дер монд?»), `is_open=true` («чӣ
// ҳанӯз кушода аст?»), `severity_in=high,critical` («чӣ таъҷилист?»),
// `assigned_to` («аз они ман чӣ ҳаст?»). Ҳарду филтри аввал дар `DefectFilter`
// бо МЕТОД ҳисоб мешаванд, на аз майдони база — яъне «дер монд» нимишаб дурӯғ
// намешавад.
//
// Филтр кардан дар телефон ду камбудӣ дошт: тамоми рӯйхат аз интернети сайт
// мегузашт, ва `count`-и саҳифабандӣ аз queryset-и ФИЛТРНАШУДА мебаромад —
// прораб рақами дурӯғро мехонд.
//
// =============================================================================
// *** ЧАРО СУРАТ ПАС АЗ СОХТАН МЕРАВАД ***
// =============================================================================
//
// Сарҳади далел ба худи нуқс баста аст (`POST /defects/{id}/evidence/`), яъне то
// сохта нашудани сатр ҷои сурат вуҷуд надорад. Ин ҷо ҳеҷ ҳиллаи «якҷоя»
// нест: аввал нуқс сохта мешавад, баъд сурат меравад. Агар зинаи дуюм афтад,
// нуқс МЕМОНАД ва хато маҳз дар бораи СУРАТ мегӯяд — прораб набояд гумон кунад,
// ки тамоми кораш нест шуд.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDate } from "@buildhub/i18n";
import {
  DEFECT_SEVERITIES,
  DEFECT_RESPONSIBLE_PARTY_KINDS,
  type ConstructionDefectFilters,
  type ConstructionDefectListItem,
  type ConstructionLocation,
  type DefectCreateBody,
  type DefectSeverity,
  type ResponsiblePartyKind,
} from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldEmptyState,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldStripeStyle,
  fieldColors,
  prepareFieldPhoto,
  putFieldPresigned,
  useOnline,
} from "../shared";
import {
  FieldApiMissing,
  FieldDeferredPhotoInput,
  FieldFormField,
  FieldSection,
  FieldStatusLine,
  fieldStatusTone,
  FieldStatusBadge,
  readFieldPresignedUpload,
  resolveFieldDefectsApi,
  useFieldErrorText,
  useFieldMutation,
  useFieldProjectOptions,
  useFieldQuery,
} from "./reporting-shared";

/** Оҳанги вазнинӣ — матн ҳамеша дар нишона аст, ранг танҳо такрор (§28). */
const SEVERITY_TONES = {
  low: "neutral",
  medium: "info",
  high: "warning",
  critical: "danger",
} as const;

export function FieldDefectsView() {
  const { t, locale } = useLocale();
  const { client, me } = useAuth();
  const online = useOnline();
  const errorText = useFieldErrorText();

  const api = useMemo(() => resolveFieldDefectsApi(client), [client]);
  const projects = useFieldProjectOptions(client, api !== null);

  const [project, setProject] = useState("");
  const [openOnly, setOpenOnly] = useState(true);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [severeOnly, setSevereOnly] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);

  const userId = me?.user.id ?? "";

  const list = useFieldQuery<readonly ConstructionDefectListItem[]>(
    api !== null
      ? async () => {
          const filters: ConstructionDefectFilters = { page_size: 50, ordering: "due_date" };
          if (project !== "") filters.project = project;
          if (openOnly) filters.is_open = true;
          if (overdueOnly) filters.overdue = true;
          if (severeOnly) filters.severity_in = "high,critical";
          if (mineOnly && userId !== "") filters.assigned_to = userId;
          const page = await api.defects.list(filters);
          return page.results;
        }
      : null,
    [api, project, openOnly, overdueOnly, severeOnly, mineOnly, userId]
  );

  // --- рӯйхати ҷойгиршавӣ барои формаи сохтан ---
  const locations = useFieldQuery<readonly ConstructionLocation[]>(
    api !== null && project !== ""
      ? async () => {
          const page = await api.locations.list({ project, page_size: 200 });
          return page.results;
        }
      : null,
    [api, project]
  );

  // --- формаи сохтан ---
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<DefectSeverity>("medium");
  const [location, setLocation] = useState("");
  const [responsibleParty, setResponsibleParty] = useState("");
  const [responsibleKind, setResponsibleKind] = useState<ResponsiblePartyKind | "">("");
  const [dueDate, setDueDate] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [formError, setFormError] = useState<Record<string, string>>({});

  const create = useFieldMutation();
  const upload = useFieldMutation();

  const onCreate = useCallback(async () => {
    if (api === null) return;
    const errors: Record<string, string> = {};
    if (project === "") errors.project = t("field.reporting.projectRequired");
    if (title.trim() === "") errors.title = t("field.defect.fieldTitle");
    if (location.trim() === "") errors.location = t("field.reporting.location");
    setFormError(errors);
    if (Object.keys(errors).length > 0) return;

    const body: DefectCreateBody = {
      project,
      location: location.trim(),
      title: title.trim(),
      description: description.trim(),
      severity,
      responsible_party: responsibleParty.trim(),
      ...(responsibleKind === "" ? {} : { responsible_party_kind: responsibleKind }),
      ...(dueDate === "" ? {} : { due_date: dueDate }),
    };

    let createdId = "";
    const ok = await create.run(async () => {
      const row = await api.defects.create(body);
      createdId = row.id;
      return row;
    });
    if (!ok) return;

    setTitle("");
    setDescription("");
    setDueDate("");
    list.reload();

    // Сурат ЗИНАИ ҶУДОСТ: нуқс аллакай сохта шуд ва хатои сурат ҳамонро нест
    // намекунад — матни хато низ маҳз дар бораи СУРАТ мегӯяд.
    const file = photo;
    if (file === null || createdId === "") return;
    void upload
      .run(async () => {
        // Ҳамон омодасозии МУШТАРАК, ки `FieldPhotoPicker` истифода мебарад:
        // HEIC-и iPhone табдил меёбад, аксии калон фишурда мешавад ва ҳадди
        // ҳаҷм пеш аз ҳар дархост санҷида мешавад.
        const prepared = await prepareFieldPhoto(file, { online: true });
        if (!prepared.ok) throw new Error(`photo rejected: ${prepared.reason}`);
        const response = await api.defects.requestEvidenceUpload(createdId, {
          kind: "before",
          filename: prepared.file.name,
          content_type: prepared.file.type,
          size: prepared.file.size,
        });
        const ticket = readFieldPresignedUpload(response.upload);
        if (ticket === null) throw new Error("presigned upload is missing a url");
        await putFieldPresigned({ upload: ticket, blob: prepared.file });
        return api.defects.completeEvidence(createdId, response.evidence.id, {});
      })
      .then((done) => {
        if (done) setPhoto(null);
      });
  }, [
    api,
    create,
    description,
    dueDate,
    list,
    location,
    photo,
    project,
    responsibleKind,
    responsibleParty,
    severity,
    t,
    title,
    upload,
  ]);

  if (api === null) {
    return (
      <>
        <FieldPageHeader title={t("field.defect.title")} />
        <FieldApiMissing />
      </>
    );
  }

  const rows = list.data ?? [];
  const filtered = openOnly || overdueOnly || severeOnly || mineOnly || project !== "";

  return (
    <>
      <FieldPageHeader title={t("field.defect.title")} />

      {/* --- филтрҳо --- */}
      <FieldSection title={t("field.reporting.select")}>
        <FieldFormField
          label={t("field.reporting.project")}
          htmlFor="bhfl-df-project"
          error={formError.project}
          hint={projects.failed ? t("field.reporting.lookupFailed") : undefined}
        >
          {({ describedBy }) =>
            projects.failed ? (
              <input
                id="bhfl-df-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              />
            ) : (
              <select
                id="bhfl-df-project"
                className="bhfl-input"
                value={project}
                aria-describedby={describedBy}
                onChange={(event) => setProject(event.target.value)}
              >
                <option value="">{t("field.inspection.all")}</option>
                {projects.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            )
          }
        </FieldFormField>

        {/*
          Филтрҳо тугмаи ҳолатанд, на checkbox: ҳадафи 48px ва ҳолати фаъол дар
          дарахти дастрасӣ (`aria-pressed`) — на танҳо ранг.
        */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <FilterToggle
            label={t("field.defect.filterOpen")}
            pressed={openOnly}
            onToggle={() => setOpenOnly((value) => !value)}
          />
          <FilterToggle
            label={t("field.defect.filterOverdue")}
            pressed={overdueOnly}
            onToggle={() => setOverdueOnly((value) => !value)}
          />
          <FilterToggle
            label={t("field.defect.filterSevere")}
            pressed={severeOnly}
            onToggle={() => setSevereOnly((value) => !value)}
          />
          <FilterToggle
            label={t("field.defect.filterMine")}
            pressed={mineOnly}
            onToggle={() => setMineOnly((value) => !value)}
          />
        </div>
      </FieldSection>

      {/* --- сохтани нуқс --- */}
      <FieldSection title={t("field.defect.create")}>
        <FieldFormField
          label={t("field.defect.fieldTitle")}
          htmlFor="bhfl-df-title"
          required
          error={formError.title}
        >
          {({ describedBy, invalid }) => (
            <input
              id="bhfl-df-title"
              className="bhfl-input"
              value={title}
              aria-required="true"
              aria-invalid={invalid ? true : undefined}
              aria-describedby={describedBy}
              onChange={(event) => setTitle(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.defect.description")} htmlFor="bhfl-df-description">
          {() => (
            <textarea
              id="bhfl-df-description"
              className="bhfl-input"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.defect.severity")} htmlFor="bhfl-df-severity">
          {() => (
            <select
              id="bhfl-df-severity"
              className="bhfl-input"
              value={severity}
              onChange={(event) => setSeverity(event.target.value as DefectSeverity)}
            >
              {DEFECT_SEVERITIES.map((code) => (
                <option key={code} value={code}>
                  {t(`field.defect.severity.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>

        <FieldFormField
          label={t("field.reporting.location")}
          htmlFor="bhfl-df-location"
          required
          error={formError.location}
          hint={locations.error !== null ? t("field.reporting.lookupFailed") : undefined}
        >
          {({ describedBy, invalid }) =>
            locations.error !== null || locations.data === null ? (
              <input
                id="bhfl-df-location"
                className="bhfl-input"
                value={location}
                aria-required="true"
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy}
                onChange={(event) => setLocation(event.target.value)}
              />
            ) : (
              <select
                id="bhfl-df-location"
                className="bhfl-input"
                value={location}
                aria-required="true"
                aria-invalid={invalid ? true : undefined}
                aria-describedby={describedBy}
                onChange={(event) => setLocation(event.target.value)}
              >
                <option value="">{t("field.reporting.select")}</option>
                {locations.data.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.label === "" ? row.id : row.label}
                  </option>
                ))}
              </select>
            )
          }
        </FieldFormField>

        <FieldFormField label={t("field.defect.responsibleParty")} htmlFor="bhfl-df-party">
          {() => (
            <input
              id="bhfl-df-party"
              className="bhfl-input"
              value={responsibleParty}
              onChange={(event) => setResponsibleParty(event.target.value)}
            />
          )}
        </FieldFormField>

        <FieldFormField label={t("field.defect.responsibleKind")} htmlFor="bhfl-df-party-kind">
          {() => (
            <select
              id="bhfl-df-party-kind"
              className="bhfl-input"
              value={responsibleKind}
              onChange={(event) =>
                setResponsibleKind(event.target.value as ResponsiblePartyKind | "")
              }
            >
              <option value="">{t("field.reporting.select")}</option>
              {DEFECT_RESPONSIBLE_PARTY_KINDS.map((code) => (
                <option key={code} value={code}>
                  {t(`field.defect.responsibleKind.${code}`)}
                </option>
              ))}
            </select>
          )}
        </FieldFormField>

        <FieldFormField label={t("field.defect.dueDate")} htmlFor="bhfl-df-due">
          {() => (
            <input
              id="bhfl-df-due"
              type="date"
              className="bhfl-input"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          )}
        </FieldFormField>

        {/*
          Сурат ин ҷо ТАНҲО нигоҳ дошта мешавад: сарҳади далел ба худи нуқс
          баста аст ва то сохтани сатр ҷои он вуҷуд надорад (ниг. шарҳи
          `FieldDeferredPhotoInput`). Дар экрани тафсилот, ки сатр аллакай ҳаст,
          панели пурраи `FieldPhotoPicker` кор мекунад.
        */}
        <FieldDeferredPhotoInput
          id="bhfl-df-photo"
          label={t("field.defect.evidenceBefore")}
          disabled={!online}
          status={upload.status}
          error={upload.status === "error" ? errorText(upload.error) : null}
          onPick={setPhoto}
        />

        <button
          type="button"
          className="bhfl-btn bhfl-btn-primary"
          disabled={create.status === "pending" || !online}
          onClick={() => void onCreate()}
        >
          {create.status === "pending" ? t("field.reporting.sending") : t("field.defect.create")}
        </button>

        {create.status === "done" ? (
          <FieldStatusLine kind="success" style={{ marginTop: 8 }}>
            {t("field.reporting.sent")}
          </FieldStatusLine>
        ) : null}
        {create.status === "error" ? (
          <FieldStatusLine kind="error" style={{ marginTop: 8 }}>
            {errorText(create.error)}
          </FieldStatusLine>
        ) : null}
        {online ? null : (
          <FieldStatusLine kind="offline" style={{ marginTop: 8 }}>
            <strong>{t("field.reporting.offlineAction")}</strong>{" "}
            {t("field.reporting.offlineActionHint")}
          </FieldStatusLine>
        )}
      </FieldSection>

      {/* --- рӯйхат --- */}
      {list.loading ? (
        <FieldLoadingState />
      ) : list.error !== null ? (
        <FieldErrorState message={errorText(list.error)} onRetry={list.reload} />
      ) : rows.length === 0 ? (
        <FieldEmptyState
          variant={filtered ? "noResults" : "empty"}
          title={t("field.defect.empty")}
          hint={t("field.defect.emptyHint")}
        />
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 12 }}>
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/field/defects/${row.id}`}
                className="bhfl-touch bhfl-card-link"
                style={{
                  ...fieldCardStyle,
                  ...fieldStripeStyle(
                    row.severity === "critical" || row.severity === "high"
                      ? "danger"
                      : fieldStatusTone(row.status)
                  ),
                  gap: 6,
                }}
              >
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong className="bhfl-clamp-2" style={{ fontSize: 16, minWidth: 0 }}>
                    {row.title}
                  </strong>
                  <FieldStatusBadge code={row.status} namespace="field.defect.status" />
                </span>
                <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <FieldBadge
                    tone={SEVERITY_TONES[row.severity]}
                    label={t(`field.defect.severity.${row.severity}`)}
                  />
                  {row.short_code === "" ? null : (
                    <span style={{ fontSize: 12, color: fieldColors.textMuted }}>
                      {t("field.defect.shortCode")}: {row.short_code}
                    </span>
                  )}
                </span>
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {row.location_label === "" ? row.location : row.location_label}
                </span>
                {row.due_date === null ? null : (
                  <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                    {t("field.defect.dueDate")}: {formatDate(locale, row.due_date)}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface FilterToggleProps {
  label: string;
  pressed: boolean;
  onToggle: () => void;
}

function FilterToggle({ label, pressed, onToggle }: FilterToggleProps) {
  return (
    <button
      type="button"
      className="bhfl-btn"
      aria-pressed={pressed}
      style={{ padding: "10px 12px", fontSize: 14 }}
      onClick={onToggle}
    >
      {label}
    </button>
  );
}

export default FieldDefectsView;
