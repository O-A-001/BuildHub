"use client";

// Саҳифаи ЭЪЛОН БА ХАРИДОРОН — `/messages/announcements` (Phase 16).
//
// *** МАСЪАЛАЕ, КИ ИН САҲИФА ҲАЛ МЕКУНАД ***
//
// Backend ду сарҳади тайёр дошт (`/messages/bulk/plan/` ва `/execute/`) бо
// дарвозаи розигӣ, ду ҳадди fan-out, идемпотентии сатҳи база ва аудиторияи
// харидорони портал. Ва ҳеҷ мизоҷ онҳоро даъват намекард. Яъне тамоми он
// ҳимоя дар МАҲСУЛОТ вуҷуд надошт ва «эълон ба харидорони лоиҳа» ҳамон роҳи
// кӯҳна мемонд — содироти дастӣ ба CSV ва фиристодан аз клиенти почта, ки дар
// он на розигӣ санҷида мешавад, на ҳад, на такрор.
//
// *** СЕ ҚОИДАИ ИН САҲИФА ***
//
//   1. ФИРИСТОДАН БЕ ПЕШНАМОИШ ИМКОННОПАЗИР АСТ. Тугма то плани ТОЗА кушода
//      намешавад, ва плани ба доираи КӮҲНА тааллуқдошта «тоза» ҳисоб намешавад:
//      `plan_id` доираро дар ХУДАШ дорад ва сервер онро аз нав намепурсад.
//   2. ҲЕҶ ВАЪДАИ ДУРӮҒ. Саҳифа «фиристода шуд» намегӯяд — вай мегӯяд, чанд
//      САТР сохта шуд. Ҳолати ҳақиқии ҳар канал аз реестри сервер меояд ва
//      канали `is_demo` ошкоро «ба гиранда НАМЕРАСАД» тамға мегирад.
//   3. ҲЕҶ МАТРИТСАИ ТАХМИНӢ. Қиматҳои иҷозатдодашудаи `roles`/`link_statuses`
//      танҳо аз ҶАВОБИ СЕРВЕР меоянд (`details.allowed`). То он вақт саҳифа
//      филтрро умуман нишон намедиҳад ва пешфарзи backend кор мекунад.
//
// *** ЧАРО КАЛИДИ ИДЕМПОТЕНТӢ БА `plan_id` БАСТА МЕШАВАД ***
// Калид дар лаҳзаи гирифтани ПЛАН сохта мешавад, на дар лаҳзаи клик. Ҳамин
// тавр клики дукарата, retry-и шабака ва ҳатто дубора кушодани ҳамон план
// ҲАМОН калидро мефиристанд — сервер ҷавоби аввалро такрор мекунад
// (`already_executed: true`) ва партия ду бор намеравад. Калиди дар клик
// сохташуда ҳар бор НАВ мешуд ва маҳз он такрорро мегузаронд, ки ин сарлавҳа
// бояд бандад.

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { notificationChannelName } from "@buildhub/i18n";
import type {
  Building,
  MessageBulkChoices,
  MessageBulkPlan,
  MessageBulkResult,
  MessageBulkScope,
  NotificationChannelRegistry,
  Project,
  UnitListItem,
} from "@buildhub/types";
import {
  MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
  hasMessageBulkScope,
  messageBulkResultBlocked,
  messageBulkScopePayload,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  BULK_OUTCOME_TONES,
  CHANNEL_STATE_TONES,
  NOTIFICATION_PERMISSIONS,
  NotificationBadge,
  NotificationBanner,
  NotificationErrorState,
  NotificationField,
  NotificationLoadingState,
  NotificationPageHeader,
  NotificationSection,
  NotificationTable,
  announcementSendGate,
  announcementSignature,
  announcementStep,
  bulkOutcomeLabelKey,
  checkboxStyle,
  dateTimeText,
  monoStyle,
  newIdempotencyKey,
  notificationColors,
  notificationControlStyle,
  notificationRoutes,
  useAnnouncementStyles,
  useNotificationError,
  useNotificationMutation,
  useNotificationQuery,
  type AnnouncementStep,
} from "../shared";
// *** ЧАРО `channelState` АЗ САҲИФАИ ТАНЗИМОТ ГИРИФТА МЕШАВАД ***
// Он функсияи СОФ аст ва ба саволи «оё ин канал воқеан кор мекунад» ҷавоб
// медиҳад. Нусхаи дуюми ҳамон қоида дар ин файл маҳз ҳамон камбудиро месохт,
// ки мавҷи W1 бастааст: ду саҳифа дар бораи ҳамон канал ду ҷумлаи гуногун
// мегуфтанд ва яке аз онҳо ба корбар ваъдаи дурӯғ медод.
import { channelState } from "./settings-view";

