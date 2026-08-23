"use client";

// Экрани «Техника» — `/field/equipment`.
//
// =============================================================================
// *** ИҶОЗАТҲОИ ТЕХНИКА АЗ NAMESPACE-И АНБОР МЕОЯНД ***
// =============================================================================
// `apps/equipment/views.py` (сатрҳои 71–73):
//     VIEW_PERMISSION   = "warehouse.view"
//     MANAGE_PERMISSION = "warehouse.manage"
//     ISSUE_PERMISSION  = "warehouse.issue"
// Ҳеҷ коди `equipment.*` вуҷуд НАДОРАД. Ин доми ҳақиқист: `hasPermission
// ("equipment.view")` ҳамеша `false` бармегардонад ва тамоми экран бе ҳеҷ
// сабаб пинҳон мешуд — хатое, ки дар тест намоён намешавад, зеро тест низ
// ҳамон коди нодурустро истифода мебарад. Аз ин рӯ кодҳо ин ҷо бо ишора ба
// файли сарчашма ошкоро эълон шудаанд.
//
// Сабти истифода `warehouse.issue` мехоҳад (ledger-и append-only), сабти
// шикаст — `warehouse.manage`. Ин ДУ коди ҶУДОянд ва экран онҳоро алоҳида
// месанҷад: анбордоре, ки техника медиҳад, ҳатман ҳуқуқи «шикастро эълон
// кардан»-ро надорад.
//
// =============================================================================
// *** ЧАРО НОМИ ТЕХНИКА АЗ РӮЙХАТИ ҶУДО МЕОЯД ***
// =============================================================================
// `EquipmentAssignmentSerializer` танҳо `equipment`-и UUID медиҳад — ҳеҷ
// `equipment_code`/`equipment_name`. Дар «Техникаи ман» ин UUID-и хом мебуд.
// Аз ин рӯ рӯйхати техника ЯК маротиба кашида мешавад ва харитаи `id -> ном`
// сохта мешавад. Техникае, ки ба саҳифаи аввали рӯйхат надаромад, рамзи
// кӯтоҳшудаи худро нишон медиҳад — ин пастшавии НАРМ аст, на ваъдаи дурӯғ.
//
// =============================================================================
// *** АКСИ ШИКАСТ ***
// =============================================================================
// Ҷараёни сеқадама: `requestAttachmentUpload` -> `PUT`-и МУСТАҚИМ ба анбори
// файл -> `completeAttachment`. Байт аз backend-и мо намегузарад.
//
// *** ЧАРО ТУГМАИ АКС ТАНҲО ПАС АЗ САБТИ ШИКАСТ ПАЙДО МЕШАВАД ***
// `EquipmentDowntimeAttachment.downtime` ҳатмист — акс бе сабти шикаст ҷои
// баста надорад. Тугмаи «акс гиред» ПЕШ аз сабт ба корбар ваъда медод, ки
// сурат ҷое мемонад, ҳол он ки ӯ ҳанӯз сабаберо нанавиштааст ва ҳеҷ сатре
// вуҷуд надорад. Аз ин рӯ тартиб ошкор аст: аввал шикаст сабт мешавад, баъд
// панели акс маҳз барои ҲАМОН сабт кушода мешавад.
//
// Гейт `warehouse.manage` аст (`views.py` сатрҳои 477–478), яъне ҳамон коде,
// ки худи сабти шикастро иҷозат медиҳад — тугма ҳеҷ гоҳ бе он намоён нест.
//
// =============================================================================
// *** «ОГОҲИИ ХИЗМАТРАСОНӢ» САРҲАДИ ҶУДО НАДОРАД ***
// =============================================================================
// Дар `apps/equipment` ҳеҷ endpoint-и `alerts`/`due-soon` нест. Ягона манбаъ —
// `maintenance-records/?status=`, ва `filterset` танҳо ЯК қимат мегирад. Аз ин
// рӯ экран интихоби ошкори ҳолат медиҳад ва матни зери сарлавҳа мегӯяд, ки ин
// рӯйхати сабтҳост, на «огоҳии система». Ҷамъ кардани се ҳолат дар мизоҷ се
// дархост медод ва рақами саҳифабандиро дурӯғ мекард.

