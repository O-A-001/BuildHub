"use client";

// Экрани «Ҳозирӣ» — `/field/attendance`.
//
// =============================================================================
// *** ДУ ҲАҚИҚАТИ НОГУВОР, КИ ИН ЭКРАН ПИНҲОН НАМЕКУНАД ***
// =============================================================================
//
// 【1. ГЕОЛОКАТСИЯ ДАР BACKEND УМУМАН НЕСТ】
// `AttendanceRecord` ва `AttendanceCheckInSerializer` ҳеҷ майдони координата,
// радиус ё geofence НАДОРАНД (`apps/workforce/models_attendance.py`,
// `serializers_attendance.py`). Аз ин рӯ ин экран дар ҳеҷ ҷо на «GPS-и
// бехатар» ваъда медиҳад ва на «санҷиши радиус» — ҳатто ҳамчун матни хурди
// таскиндиҳанда. Тугмае, ки «дар объект будан»-ро тасдиқ мекунад, дар ҳоле ки
// сервер ҷои корбарро НАМЕБИНАД, ҳуҷҷати қалбакии меҳнатист: он ба варақаи
// корвақт ва аз он ҷо ба маош меравад. Агар рӯзе координата пайдо шавад, вай
// аввал дар `AttendanceRecord` пайдо мешавад, на дар ин файл.
//
// Ҳамин сабаб «ҷойгиршавии дастгоҳ»-и намоишӣ низ ин ҷо НЕСТ: дар экране, ки
// ҳозириро сабт мекунад, ҳар нишони харита «санҷида шуд»-ро мефаҳмонад.
//
// 【2. КОРГАРИ ОДДӢ ХУДАШ QAЙД КАРДА НАМЕТАВОНАД】
// `AttendanceCheckInView.required_permission = workforce.manage_attendance`
// (`views_attendance.py:367`). Ин код дар бандли `_WF_OPERATE` аст ва ба
// нақшҳои `employee`/`contractor` ДОДА НАМЕШАВАД
// (`apps/permissions/constants.py`). Модели воқеӣ: прораб бригадаро қайд
// мекунад.
//
// Дар `constants.py` коди `workforce.self_attendance` аллакай ЭЪЛОН шудааст,
// вале он ба ҳеҷ нақш баста нашуд ва ҳеҷ view онро талаб намекунад — эзоҳи
// худи ҳамон файл (сатрҳои 1159–1179) инро ошкоро мегӯяд. Аз ин рӯ гейти ин
// экран маҳз `manage_attendance` аст ва НЕ `self_attendance`: бо коди дуюм
// тугма пайдо мешуд ва ҳар пахш 403 мегирифт — маҳз ҳамон «хато баъди пахш»,
// ки қоидаи лоиҳа манъ мекунад.
//
// Ба ҷои тугмаи мурда корбар матни фаҳмо мебинад: КӢ қайд мегузорад ва ӯ дар
// ин экран ЧӢ дида метавонад.
//
// 【3. `access/evaluate/` ҚАЙДРО НАМЕБАНДАД】
// `services_attendance.check_in` танҳо `_ensure_active_assignment`-ро месанҷад
// ва `evaluate_site_access`-ро УМУМАН даъват намекунад. Аз ин рӯ санҷиши
// дастрасӣ дар ин экран тугмаи ҶУДОи огоҳкунанда аст ва матни он ошкоро
// мегӯяд, ки қайдро намебандад. Агар он ба тугмаи «Оғози кор» ҳамроҳ карда
// мешуд, прораб бовар мекард, ки система коргари бе инструктажро намегузорад
// — ва он бовар нодуруст мебуд.

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import type {
  AttendanceRecord,
  AttendanceTodayResponse,
  Paginated,
  Project,
  ProjectRoster,
  SiteAccessEvaluation,
  WorkerAssignment,
  WorkShift,
} from "@buildhub/types";