/**
 * Чанд сатр аз рӯйхати объектҳо гирифта мешавад.
 *
 * Ҳадди ОШКОР: агар ширкат аз ин зиёд лоиҳа дошта бошад, саҳифа ин ҳақиқатро
 * менависад, на ин ки рӯйхати нопурраро ҳамчун пурра нишон медиҳад. Филтр дар
 * тарафи МИЗОҶ иҷро мешавад (`building.project === …`), зеро сарҳадҳои
 * `/buildings/` ва `/units/` филтри `project`-ро кафолат намедиҳанд ва DRF
 * параметри ношиносро ХОМӮШОНА мепартояд — рӯйхати «филтршуда»-и қалбакӣ аз
 * рӯйхати ошкоро нопурра бадтар аст.
 */
const SCOPE_PAGE_SIZE = 200;

interface ScopeOption {
  id: string;
  label: string;
}

function projectOptions(rows: readonly Project[]): ScopeOption[] {
  return rows.map((row) => ({ id: row.id, label: row.code ? `${row.name} · ${row.code}` : row.name }));
}

function buildingOptions(rows: readonly Building[], project: string): ScopeOption[] {
  return rows
    .filter((row) => project === "" || row.project === project)
    .map((row) => ({ id: row.id, label: row.code ? `${row.name} · ${row.code}` : row.name }));
}

function unitOptions(
  rows: readonly UnitListItem[],
  project: string,
  building: string
): ScopeOption[] {
  return rows
    .filter((row) => (project === "" || row.project === project) && (building === "" || row.building === building))
    .map((row) => ({ id: row.id, label: row.label || row.number }));
}

/** Сетри як рақами пешнамоиш/натиҷа. */
function StatCell({
  label,
  value,
  emphasis = false,
  testId,
}: {
  label: string;
  value: number;
  emphasis?: boolean;
  testId?: string;
}) {
  return (
    <div className="bhbu-stat" data-emphasis={emphasis ? "1" : "0"} data-testid={testId}>
      <span className="bhbu-stat-value">{value}</span>
      <span className="bhbu-stat-label">{label}</span>
    </div>
  );
}