import { useCallback, useMemo, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  Equipment,
  EquipmentAssignment,
  EquipmentDowntimeCreateBody,
  EquipmentDowntimeSeverity,
  EquipmentMaintenanceRecord,
  EquipmentUsageLogCreateBody,
  MaintenanceRecordStatus,
  Paginated,
  Project,
} from "@buildhub/types";
import { EQUIPMENT_DOWNTIME_SEVERITIES } from "@buildhub/types";

import { IconChevronDown, IconSuccess } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FIELD_PERMISSIONS,
  FieldBadge,
  FieldEmptyState,
  FieldErrorState,
  FieldListSection,
  FieldLoadingState,
  FieldPageHeader,
  FieldPhotoPicker,
  fieldCardStyle,
  fieldColors,
  fieldListStyle,
  fieldRowStyle,
  fieldStripeStyle,
  useFieldSharedStyles,
  useOnline,
  type FieldPhotoUploader,
  type FieldTone,
} from "../shared";
import {
  FieldProjectPicker,
  fieldDate,
  fieldShortId,
  fieldToday,
  useFieldAction,
  useFieldError,
  useFieldLoad,
} from "./_data";
// Санҷиши МУШТАРАКи `upload`-и хом — ниг. шарҳи ҳамон воридот дар
// `materials-view.tsx`. Нусхаи дуюм сохта намешавад.
import { readFieldPresignedUpload } from "./reporting-shared";

/**
 * Кодҳои `apps/equipment/views.py` — маҳз `warehouse.*`, на `equipment.*`.
 *
 * Гейти ХОНИШ ба `FIELD_PERMISSIONS.warehouse` ишора мекунад: ҳамон кодро
 * реестри навигатсия (`FIELD_MORE_ITEMS`) ва «Имрӯз» низ талаб мекунанд, ва
 * такрори сатрӣ дар чор ҷой рӯзе аз ҳам ҷудо мешуд.
 */
export const EQUIPMENT_VIEW_PERMISSION: string = FIELD_PERMISSIONS.warehouse;
export const EQUIPMENT_USAGE_PERMISSION = "warehouse.issue";
export const EQUIPMENT_DOWNTIME_PERMISSION = "warehouse.manage";

/** Ҳолатҳои КУШОДАи хизматрасонӣ — ҳамон се қимати `MAINTENANCE_RECORD_STATUSES`. */
const OPEN_MAINTENANCE_STATUSES: readonly MaintenanceRecordStatus[] = [
  "scheduled",
  "in_progress",
  "planned",
];

const EQUIPMENT_TONES: Readonly<Record<string, FieldTone>> = {
  available: "success",
  assigned: "info",
  in_use: "info",
  maintenance: "warning",
  out_of_service: "danger",
  retired: "neutral",
};