import { IconCheck, IconCompliance } from "@buildhub/ui";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldBanner,
  FieldEmptyState,
  FieldErrorState,
  FieldListSection,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  fieldListStyle,
  fieldRowStyle,
  fieldStripeStyle,
  useFieldSharedStyles,
  type FieldTone,
} from "../shared";
import {
  FieldProjectPicker,
  fieldTime,
  useFieldAction,
  useFieldError,
  useFieldLoad,
} from "./_data";

/**
 * Иҷозати НАВИШТ. Ин ҷо ошкоро сахткод шудааст ва ин ҚАСДАН аст: гейти ин
 * экран бояд АЙНАН ҳамон коде бошад, ки `views_attendance.py` талаб мекунад.
 * Рӯзи васл шудани `workforce.self_attendance` ҳамин ЯК сатр иваз мешавад ва
 * `git blame` сабабро нишон медиҳад.
 */
export const ATTENDANCE_MANAGE_PERMISSION = "workforce.manage_attendance";

/** Ранги нишонаи ҳолат; коди ношинос -> хокистарӣ. */
const STATUS_TONES: Readonly<Record<string, FieldTone>> = {
  present: "success",
  late: "warning",
  partial: "warning",
  missing_checkout: "warning",
  absent: "danger",
  cancelled: "neutral",
  scheduled: "info",
  on_leave: "neutral",
  sick: "neutral",
  excused: "neutral",
};