export function AnnouncementView() {
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();
  const errors = useNotificationError();
  useAnnouncementStyles();

  const canSend = hasPermission(NOTIFICATION_PERMISSIONS.sendBulk);

  const [scope, setScope] = useState<MessageBulkScope>({});
  const [roles, setRoles] = useState<string[] | undefined>(undefined);
  const [linkStatuses, setLinkStatuses] = useState<string[] | undefined>(undefined);
  const [choices, setChoices] = useState<MessageBulkChoices | null>(null);
  const [plan, setPlan] = useState<MessageBulkPlan | null>(null);
  const [planSignature, setPlanSignature] = useState<string>("");
  const [planAt, setPlanAt] = useState<number>(0);
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<MessageBulkResult | null>(null);

  // Калид ба `plan_id` баста аст ва дар `ref` мемонад: `state` дар клики
  // дукарата ҳанӯз нав нашуда буд ва ду дархост ду калиди гуногун мегирифтанд.
  const keysRef = useRef<Map<string, string>>(new Map());

  const projects = useNotificationQuery(
    () => client.projects({ page: 1, page_size: SCOPE_PAGE_SIZE }),
    { keepPreviousData: true }
  );
  const buildings = useNotificationQuery(
    () => client.buildings({ page: 1, page_size: SCOPE_PAGE_SIZE }),
    { keepPreviousData: true }
  );
  const units = useNotificationQuery(
    () => client.units({ page: 1, page_size: SCOPE_PAGE_SIZE }),
    { keepPreviousData: true }
  );
  const registry = useNotificationQuery<NotificationChannelRegistry>(
    () => client.notifications.channels(),
    { keepPreviousData: true }
  );

  const signature = announcementSignature(scope, roles, linkStatuses);
  const step: AnnouncementStep = announcementStep({
    hasScope: hasMessageBulkScope(scope),
    hasPlan: plan !== null,
    planIsCurrent: plan !== null && planSignature === signature,
    hasResult: result !== null,
  });

  const planRequest = useCallback(
    () => ({
      template_code: MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
      ...messageBulkScopePayload(scope),
      ...(roles === undefined ? {} : { roles }),
      ...(linkStatuses === undefined ? {} : { link_statuses: linkStatuses }),
    }),
    [linkStatuses, roles, scope]
  );

  const preview = useNotificationMutation(
    async () => client.notifications.bulk.plan(planRequest()),
    {
      onSuccess: (data) => {
        setPlan(data);
        setPlanSignature(signature);
        setPlanAt(Date.now());
        setConfirmed(false);
        // Ҳар плани НАВ калиди НАВ мегирад; такрори ҲАМОН план бошад калиди
        // кӯҳнаро нигоҳ медорад — маҳз ин ду хосият якҷоя такрорро мебанданд.
        if (!keysRef.current.has(data.plan_id)) {
          keysRef.current.set(data.plan_id, newIdempotencyKey());
        }
      },
    }
  );

  const discover = useNotificationMutation(
    async () =>
      client.notifications.bulk.discoverChoices({
        template_code: MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
        ...messageBulkScopePayload(scope),
      }),
    { onSuccess: (data) => setChoices(data) }
  );

  const send = useNotificationMutation(
    async (planId: string, key: string) => client.notifications.bulk.execute(planId, key),
    { onSuccess: (data) => setResult(data) }
  );

  const updateScope = useCallback((patch: MessageBulkScope): void => {
    setScope((previous) => ({ ...previous, ...patch }));
    // Плани кӯҳна НЕСТ карда намешавад: `announcementStep` онро аз рӯи имзо
    // «кӯҳна» мешуморад ва саҳифа ин ҳақиқатро ОШКОРО менависад. Пок кардани
    // хомӯшонаи он рақамҳоро аз экран мебурд ва корбар намефаҳмид, ки чаро.
    setConfirmed(false);
  }, []);

  // `?? []` литерали НАВ дар ҳар render месозад. Он гоҳ вобастагиҳои `useMemo`-и
  // поён ҳар дафъа тағйир мекарданд ва кэш маънои худро гум мекард — маҳз
  // ҳамонро `react-hooks/exhaustive-deps` огоҳ мекунад.
  const projectRows = useMemo(() => projects.data?.results ?? [], [projects.data]);
  const buildingRows = useMemo(() => buildings.data?.results ?? [], [buildings.data]);
  const unitRows = useMemo(() => units.data?.results ?? [], [units.data]);

  const scopeTruncated =
    (projects.data !== null && projects.data.count > projectRows.length) ||
    (buildings.data !== null && buildings.data.count > buildingRows.length) ||
    (units.data !== null && units.data.count > unitRows.length);

  const scopeError = projects.error ?? buildings.error ?? units.error ?? null;

  const currentProject = scope.project ?? "";
  const currentBuilding = scope.building ?? "";

  const options = useMemo(
    () => ({
      project: projectOptions(projectRows),
      building: buildingOptions(buildingRows, currentProject),
      unit: unitOptions(unitRows, currentProject, currentBuilding),
    }),
    [buildingRows, currentBuilding, currentProject, projectRows, unitRows]
  );

  const channels = registry.data?.channels ?? [];
  const resolved = registry.data?.resolved ?? false;

  const planIsStale = plan !== null && planSignature !== signature;
  const gate = announcementSendGate({
    canSend,
    step,
    willSend: plan?.will_send ?? 0,
    confirmed,
    busy: send.loading,
  });

  const idempotencyKey = plan === null ? "" : (keysRef.current.get(plan.plan_id) ?? "");

  const restart = useCallback((): void => {
    setResult(null);
    setPlan(null);
    setPlanSignature("");
    setConfirmed(false);
  }, []);

  const toggleValue = (
    values: string[] | undefined,
    value: string,
    checked: boolean
  ): string[] => {
    const current = values ?? [];
    return checked ? [...new Set([...current, value])] : current.filter((item) => item !== value);
  };

  const steps: AnnouncementStep[] = ["scope", "preview", "confirm", "result"];
  const stepLabel: Record<AnnouncementStep, string> = {
    scope: t("notifications.bulk.step.scope"),
    preview: t("notifications.bulk.step.preview"),
    confirm: t("notifications.bulk.step.confirm"),
    result: t("notifications.bulk.step.result"),
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <NotificationPageHeader
        title={t("notifications.bulk.title")}
        subtitle={t("notifications.bulk.subtitle")}
        actions={
          <Link href={notificationRoutes.list} className="bhbu-focusable">
            {t("notifications.nav.list")}
          </Link>
        }
        meta={
          <ol className="bhbu-steps">
            {steps.map((name) => (
              <li
                key={name}
                className="bhbu-step"
                aria-current={name === step ? "step" : undefined}
                data-step={name}
              >
                {stepLabel[name]}
              </li>
            ))}
          </ol>
        }
      />

      {/*
        Ҷумлаи ҲАҚИҚАТ дар боло, на дар поён: корбар бояд ПЕШ аз пур кардани
        форма бидонад, ки ин саҳифа чиро кафолат медиҳад ва чиро — не.
      */}
      <NotificationBanner
        tone="neutral"
        role="status"
        testId="bulk-no-guarantee"
        title={t("notifications.bulk.delivery.title")}
        message={t("notifications.bulk.delivery.noGuarantee")}
      />

      {canSend ? null : (
        <NotificationErrorState
          variant="forbidden"
          message={t("notifications.bulk.permissionRequired")}
          requiredPermission={NOTIFICATION_PERMISSIONS.sendBulk}
        />
      )}

      {/* --- Қадами 1: доира ------------------------------------------------ */}
      <NotificationSection
        title={t("notifications.bulk.scope.title")}
        description={t("notifications.bulk.scope.description")}
      >
        {scopeError === null ? null : (
          <NotificationErrorState
            compact
            variant={errors.isForbidden(scopeError) ? "forbidden" : "error"}
            message={errors.message(scopeError)}
            hint={t("notifications.bulk.scope.loadError")}
            requestId={errors.requestId(scopeError) || null}
            onRetry={() => {
              projects.reload();
              buildings.reload();
              units.reload();
            }}
          />
        )}

        {scopeTruncated ? (
          <NotificationBanner
            tone="warning"
            role="status"
            testId="bulk-scope-truncated"
            title={t("notifications.bulk.scope.title")}
            message={t("notifications.bulk.scope.hint")}
            hint={t("notifications.bulk.scope.loadError")}
          />
        ) : null}

        {projects.loading && projects.data === null ? (
          <NotificationLoadingState rows={3} />
        ) : (
          <div className="bhbu-grid">
            {(
              [
                ["project", t("notifications.bulk.scope.project"), options.project],
                ["building", t("notifications.bulk.scope.building"), options.building],
                ["unit", t("notifications.bulk.scope.unit"), options.unit],
              ] as const
            ).map(([field, label, rows]) => (
              <NotificationField key={field} label={label} htmlFor={`bulk-scope-${field}`}>
                {({ describedBy }) => (
                  <select
                    id={`bulk-scope-${field}`}
                    data-testid={`bulk-scope-${field}`}
                    aria-describedby={describedBy}
                    disabled={!canSend}
                    style={notificationControlStyle(false)}
                    value={scope[field] ?? ""}
                    onChange={(event) => updateScope({ [field]: event.target.value })}
                  >
                    <option value="">{t("notifications.bulk.scope.placeholder")}</option>
                    {rows.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.label}
                      </option>
                    ))}
                  </select>
                )}
              </NotificationField>
            ))}
          </div>
        )}

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("notifications.bulk.scope.hint")}
        </p>

        {step === "scope" ? (
          <p role="status" style={{ margin: 0, fontSize: 13, color: notificationColors.danger }}>
            {t("notifications.bulk.scope.required")}
          </p>
        ) : null}
      </NotificationSection>

      {/* --- Қолаб ---------------------------------------------------------- */}
      <NotificationSection
        title={t("notifications.bulk.template.title")}
        description={t("notifications.bulk.template.description")}
      >
        <p style={{ margin: 0, fontSize: 13 }}>
          <span className="muted">{`${t("notifications.bulk.template.code")}: `}</span>
          <span style={monoStyle} data-testid="bulk-template-code">
            {MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE}
          </span>
        </p>
        {plan === null ? null : (
          <p style={{ margin: 0, fontSize: 13 }}>
            <span className="muted">{`${t("notifications.bulk.template.notificationType")}: `}</span>
            <span style={monoStyle}>{plan.notification_type}</span>
          </p>
        )}
      </NotificationSection>

      {/* --- Филтрҳо (танҳо аз рӯи ҷавоби СЕРВЕР) ---------------------------- */}
      <NotificationSection
        title={t("notifications.bulk.filters.title")}
        description={t("notifications.bulk.filters.description")}
      >
        {choices === null ? (
          <>
            <p style={{ margin: 0, fontSize: 13 }}>
              {t("notifications.bulk.filters.serverDefault")}
            </p>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("notifications.bulk.filters.discoverHint")}
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="bhbu-focusable"
                data-testid="bulk-discover"
                disabled={!canSend || step === "scope" || discover.loading}
                onClick={() => void discover.mutate()}
              >
                {discover.loading
                  ? t("notifications.bulk.filters.discovering")
                  : t("notifications.bulk.filters.discover")}
              </button>
            </div>
            {step === "scope" ? (
              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                {t("notifications.bulk.filters.needScope")}
              </p>
            ) : null}
          </>
        ) : (
          <>
            {(
              [
                [
                  "roles",
                  t("notifications.bulk.filters.roles"),
                  choices.roles,
                  roles,
                  setRoles,
                ],
                [
                  "link_statuses",
                  t("notifications.bulk.filters.linkStatuses"),
                  choices.link_statuses,
                  linkStatuses,
                  setLinkStatuses,
                ],
              ] as const
            ).map(([field, label, allowed, selected, setSelected]) =>
              allowed.length === 0 ? null : (
                <div key={field} className="stack" style={{ gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
                  <div className="bhbu-choices" data-testid={`bulk-choices-${field}`}>
                    {allowed.map((value) => (
                      <label key={value} className="bhbu-choice">
                        <input
                          type="checkbox"
                          style={checkboxStyle}
                          disabled={!canSend}
                          checked={(selected ?? []).includes(value)}
                          onChange={(event) => {
                            const next = toggleValue(selected, value, event.target.checked);
                            // Рӯйхати ХОЛӢ ба сервер намеравад: он `400`
                            // мегирад. Ҷои он `undefined` — «пешфарзи сервер».
                            setSelected(next.length === 0 ? undefined : next);
                            setConfirmed(false);
                          }}
                        />
                        {/*
                          Қимат ҲАМОН тавре нишон дода мешавад, ки сервер онро
                          навишт. Тарҷумаи дастӣ манбаи дуюми ҳақиқат месохт ва
                          рӯзи илова шудани қимати нав калиди хом мебаромад.
                        */}
                        <span style={monoStyle}>{value}</span>
                      </label>
                    ))}
                  </div>
                  {(selected ?? []).length === 0 ? (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {t("notifications.bulk.filters.serverDefault")}
                    </span>
                  ) : null}
                </div>
              )
            )}
            {choices.roles.length === 0 && choices.link_statuses.length === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: 13 }}>
                {t("notifications.bulk.filters.unknown")}
              </p>
            ) : null}
          </>
        )}

        {discover.error !== null && discover.error !== undefined ? (
          <NotificationErrorState
            compact
            variant={errors.isForbidden(discover.error) ? "forbidden" : "error"}
            message={errors.message(discover.error)}
            requestId={errors.requestId(discover.error) || null}
          />
        ) : null}
      </NotificationSection>

      {/* --- Қадами 2: пешнамоиш -------------------------------------------- */}
      <NotificationSection
        title={t("notifications.bulk.preview.title")}
        description={t("notifications.bulk.preview.description")}
        actions={
          <button
            type="button"
            className="primary bhbu-focusable"
            data-testid="bulk-preview"
            disabled={!canSend || !hasMessageBulkScope(scope) || preview.loading}
            onClick={() => void preview.mutate()}
          >
            {preview.loading
              ? t("notifications.bulk.preview.running")
              : plan === null
                ? t("notifications.bulk.preview.run")
                : t("notifications.bulk.preview.again")}
          </button>
        }
      >
        {preview.error !== null && preview.error !== undefined ? (
          <NotificationErrorState
            compact
            variant={
              errors.isForbidden(preview.error)
                ? "forbidden"
                : errors.isNotFound(preview.error)
                  ? "notFound"
                  : "error"
            }
            message={errors.message(preview.error)}
            requestId={errors.requestId(preview.error) || null}
          />
        ) : null}

        {planIsStale ? (
          <NotificationBanner
            tone="warning"
            role="alert"
            testId="bulk-plan-stale"
            title={t("notifications.bulk.preview.again")}
            message={t("notifications.bulk.preview.stale")}
          />
        ) : null}

        {plan === null ? (
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            {t("notifications.bulk.preview.description")}
          </p>
        ) : (
          <>
            <div className="bhbu-stats" data-testid="bulk-plan-stats">
              <StatCell label={t("notifications.bulk.preview.total")} value={plan.total} />
              <StatCell
                emphasis
                testId="bulk-will-send"
                label={t("notifications.bulk.preview.willSend")}
                value={plan.will_send}
              />
              <StatCell label={t("notifications.bulk.preview.allowed")} value={plan.allowed} />
              <StatCell label={t("notifications.bulk.preview.deferred")} value={plan.deferred} />
              <StatCell
                label={t("notifications.bulk.preview.blockedConsent")}
                value={plan.blocked_by_consent}
              />
              <StatCell
                label={t("notifications.bulk.preview.blockedPreference")}
                value={plan.blocked_by_preference}
              />
            </div>

            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              {t("notifications.bulk.preview.willSendHint")}
            </p>

            {plan.total === 0 ? (
              <p role="status" style={{ margin: 0, fontSize: 13 }}>
                {t("notifications.bulk.preview.empty")}
              </p>
            ) : null}

            <p style={{ margin: 0, fontSize: 12 }}>
              <span className="muted">{`${t("notifications.bulk.preview.planId")}: `}</span>
              <span style={monoStyle} data-testid="bulk-plan-id">
                {plan.plan_id}
              </span>
            </p>
            <p style={{ margin: 0, fontSize: 12 }} data-testid="bulk-plan-expires">
              <span className="muted">{`${t("notifications.bulk.preview.expires")}: `}</span>
              {dateTimeText(locale, new Date(planAt + plan.expires_in * 1000).toISOString())}
            </p>

            {plan.sample.length === 0 ? null : (
              <>
                <NotificationTable
                  caption={t("notifications.bulk.sample.caption")}
                  rows={plan.sample}
                  rowKey={(row) => row.recipient_id}
                  columns={[
                    {
                      key: "recipient",
                      header: t("notifications.bulk.sample.recipient"),
                      render: (row) => <span style={monoStyle}>{row.recipient_id}</span>,
                    },
                    {
                      key: "outcome",
                      header: t("notifications.bulk.sample.outcome"),
                      render: (row) => (
                        <NotificationBadge
                          label={t(bulkOutcomeLabelKey(row.outcome))}
                          code={row.outcome}
                          toneMap={BULK_OUTCOME_TONES}
                        />
                      ),
                    },
                    {
                      key: "reason",
                      header: t("notifications.bulk.sample.reason"),
                      hideOnMobile: true,
                      render: (row) => <span style={monoStyle}>{row.reason || "—"}</span>,
                    },
                  ]}
                />
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {t("notifications.bulk.sample.hint")}
                </p>
              </>
            )}
          </>
        )}
      </NotificationSection>

      {/* --- Каналҳо: ҳақиқат дар бораи таҳвил ------------------------------- */}
      <NotificationSection
        title={t("notifications.bulk.delivery.title")}
        description={t("notifications.bulk.delivery.description")}
      >
        {resolved ? null : (
          <NotificationBanner
            tone="warning"
            role="status"
            testId="bulk-registry-unknown"
            title={t("notifications.channels.unknown")}
            message={t("notifications.bulk.delivery.unknown")}
          />
        )}
        <div className="bhbu-grid">
          {channels.map((channel) => {
            const state = channelState(channel, resolved);
            const noticeKey =
              state === "demo"
                ? "notifications.bulk.delivery.demo"
                : state === "unavailable"
                  ? "notifications.bulk.delivery.unavailable"
                  : state === "unknown"
                    ? "notifications.bulk.delivery.unknown"
                    : "";
            return (
              <div
                key={channel.code}
                data-channel={channel.code}
                data-state={state}
                className="stack"
                style={{
                  gap: 6,
                  padding: 12,
                  borderRadius: 10,
                  border: `1px solid ${notificationColors.border}`,
                  background:
                    state === "available"
                      ? notificationColors.surface
                      : notificationColors.surfaceMuted,
                }}
              >
                <div className="row" style={{ gap: 8, justifyContent: "space-between" }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>
                    {notificationChannelName(locale, channel.code)}
                  </span>
                  <NotificationBadge
                    label={t(
                      state === "available"
                        ? "notifications.channels.available"
                        : state === "demo"
                          ? "notifications.channels.demo"
                          : state === "unavailable"
                            ? "notifications.channels.unavailable"
                            : "notifications.channels.unknown"
                    )}
                    code={state}
                    toneMap={CHANNEL_STATE_TONES}
                  />
                </div>
                {noticeKey === "" ? null : (
                  <p
                    data-testid={`bulk-channel-reason-${channel.code}`}
                    style={{ margin: 0, fontSize: 12, color: notificationColors.textMuted }}
                  >
                    {t(noticeKey)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </NotificationSection>

      {/* --- Қадами 3: тасдиқ ------------------------------------------------ */}
      <NotificationSection
        title={t("notifications.bulk.confirm.title")}
        description={t("notifications.bulk.confirm.description")}
      >
        <label className="row" style={{ gap: 8, fontSize: 14, fontWeight: 600 }}>
          <input
            type="checkbox"
            data-testid="bulk-confirm"
            style={checkboxStyle}
            disabled={!canSend || step !== "confirm"}
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          {t("notifications.bulk.confirm.checkbox")}
        </label>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("notifications.bulk.confirm.idempotency")}
        </p>

        {/*
          §28: тугмаи хокистарии бесабаб манъ аст — ҳар шохаи «не» ҷумлаи
          ХУДРО дорад ва он маҳз дар ҳамин ҷо навишта мешавад.
        */}
        {gate.reasonKey === "" ? null : (
          <p
            role="status"
            data-testid="bulk-send-reason"
            data-reason={gate.reasonKey}
            style={{ margin: 0, fontSize: 13 }}
          >
            {t(gate.reasonKey)}
          </p>
        )}

        {send.error !== null && send.error !== undefined ? (
          <NotificationErrorState
            compact
            variant={
              errors.isForbidden(send.error)
                ? "forbidden"
                : errors.isNotFound(send.error)
                  ? "notFound"
                  : errors.isRateLimited(send.error)
                    ? "rateLimited"
                    : "error"
            }
            message={errors.message(send.error)}
            requestId={errors.requestId(send.error) || null}
          />
        ) : null}

        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className="primary bhbu-focusable"
            data-testid="bulk-send"
            disabled={!gate.enabled}
            onClick={() => {
              if (plan === null || idempotencyKey === "") return;
              void send.mutate(plan.plan_id, idempotencyKey);
            }}
          >
            {send.loading
              ? t("notifications.bulk.confirm.sending")
              : t("notifications.bulk.confirm.send")}
          </button>
        </div>
      </NotificationSection>

      {/* --- Натиҷа ---------------------------------------------------------- */}
      {result === null ? null : (
        <NotificationSection
          title={t("notifications.bulk.result.title")}
          description={t("notifications.bulk.result.hint")}
          actions={
            <button
              type="button"
              className="bhbu-focusable"
              data-testid="bulk-restart"
              onClick={restart}
            >
              {t("notifications.bulk.result.startNew")}
            </button>
          }
        >
          {result.already_executed ? (
            <NotificationBanner
              tone="warning"
              role="alert"
              testId="bulk-already-executed"
              title={t("notifications.bulk.result.title")}
              message={t("notifications.bulk.result.alreadyExecuted")}
            />
          ) : null}

          <div className="bhbu-stats" data-testid="bulk-result-stats">
            <StatCell
              emphasis
              testId="bulk-result-created"
              label={t("notifications.bulk.result.created")}
              value={result.created}
            />
            <StatCell
              label={t("notifications.bulk.result.blockedTotal")}
              value={messageBulkResultBlocked(result)}
            />
            <StatCell
              label={t("notifications.bulk.result.blockedConsent")}
              value={result.blocked_by_consent}
            />
            <StatCell
              label={t("notifications.bulk.result.blockedPreference")}
              value={result.blocked_by_preference}
            />
            <StatCell
              label={t("notifications.bulk.result.notEligible")}
              value={result.not_eligible}
            />
            <StatCell
              label={t("notifications.bulk.result.duplicates")}
              value={result.duplicates}
            />
          </div>

          {/*
            Ҷумлаи ниҳоӣ боз ҳамон ҳақиқатро такрор мекунад: рақам сатрҳоро
            мешуморад. «Фиристода шуд» дар ин саҳифа ҳеҷ ҷо навишта намешавад.
          */}
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("notifications.bulk.delivery.noGuarantee")}
          </p>
        </NotificationSection>
      )}
    </div>
  );
}