export function FieldEquipmentView() {
  const { t, locale } = useLocale();
  const { client, hasPermission, me } = useAuth();
  const errors = useFieldError();
  useFieldSharedStyles();

  const canLogUsage = hasPermission(EQUIPMENT_USAGE_PERMISSION);
  const canLogDowntime = hasPermission(EQUIPMENT_DOWNTIME_PERMISSION);
  const userId = me?.user.id ?? "";

  const [projectId, setProjectId] = useState("");
  const [maintenanceStatus, setMaintenanceStatus] =
    useState<MaintenanceRecordStatus>("scheduled");

  const projects = useFieldLoad<Paginated<Project>>(
    () => client.projects({ page_size: 100, ordering: "name", is_active: true }),
    { deps: [] }
  );

  /** Харитаи `id -> техника` барои ном (`assignments` номро намедиҳад). */
  const fleet = useFieldLoad<Paginated<Equipment>>(
    () => client.equipment.items.list({ page_size: 100, ordering: "code" }),
    { deps: [] }
  );

  const fleetById = useMemo(() => {
    const map = new Map<string, Equipment>();
    for (const item of fleet.data?.results ?? []) map.set(item.id, item);
    return map;
  }, [fleet.data]);

  const mine = useFieldLoad<Paginated<EquipmentAssignment>>(
    () => client.equipment.assignments.list({ responsible: userId, status: "active" }),
    { enabled: userId !== "", deps: [userId] }
  );

  const available = useFieldLoad<Paginated<Equipment>>(
    () =>
      client.equipment.items.list({
        status: "available",
        ...(projectId === "" ? {} : { current_project: projectId }),
        page_size: 20,
        ordering: "code",
      }),
    { deps: [projectId] }
  );

  const maintenance = useFieldLoad<Paginated<EquipmentMaintenanceRecord>>(
    () => client.equipment.maintenanceRecords.list({ status: maintenanceStatus, page_size: 20 }),
    { deps: [maintenanceStatus] }
  );

  // Типи бадан аз `@buildhub/types` меояд, на аз `Parameters<typeof client…>`:
  // ишора ба `client` дар дохили `useCallback` онро ба вобастагии hook табдил
  // медиҳад ва ҳар render ҳалқаро аз нав месозад.
  const logUsage = useFieldAction(async (body: EquipmentUsageLogCreateBody) =>
    client.equipment.usageLogs.create(body)
  );

  const logDowntime = useFieldAction(async (body: EquipmentDowntimeCreateBody) =>
    client.equipment.downtimes.create(body)
  );

  const [done, setDone] = useState("");

  /**
   * Id-и ОХИРИН шикасти сабтшуда — панели акс маҳз ба он баста мешавад.
   *
   * Ҳолати ҷудо аз `done` лозим аст: `done` танҳо матни «сабт шуд»-ро идора
   * мекунад ва пас аз сабти истифода низ иваз мешавад, ҳол он ки панели акс
   * бояд ТАНҲО пас аз шикаст пайдо шавад ва то сабти шикасти НАВ дар ҷои худ
   * бимонад.
   */
  const [lastDowntime, setLastDowntime] = useState<{ id: string; equipment: string } | null>(
    null
  );

  const onUsage = useCallback(
    async (body: EquipmentUsageLogCreateBody) => {
      const outcome = await logUsage.run(body);
      if (outcome.status === "done") {
        setDone("usage");
        fleet.reload();
      }
    },
    [fleet, logUsage]
  );

  const onDowntime = useCallback(
    async (body: EquipmentDowntimeCreateBody) => {
      const outcome = await logDowntime.run(body);
      if (outcome.status === "done") {
        setDone("downtime");
        // Id-и сабти НАВ аз ҷавоби худи сервер меояд. Ҳисоб кардани он аз
        // рӯйхат (мас. «охирин шикасти ҳамин техника») дар ду телефони
        // ҳамзамон сабти БЕГОНАро мегирифт.
        setLastDowntime(
          outcome.data === undefined
            ? null
            : { id: outcome.data.id, equipment: outcome.data.equipment }
        );
        fleet.reload();
      }
    },
    [fleet, logDowntime]
  );

  const actionError = logUsage.error ?? logDowntime.error;

  const equipmentLabel = useCallback(
    (id: string): string => {
      const item = fleetById.get(id);
      return item === undefined ? fieldShortId(id) : `${item.code} · ${item.name}`;
    },
    [fleetById]
  );

  return (
    <>
      <FieldPageHeader title={t("field.equipment.title")} />

      {actionError ? (
        <FieldErrorState
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError) || null}
          requiredPermission={errors.requiredPermission(actionError) || null}
          style={{ padding: "16px 4px" }}
        />
      ) : null}

      {done !== "" ? (
        <p
          role="status"
          style={{
            margin: "12px 0 0",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 14,
            fontWeight: 600,
            color: fieldColors.positive,
          }}
        >
          <IconSuccess size={18} />
          <span>
            {t(done === "usage" ? "field.equipment.usageDone" : "field.equipment.downtimeDone")}
          </span>
        </p>
      ) : null}

      {/* --- техникаи ман --- */}
      <FieldListSection title={t("field.equipment.mine")} hint={t("field.equipment.mineHint")}>
        {mine.loading || fleet.loading ? <FieldLoadingState /> : null}
        {mine.error ? (
          <FieldErrorState
            message={errors.message(mine.error)}
            requestId={errors.requestId(mine.error) || null}
            onRetry={mine.reload}
          />
        ) : null}
        {!mine.loading && !mine.error && (mine.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState
            title={t("field.equipment.empty")}
            hint={t("field.equipment.emptyHint")}
          />
        ) : null}

        <ul style={fieldListStyle} data-testid="field-equipment-mine">
          {(mine.data?.results ?? []).map((assignment) => (
            <li
              key={assignment.id}
              style={{
                ...fieldCardStyle,
                ...fieldStripeStyle(assignment.status === "overdue" ? "warning" : "info"),
                display: "grid",
                gap: 10,
              }}
            >
              <div style={fieldRowStyle}>
                <strong style={{ fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>
                  {equipmentLabel(assignment.equipment)}
                </strong>
                <FieldBadge
                  tone={assignment.status === "overdue" ? "warning" : "info"}
                  label={translate(locale, `equipment.assignmentStatus.${assignment.status}`)}
                />
              </div>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.equipment.since")}: {fieldDate(assignment.started_at)}
              </span>
              {assignment.expected_return_at ? (
                <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                  {t("field.equipment.expectedReturn")}:{" "}
                  {fieldDate(assignment.expected_return_at)}
                </span>
              ) : null}

              <UsageForm
                equipmentId={assignment.equipment}
                projectId={assignment.project}
                allowed={canLogUsage}
                busy={logUsage.loading}
                onSubmit={onUsage}
              />
              <DowntimeForm
                equipmentId={assignment.equipment}
                allowed={canLogDowntime}
                busy={logDowntime.loading}
                onSubmit={onDowntime}
              />
              {/*
                Панели акс маҳз зери ҲАМОН техника пайдо мешавад, ки шикасташ
                навакак сабт шуд. Муқоиса аз рӯи `equipment` меравад, на аз рӯи
                «охирин корт»: дар рӯйхати чандтехникагӣ панел вагарна зери
                кортҳои бегона низ менамуд.
              */}
              {lastDowntime !== null && lastDowntime.equipment === assignment.equipment ? (
                <DowntimePhotos downtimeId={lastDowntime.id} />
              ) : null}
            </li>
          ))}
        </ul>
      </FieldListSection>

      {/* --- техникаи дастрас --- */}
      <FieldListSection title={t("field.equipment.available")}>
        <FieldProjectPicker
          label={t("field.equipment.project")}
          placeholder={t("field.equipment.projectAll")}
          value={projectId}
          onChange={setProjectId}
          state={projects}
        />

        {available.loading ? <FieldLoadingState /> : null}
        {available.error ? (
          <FieldErrorState
            message={errors.message(available.error)}
            requestId={errors.requestId(available.error) || null}
            onRetry={available.reload}
          />
        ) : null}
        {!available.loading && !available.error && (available.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState title={t("field.equipment.availableEmpty")} hint="" />
        ) : null}

        <ul style={fieldListStyle} data-testid="field-equipment-available">
          {(available.data?.results ?? []).map((item) => (
            <li
              key={item.id}
              style={{
                ...fieldCardStyle,
                ...fieldStripeStyle(EQUIPMENT_TONES[item.status] ?? "neutral"),
                display: "grid",
                gap: 4,
              }}
            >
              <div style={fieldRowStyle}>
                <strong style={{ fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>
                  {item.name}
                </strong>
                <FieldBadge
                  tone={EQUIPMENT_TONES[item.status] ?? "neutral"}
                  label={translate(locale, `equipment.status.${item.status}`)}
                />
              </div>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.equipment.code")}: {item.code}
              </span>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.equipment.meter")}: {item.meter_value} ·{" "}
                {translate(locale, `equipment.meterType.${item.meter_type}`)}
              </span>
            </li>
          ))}
        </ul>
      </FieldListSection>

      {/* --- хизматрасонии кушода --- */}
      <FieldListSection
        title={t("field.equipment.maintenance")}
        hint={t("field.equipment.maintenanceHint")}
      >
        <label style={{ display: "grid", gap: 6, marginTop: 12 }}>
          <span className="bhfl-label" style={{ marginBottom: 0 }}>
            {t("field.equipment.maintenanceStatus")}
          </span>
          <select
            className="bhfl-input"
            data-testid="field-equipment-maintenance-status"
            value={maintenanceStatus}
            onChange={(event) =>
              setMaintenanceStatus(event.target.value as MaintenanceRecordStatus)
            }
          >
            {OPEN_MAINTENANCE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {translate(locale, `equipment.maintenanceStatus.${status}`)}
              </option>
            ))}
          </select>
        </label>

        {maintenance.loading ? <FieldLoadingState /> : null}
        {maintenance.error ? (
          <FieldErrorState
            message={errors.message(maintenance.error)}
            requestId={errors.requestId(maintenance.error) || null}
            onRetry={maintenance.reload}
          />
        ) : null}
        {!maintenance.loading &&
        !maintenance.error &&
        (maintenance.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState title={t("field.equipment.maintenanceEmpty")} hint="" />
        ) : null}

        <ul style={fieldListStyle} data-testid="field-equipment-maintenance">
          {(maintenance.data?.results ?? []).map((record) => (
            <li
              key={record.id}
              style={{ ...fieldCardStyle, ...fieldStripeStyle("warning"), display: "grid", gap: 4 }}
            >
              <strong style={{ fontSize: 16, overflowWrap: "anywhere" }}>
                {equipmentLabel(record.equipment)}
              </strong>
              <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {translate(locale, `equipment.maintenanceKind.${record.kind}`)} ·{" "}
                {fieldDate(record.scheduled_at)}
              </span>
            </li>
          ))}
        </ul>
      </FieldListSection>
    </>
  );
}