export function FieldAttendanceView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useFieldError();
  useFieldSharedStyles();

  const canManage = hasPermission(ATTENDANCE_MANAGE_PERMISSION);

  const [projectId, setProjectId] = useState("");
  const [openWorker, setOpenWorker] = useState("");
  const [access, setAccess] = useState<SiteAccessEvaluation | null>(null);
  const [conflict, setConflict] = useState(false);

  // --- лоиҳаҳо ---------------------------------------------------------------
  const projects = useFieldLoad<Paginated<Project>>(
    () => client.projects({ page_size: 100, ordering: "name", is_active: true }),
    { deps: [] }
  );

  // --- қайдҳои имрӯз ---------------------------------------------------------
  const today = useFieldLoad<AttendanceTodayResponse>(
    () => client.workforce.attendance.today(projectId ? { project: projectId } : {}),
    { deps: [projectId] }
  );

  // --- номи БАСТҲО ------------------------------------------------------------
  //
  // `AttendanceRecord.shift_name` аз худи сервер меояд (`shift.template.name`).
  //
  // 【ТАЪРИХ — ЧАРО ИН ЭЗОҲ ҲАСТ】То ин ҷо серверайзери
  // `/workforce/attendance/today/` барои `shift` ҳеҷ майдони намоиш надошт —
  // танҳо UUID-и хом, баръакси `worker_display`, ки ҳамон ҷо буд. Дар санҷиши
  // ЗИНДА экран ба коргар маҳз инро чоп мекард:
  //
  //     Смена: ead5e969-e528-4403-a277-6b3f54b8e009
  //
  // Ҳалли муваққатӣ ЯК дархости иловагӣ ба `shifts/` ва харитаи
  // `id -> template_name` буд. Он кор мекард, вале қарзи мизоҷ мемонд.
  //
  // Ҳоло сабаби решагӣ дар backend ислоҳ шуд: `shift_name` дар
  // `AttendanceRecordSerializer` пайдо шуд ва queryset-и `today` низ
  // `select_related("shift__template")` гирифт, то N+1 набошад. Дархости
  // иловагӣ бартараф карда шуд — ин workaround набояд боқӣ монад.

  /**
   * Матни БАСТ барои як сатр.
   *
   * Се ҳолат ва ҳеҷ яке аз онҳо UUID нест:
   *   * баст умуман нест -> матни «бе баст»;
   *   * баст ҳаст, вале шаблон ном надорад -> ҲАМОН матни «бе баст», зеро
   *     «ном номаълум» ва «баст нест» барои коргар як маъно доранд ва ҳарду
   *     ҳеҷ амалро талаб намекунанд;
   *   * ном ҳаст -> номи шаблон.
   */
  const shiftLabel = useCallback(
    (record: AttendanceRecord): string => {
      const name = record.shift_name?.trim() ?? "";
      return name === "" ? t("field.attendance.shiftNone") : name;
    },
    [t]
  );

  // --- бригада (танҳо барои касе, ки қайд мегузорад) --------------------------
  const roster = useFieldLoad<ProjectRoster>(
    () => client.workforce.roster.get(projectId),
    { enabled: canManage && projectId !== "", deps: [projectId] }
  );

  const recordsByWorker = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const record of today.data?.results ?? []) {
      // Агар як корманд ду баст дошта бошад, сатри БЕ `check_out` муҳимтар
      // аст: маҳз он ҳоло кушода мондааст.
      const previous = map.get(record.worker);
      if (previous === undefined || (previous.check_out !== null && record.check_out === null)) {
        map.set(record.worker, record);
      }
    }
    return map;
  }, [today.data]);

  const refreshToday = useCallback(() => {
    today.reload();
  }, [today]);

  const checkIn = useFieldAction(async (worker: string) =>
    // `at` ҚАСДАН фиристода намешавад: соати телефон танзимшаванда аст ва
    // ҳамин майдон вақти омаданро қалбакӣ мекунад. Бе он сервер лаҳзаи
    // РАСИДАНИ дархостро мегирад — маҳз он чизе, ки `field.attendance.serverTime`
    // ба корбар мегӯяд.
    client.workforce.attendance.checkIn({ worker, project: projectId, source: "supervisor" })
  );

  const checkOut = useFieldAction(async (worker: string) =>
    client.workforce.attendance.checkOut({ worker, project: projectId })
  );

  const evaluate = useFieldAction(async (worker: string) =>
    client.workforce.siteAccess.evaluate({ worker, project: projectId })
  );

  const onCheckIn = useCallback(
    async (worker: string) => {
      const outcome = await checkIn.run(worker);
      if (outcome.status === "failed" && errors.isConflict(outcome.error)) setConflict(true);
      if (outcome.status === "done") refreshToday();
    },
    [checkIn, errors, refreshToday]
  );

  const onCheckOut = useCallback(
    async (worker: string) => {
      const outcome = await checkOut.run(worker);
      if (outcome.status === "failed" && errors.isConflict(outcome.error)) setConflict(true);
      if (outcome.status === "done") refreshToday();
    },
    [checkOut, errors, refreshToday]
  );

  const onEvaluate = useCallback(
    async (worker: string) => {
      setOpenWorker(worker);
      setAccess(null);
      const outcome = await evaluate.run(worker);
      if (outcome.status === "done") setAccess(outcome.data);
    },
    [evaluate]
  );

  const actionError = checkIn.error ?? checkOut.error ?? evaluate.error;

  return (
    <>
      <FieldPageHeader title={t("field.attendance.title")} />

      {conflict ? (
        <FieldBanner
          role="alert"
          tone="warning"
          testId="field-attendance-conflict"
          title={t("field.attendance.conflict")}
          message={translate(locale, "field.errors.stale_version")}
          action={
            <button
              type="button"
              className="bhfl-btn bhfl-btn-inline"
              onClick={() => {
                setConflict(false);
                refreshToday();
              }}
            >
              {t("field.common.action.refresh")}
            </button>
          }
        />
      ) : null}

      <FieldProjectPicker
        label={t("field.attendance.project")}
        placeholder={t("field.attendance.projectPick")}
        value={projectId}
        onChange={(next) => {
          setProjectId(next);
          setOpenWorker("");
          setAccess(null);
        }}
        state={projects}
      />

      {/*
        Матни ростқавлона дар бораи МАНБАИ вақт. Он ҷои ваъдаи «GPS»-ро
        мегирад: корбар бояд бидонад, ки кадом соат ҳукм мекунад — соати
        телефони ӯ ё соати сервер.
      */}
      <p style={{ margin: "10px 0 0", fontSize: 13, color: fieldColors.textMuted }}>
        {t("field.attendance.serverTime")}
      </p>

      {!canManage ? (
        <div
          data-testid="field-attendance-no-manage"
          style={{
            ...fieldCardStyle,
            ...fieldStripeStyle("neutral"),
            marginTop: 16,
            display: "grid",
            gap: 6,
          }}
        >
          <strong style={{ fontSize: 15 }}>{t("field.attendance.noManage")}</strong>
          <span style={{ fontSize: 14, color: fieldColors.textMuted }}>
            {t("field.attendance.noManageHint")}
          </span>
          <span style={{ fontSize: 12, color: fieldColors.textMuted }}>
            {t("field.common.requiredPermission")}:{" "}
            <code style={{ userSelect: "all" }}>{ATTENDANCE_MANAGE_PERMISSION}</code>
          </span>
        </div>
      ) : null}

      {actionError ? (
        <FieldErrorState
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError) || null}
          requiredPermission={errors.requiredPermission(actionError) || null}
          style={{ padding: "16px 4px" }}
        />
      ) : null}

      {/* --- қайдҳои имрӯз --- */}
      <FieldListSection title={t("field.attendance.todayList")}>
        {today.loading ? <FieldLoadingState /> : null}
        {today.error ? (
          <FieldErrorState
            message={errors.message(today.error)}
            requestId={errors.requestId(today.error) || null}
            onRetry={refreshToday}
          />
        ) : null}
        {!today.loading && !today.error && (today.data?.results.length ?? 0) === 0 ? (
          <FieldEmptyState
            title={t("field.attendance.empty")}
            hint={t("field.attendance.emptyHint")}
          />
        ) : null}

        <ul style={fieldListStyle} data-testid="field-attendance-today">
          {(today.data?.results ?? []).map((record) => (
            <li
              key={record.id}
              style={{
                ...fieldCardStyle,
                ...fieldStripeStyle(STATUS_TONES[record.status] ?? "neutral"),
                display: "grid",
                gap: 6,
              }}
            >
              <div style={fieldRowStyle}>
                <strong style={{ fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>
                  {record.worker_display}
                </strong>
                <FieldBadge
                  tone={STATUS_TONES[record.status] ?? "neutral"}
                  label={translate(locale, `workforce.attendanceStatus.${record.status}`)}
                />
              </div>
              <div style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.attendance.checkIn")}: {fieldTime(record.check_in)} ·{" "}
                {t("field.attendance.checkOut")}: {fieldTime(record.check_out)}
              </div>
              <div style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.attendance.shift")}: {shiftLabel(record)}
              </div>
              {record.late_minutes > 0 ? (
                <div style={{ fontSize: 13, fontWeight: 600, color: fieldColors.warning }}>
                  {t("field.attendance.late")}: {record.late_minutes} {t("field.attendance.minutes")}
                </div>
              ) : null}
              <div style={{ fontSize: 13, color: fieldColors.textMuted }}>
                {t("field.attendance.worked")}: {record.worked_minutes}{" "}
                {t("field.attendance.minutes")}
              </div>
            </li>
          ))}
        </ul>
      </FieldListSection>

      {/* --- бригада ва амалҳо --- */}
      {canManage ? (
        <FieldListSection title={t("field.attendance.crew")}>
          {projectId === "" ? (
            <FieldEmptyState
              variant="noResults"
              title={t("field.attendance.projectPick")}
              hint=""
            />
          ) : null}
          {roster.loading ? <FieldLoadingState /> : null}
          {roster.error ? (
            <FieldErrorState
              message={errors.message(roster.error)}
              requestId={errors.requestId(roster.error) || null}
              onRetry={roster.reload}
            />
          ) : null}
          {!roster.loading && !roster.error && projectId !== "" &&
          (roster.data?.workers.length ?? 0) === 0 ? (
            <FieldEmptyState title={t("field.attendance.crewEmpty")} hint="" />
          ) : null}

          <ul style={fieldListStyle} data-testid="field-attendance-crew">
            {(roster.data?.workers ?? []).map((assignment) => (
              <CrewRow
                key={assignment.id}
                assignment={assignment}
                record={recordsByWorker.get(assignment.worker) ?? null}
                busy={checkIn.loading || checkOut.loading}
                open={openWorker === assignment.worker}
                access={openWorker === assignment.worker ? access : null}
                accessLoading={evaluate.loading && openWorker === assignment.worker}
                onCheckIn={onCheckIn}
                onCheckOut={onCheckOut}
                onEvaluate={onEvaluate}
              />
            ))}
          </ul>
        </FieldListSection>
      ) : null}
    </>
  );
}