// =============================================================================
// Ҷузъҳои дохилӣ
// =============================================================================

interface UsageFormProps {
  equipmentId: string;
  projectId: string | null;
  allowed: boolean;
  busy: boolean;
  onSubmit: (body: EquipmentUsageLogCreateBody) => void;
}

/**
 * Формаи сабти истифода.
 *
 * Валидатсия аз `EquipmentUsageLogCreateBody` меояд: «ақаллан яке аз `hours` ё
 * `meter_reading`». Тугма то он лаҳза баста мемонад — дар шабакаи заиф ҷавоби
 * 400 сӣ сония меомад ва оператор фикр мекард, ки сабт рафт.
 */
function UsageForm({ equipmentId, projectId, allowed, busy, onSubmit }: UsageFormProps) {
  const { t } = useLocale();
  const [date, setDate] = useState(fieldToday());
  const [hours, setHours] = useState("");
  const [meter, setMeter] = useState("");
  const [operator, setOperator] = useState("");
  const [notes, setNotes] = useState("");

  if (!allowed) {
    return (
      <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
        {t("field.equipment.noUsagePermission")}:{" "}
        <code style={{ userSelect: "all" }}>{EQUIPMENT_USAGE_PERMISSION}</code>
      </p>
    );
  }

  const empty = hours.trim() === "" && meter.trim() === "";

  return (
    <details className="bhfl-divider">
      <summary className="bhfl-touch" style={summaryStyle}>
        <span>{t("field.equipment.usage")}</span>
        <IconChevronDown size={18} />
      </summary>
      <div style={{ display: "grid", gap: 10, marginTop: 4, marginBottom: 8 }}>
        <TextField
          label={t("field.equipment.usageDate")}
          type="date"
          value={date}
          onChange={setDate}
        />
        <TextField
          label={t("field.equipment.usageHours")}
          value={hours}
          onChange={setHours}
          decimal
        />
        <TextField
          label={t("field.equipment.usageMeter")}
          value={meter}
          onChange={setMeter}
          decimal
        />
        <TextField
          label={t("field.equipment.usageOperator")}
          value={operator}
          onChange={setOperator}
        />
        <TextField label={t("field.equipment.usageNotes")} value={notes} onChange={setNotes} />

        {empty ? (
          <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: fieldColors.danger }}>
            {t("field.equipment.usageNeedValue")}
          </p>
        ) : null}

        <button
          type="button"
          className="bhfl-btn bhfl-btn-primary"
          data-testid="field-equipment-usage-submit"
          disabled={busy || empty}
          onClick={() =>
            onSubmit({
              equipment: equipmentId,
              date,
              hours: hours.trim() === "" ? null : hours.trim(),
              meter_reading: meter.trim() === "" ? null : meter.trim(),
              operator_label: operator.trim(),
              project: projectId,
              notes: notes.trim(),
            })
          }
        >
          {t("field.equipment.usageSubmit")}
        </button>
      </div>
    </details>
  );
}

/**
 * Аксҳои ЯК шикасти сабтшуда.
 *
 * *** ЧАРО КОМПОНЕНТИ ҶУДО ***
 * Қадами сеюм (`completeAttachment`) `expected_version`-и ХУДИ АКСро мехоҳад —
 * на версияи шикаст. Он рақам танҳо дар ҷавоби қадами ЯКУМ меояд ва то қадами
 * сеюм бояд нигоҳ дошта шавад. `useRef` дар компоненти ҷудо ҳамон корро
 * мекунад (ҳамон нақшаи `ReceiptPhotos` ва `ProgressEvidencePicker`).
 */
function DowntimePhotos({ downtimeId }: { downtimeId: string }) {
  const { t } = useLocale();
  const { client } = useAuth();
  const online = useOnline();
  const versions = useRef(new Map<string, number>());

  const uploader = useMemo<FieldPhotoUploader>(
    () => ({
      async begin(input) {
        const response = await client.equipment.downtimes.requestAttachmentUpload(downtimeId, {
          filename: input.filename,
          content_type: input.contentType,
          size: input.size,
          // `breakdown` — навъи ПЕШФАРЗи backend ва маҳз он чизест, ки корбар
          // дар ин лаҳза мегирад: худи шикаст. `repair`/`part` баъдтар ва аз
          // экрани дигар меоянд.
          photo_kind: "breakdown",
        });
        const upload = readFieldPresignedUpload(response.upload);
        if (upload === null) throw new Error("presigned upload is missing a url");
        versions.current.set(response.attachment.id, response.attachment.row_version);
        return { attachmentId: response.attachment.id, upload };
      },
      async complete(attachmentId) {
        const version = versions.current.get(attachmentId);
        if (version === undefined) throw new Error("attachment version was lost between steps");
        await client.equipment.downtimes.completeAttachment(downtimeId, attachmentId, version);
      },
    }),
    [client, downtimeId]
  );

  return (
    <div
      data-testid="field-equipment-photos"
      className="bhfl-divider"
      style={{ display: "grid", gap: 6 }}
    >
      <strong style={{ fontSize: 14 }}>{t("field.equipment.photosFor")}</strong>
      <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
        {online ? t("field.equipment.photosHint") : t("field.equipment.photosOffline")}
      </span>
      <FieldPhotoPicker uploader={uploader} online={online} />
    </div>
  );
}