// =============================================================================
// Ҷузъҳои дохилӣ
// =============================================================================

interface CrewRowProps {
  assignment: WorkerAssignment;
  record: AttendanceRecord | null;
  busy: boolean;
  open: boolean;
  access: SiteAccessEvaluation | null;
  accessLoading: boolean;
  onCheckIn: (worker: string) => void;
  onCheckOut: (worker: string) => void;
  onEvaluate: (worker: string) => void;
}

function CrewRow({
  assignment,
  record,
  busy,
  open,
  access,
  accessLoading,
  onCheckIn,
  onCheckOut,
  onEvaluate,
}: CrewRowProps) {
  const { t, locale } = useLocale();

  const checkedIn = record !== null && record.check_in !== null;
  const checkedOut = record !== null && record.check_out !== null;
  // Стрипи корт: ҳанӯз наомада -> хокистарӣ, дар объект -> сабз, рафта -> кабуд.
  const stripe: FieldTone = !checkedIn ? "neutral" : checkedOut ? "info" : "success";

  return (
    <li style={{ ...fieldCardStyle, ...fieldStripeStyle(stripe), display: "grid", gap: 10 }}>
      <div style={fieldRowStyle}>
        <strong style={{ fontSize: 16, minWidth: 0, overflowWrap: "anywhere" }}>
          {assignment.worker_display}
        </strong>
        <span style={{ fontSize: 13, color: fieldColors.textMuted, flex: "0 0 auto" }}>
          {assignment.worker_number}
        </span>
      </div>

      <div style={{ fontSize: 13, color: fieldColors.textMuted }}>
        {t("field.attendance.assignment")}:{" "}
        {translate(locale, `workforce.assignmentStatus.${assignment.status}`)}
      </div>

      {/*
        Тугмаи check-in ТАНҲО ҳангоми набудани қайд render мешавад, ва check-out
        ТАНҲО ҳангоми қайди кушода. Ҳолати сеюм («ҳам омад, ҳам рафт») ҳеҷ
        тугма надорад: такрори он дар сервер 409 мегирад ва тугма ба доми
        «хато баъди пахш» табдил меёфт.
      */}
      {!checkedIn ? (
        <button
          type="button"
          className="bhfl-btn bhfl-btn-primary"
          disabled={busy}
          onClick={() => onCheckIn(assignment.worker)}
        >
          <IconCheck size={18} />
          <span>{t("field.attendance.checkInAction")}</span>
        </button>
      ) : null}

      {checkedIn && !checkedOut ? (
        <button
          type="button"
          className="bhfl-btn"
          disabled={busy}
          onClick={() => onCheckOut(assignment.worker)}
        >
          {t("field.attendance.checkOutAction")}
        </button>
      ) : null}

      <button
        type="button"
        className="bhfl-btn"
        disabled={accessLoading}
        onClick={() => onEvaluate(assignment.worker)}
      >
        <IconCompliance size={18} />
        <span>{t("field.attendance.accessCheck")}</span>
      </button>

      {open ? (
        <div
          className="bhfl-divider"
          style={{ display: "grid", gap: 6 }}
          data-testid="field-attendance-access"
        >
          <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.attendance.accessAdvisory")}
          </span>
          {accessLoading ? <FieldLoadingState rows={1} /> : null}
          {access !== null ? (
            <>
              <FieldBadge
                tone={access.allowed ? "success" : "danger"}
                label={
                  access.allowed
                    ? t("field.attendance.accessAllowed")
                    : t("field.attendance.accessBlocked")
                }
              />
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                {access.blocked.map((block) => (
                  <li key={`${block.code}-${block.kind}`}>
                    {translate(locale, `workforce.accessBlock.${block.code}`)}
                  </li>
                ))}
                {access.warnings.map((warning) => (
                  <li key={`${warning.code}-${warning.kind}`}>
                    {translate(locale, `workforce.accessWarning.${warning.code}`)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