interface DowntimeFormProps {
  equipmentId: string;
  allowed: boolean;
  busy: boolean;
  onSubmit: (body: EquipmentDowntimeCreateBody) => void;
}

/**
 * Формаи сабти шикаст.
 *
 * *** `started_at` ҲАТМИСТ — ва набудани он ин формаро ПУРРА мешикаст ***
 *
 * То ин мавҷ ин ҷо навишта буд, ки `started_at` «қасдан фиристода намешавад,
 * зеро сервер лаҳзаи расиданро мегирад». Ин тахмин НОДУРУСТ буд ва бо санҷиши
 * ЗИНДА рад шуд:
 *
 *   `EquipmentDowntime.started_at = models.DateTimeField()` — бе `null`, бе
 *   `default`, ва `EquipmentDowntimeSerializer` онро на read-only мекунад ва
 *   на қимати пешфарз медиҳад. Ҷавоби воқеии сарҳад ба баданаи АЙНАН ҳамин
 *   форма:
 *       400 validation_error — details[0]: {"field":"started_at",
 *                                           "code":"required"}
 *
 * Яъне сабти шикаст аз PWA-и саҳро ҲЕҶ ГОҲ кор накардааст ва ҳеҷ тест инро
 * надид, зеро ҳамаи тестҳо `create`-ро мок мекарданд. Типи
 * `EquipmentDowntimeCreateBody.started_at?` низ ҳамон тахмини нодурустро
 * такрор мекунад — вай ихтиёрӣ НЕСТ.
 *
 * Эътирози аслӣ (соати телефон танзимшаванда аст) ҳақиқӣ мемонад, вале он
 * сабаби НАФИРИСТОДАН шуда наметавонад: сарҳад қиматро талаб мекунад ва
 * набудани он на «сервер худаш мегирад», балки 400 медиҳад. `toISOString()`
 * лаҳзаро бо минтақаи вақт (UTC) медиҳад, бинобар ин қимат ҳадди аққал
 * якмаъно аст ва сервер онро дар минтақаи ширкат нишон дода метавонад.
 */
function DowntimeForm({ equipmentId, allowed, busy, onSubmit }: DowntimeFormProps) {
  const { t, locale } = useLocale();
  const [reason, setReason] = useState("");
  const [severity, setSeverity] = useState<EquipmentDowntimeSeverity>("medium");

  if (!allowed) {
    return (
      <p style={{ margin: 0, fontSize: 13, color: fieldColors.textMuted }}>
        {t("field.equipment.noDowntimePermission")}:{" "}
        <code style={{ userSelect: "all" }}>{EQUIPMENT_DOWNTIME_PERMISSION}</code>
      </p>
    );
  }

  const empty = reason.trim() === "";

  return (
    <details className="bhfl-divider">
      <summary className="bhfl-touch" style={summaryStyle}>
        <span>{t("field.equipment.downtime")}</span>
        <IconChevronDown size={18} />
      </summary>
      <div style={{ display: "grid", gap: 10, marginTop: 4, marginBottom: 8 }}>
        <TextField
          label={t("field.equipment.downtimeReason")}
          value={reason}
          onChange={setReason}
        />
        <label style={{ display: "grid", gap: 6 }}>
          <span className="bhfl-label" style={{ marginBottom: 0 }}>
            {t("field.equipment.downtimeSeverity")}
          </span>
          <select
            className="bhfl-input"
            value={severity}
            onChange={(event) =>
              setSeverity(event.target.value as EquipmentDowntimeSeverity)
            }
          >
            {EQUIPMENT_DOWNTIME_SEVERITIES.map((code) => (
              <option key={code} value={code}>
                {translate(locale, `equipment.downtimeSeverity.${code}`)}
              </option>
            ))}
          </select>
        </label>

        {empty ? (
          <p role="alert" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: fieldColors.danger }}>
            {t("field.equipment.downtimeNeedReason")}
          </p>
        ) : null}

        <button
          type="button"
          className="bhfl-btn"
          data-testid="field-equipment-downtime-submit"
          disabled={busy || empty}
          onClick={() =>
            onSubmit({
              equipment: equipmentId,
              reason: reason.trim(),
              severity,
              // Лаҳзаи ҳозира бо минтақаи вақт — ниг. шарҳи болои компонент.
              started_at: new Date().toISOString(),
            })
          }
        >
          {t("field.equipment.downtimeSubmit")}
        </button>
      </div>
    </details>
  );
}

/** Сатри `<summary>` — тамоми паҳно ҳадафи ламс аст; чеврон ороишист. */
const summaryStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 8,
  fontSize: 15,
  fontWeight: 600,
  color: fieldColors.text,
  cursor: "pointer",
} as const;

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "date";
  decimal?: boolean;
}

function TextField({ label, value, onChange, type = "text", decimal = false }: TextFieldProps) {
  return (
    <label style={{ display: "grid", gap: 6 }}>
      <span className="bhfl-label" style={{ marginBottom: 0 }}>{label}</span>
      <input
        className="bhfl-input"
        type={type}
        inputMode={decimal ? "decimal" : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
