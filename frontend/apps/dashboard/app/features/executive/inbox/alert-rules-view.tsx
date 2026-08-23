"use client";

// `/executive/alerts/rules` — конструктори қоидаи огоҳинома (Phase 10.6, §111).
//
// *** МЕТРИКА ТАНҲО АЗ РӮЙХАТИ САФЕД ***
// `GET /executive/alert-metrics/` реестри КОДи backend-ро медиҳад. Дар ин
// экран `metric` ҲАМЕША `<select>` аст ва ҳеҷ гоҳ майдони матнӣ: вуруди озод
// қоидаи «хомӯшона намекор» месохт (метрикаи ношинос дар вақти иҷро сарфи
// назар мешавад ва роҳбар фикр мекунад, ки шароит ҳеҷ гоҳ рух намедиҳад).
// Валидатсияи сервер ҳамоно ҳаст (`validate_metric`), вале UI набояд
// корбарро ба он бибарад.
//
// *** ЧАРО «ҲОЗИР АРЗЁБӢ КУН» ЛОЗИМ АСТ ***
// Муҳаррик ҳар соат аз Celery меравад. Пас аз сохтани қоида роҳбар натиҷаро
// ФАВРАН мехоҳад, вагарна то соати оянда фикр мекунад, ки қоида кор
// намекунад. `POST alerts/evaluate/` ҳамон функсияи ИДЕМПОТЕНТИРО меронад.

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveAlertEvaluateResult,
  ExecutiveAlertMetric,
  ExecutiveAlertRule,
  ExecutiveAlertRuleWriteBody,
  Paginated,
} from "@buildhub/types";
import {
  ALERT_CATEGORIES,
  ALERT_COOLDOWN_MAX_HOURS,
  ALERT_OPERATORS,
  ALERT_SEVERITIES,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  ALERT_SEVERITY_TONES,
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_PERMISSIONS,
  EMPTY_TEXT,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  controlStyle,
  countText,
  decimalText,
  executiveRoutes,
  panelStyle,
  useExecutiveError,
  useExecutiveMutation,
  useExecutiveQuery,
  withSignal,
  type ExecutiveColumn,
} from "../shared";
import { ExecutiveSubnav } from "../overview";

export function ExecutiveAlertRulesView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.manageAlerts);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [metric, setMetric] = useState("");
  const [operator, setOperator] = useState<string>(ALERT_OPERATORS[0]);
  const [threshold, setThreshold] = useState("");
  const [severity, setSeverity] = useState<string>("warning");
  const [category, setCategory] = useState<string>(ALERT_CATEGORIES[0]);
  const [autoResolve, setAutoResolve] = useState(true);
  const [cooldown, setCooldown] = useState("0");
  const [evaluation, setEvaluation] = useState<ExecutiveAlertEvaluateResult | null>(null);

  const metrics = useExecutiveQuery<ExecutiveAlertMetric[]>(
    (signal) => withSignal(signal, () => client.executive.alertRules.metrics()),
    { deps: [], keepPreviousData: true }
  );

  const rules = useExecutiveQuery<Paginated<ExecutiveAlertRule>>(
    (signal) => withSignal(signal, () => client.executive.alertRules.list()),
    { deps: [], keepPreviousData: true }
  );

  const create = useExecutiveMutation(
    (body: ExecutiveAlertRuleWriteBody) => client.executive.alertRules.create(body),
    {
      onSuccess: () => {
        setCode("");
        setName("");
        setMetric("");
        setThreshold("");
        rules.reload();
      },
    }
  );

  const remove = useExecutiveMutation(
    (row: ExecutiveAlertRule) => client.executive.alertRules.remove(row.id),
    { onSuccess: () => rules.reload() }
  );

  const evaluate = useExecutiveMutation(() => client.executive.alerts.evaluate(), {
    onSuccess: (result: ExecutiveAlertEvaluateResult) => setEvaluation(result),
  });

  /** `код -> метрика` — барои номи метрика дар ҷадвал ва воҳиди остона. */
  const metricByCode = useMemo(() => {
    const map = new Map<string, ExecutiveAlertMetric>();
    for (const row of metrics.data ?? []) map.set(row.code, row);
    return map;
  }, [metrics.data]);

  const selectedMetric = metric === "" ? undefined : metricByCode.get(metric);

  const metricLabel = (row: Pick<ExecutiveAlertRule, "metric">): string => {
    const definition = metricByCode.get(row.metric);
    // Метрикаи аз реестр хориҷшуда: коди хом ба экран намеравад (§127) —
    // корбар «Номаълум»-ро мебинад ва қоидаро ислоҳ мекунад.
    if (definition === undefined) return t("executive.common.unknown");
    return t(definition.name_key);
  };

  const columns: ExecutiveColumn<ExecutiveAlertRule>[] = [
    { key: "name", header: t("executive.alerts.ruleName"), render: (row) => row.name },
    { key: "code", header: t("executive.alerts.ruleCode"), hideOnMobile: true, render: (row) => row.code },
    { key: "metric", header: t("executive.alerts.ruleMetric"), render: metricLabel },
    {
      key: "operator",
      header: t("executive.alerts.ruleOperator"),
      render: (row) => t(`${EXECUTIVE_NAMESPACES.alertOperator}.${row.operator}`),
    },
    {
      key: "threshold",
      header: t("executive.alerts.ruleThreshold"),
      numeric: true,
      render: (row) => decimalText(locale, row.threshold, 2),
    },
    {
      key: "severity",
      header: t("executive.alerts.ruleSeverity"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.severity}
          namespace={EXECUTIVE_NAMESPACES.alertSeverity}
          toneMap={ALERT_SEVERITY_TONES}
        />
      ),
    },
    {
      key: "auto_resolve",
      header: t("executive.alerts.ruleAutoResolve"),
      hideOnMobile: true,
      render: (row) => (row.auto_resolve ? t("common.yes") : t("common.no")),
    },
    {
      key: "cooldown",
      header: t("executive.alerts.ruleCooldown"),
      numeric: true,
      hideOnMobile: true,
      render: (row) => countText(locale, row.cooldown_hours),
    },
    {
      key: "actions",
      header: t("executive.alerts.ruleDelete"),
      render: (row) =>
        canManage ? (
          <button
            type="button"
            className="bhx-focusable"
            disabled={remove.loading}
            onClick={() => void remove.mutate(row)}
          >
            {t("executive.alerts.ruleDelete")}
          </button>
        ) : null,
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.alerts.rulesTitle")}
        subtitle={t("executive.alerts.rulesSubtitle")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.alerts.title"), href: executiveRoutes.alerts },
          { label: t("executive.alerts.rulesTitle") },
        ]}
        actions={
          <>
            <Link href={executiveRoutes.alerts} className="bhx-focusable">
              {t("executive.alerts.title")}
            </Link>
            {canManage ? (
              <button
                type="button"
                className="bhx-focusable"
                disabled={evaluate.loading}
                onClick={() => void evaluate.mutate()}
              >
                {t("executive.alerts.action.evaluate")}
              </button>
            ) : null}
          </>
        }
      />

      <ExecutiveSubnav />

      {evaluation === null ? null : (
        <p role="status" style={{ margin: 0 }}>
          {[
            `${t("executive.alerts.evaluateRules")}: ${countText(locale, evaluation.rules)}`,
            `${t("executive.alerts.evaluateCreated")}: ${countText(locale, evaluation.created)}`,
            `${t("executive.alerts.evaluateResolved")}: ${countText(locale, evaluation.resolved)}`,
            `${t("executive.alerts.evaluateFlagged")}: ${countText(locale, evaluation.flagged)}`,
            `${t("executive.alerts.evaluateSkipped")}: ${countText(locale, evaluation.skipped)}`,
          ].join(" · ")}
        </p>
      )}

      {evaluate.error === null ? null : (
        <p role="alert" style={{ margin: 0 }}>
          {errors.message(evaluate.error)}
        </p>
      )}

      {canManage ? (
        <form
          className="stack"
          style={{ ...panelStyle, gap: 12 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (metric === "") return;
            const body: ExecutiveAlertRuleWriteBody = {
              code,
              name,
              category: category as ExecutiveAlertRuleWriteBody["category"],
              metric,
              operator: operator as ExecutiveAlertRuleWriteBody["operator"],
              threshold,
              severity: severity as ExecutiveAlertRuleWriteBody["severity"],
              auto_resolve: autoResolve,
              cooldown_hours: Number(cooldown) || 0,
            };
            void create.mutate(body);
          }}
        >
          <h2 style={{ margin: 0 }}>{t("executive.alerts.ruleCreate")}</h2>

          <div className="bhx-grid-3">
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleCode")}
              </span>
              <input
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                style={controlStyle(false)}
              />
            </label>

            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleName")}
              </span>
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                style={controlStyle(false)}
              />
            </label>

            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.field.category")}
              </span>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                style={controlStyle(false)}
              >
                {ALERT_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {t(`${EXECUTIVE_NAMESPACES.alertCategory}.${item}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="bhx-grid-3">
            {/* РӮЙХАТИ САФЕД — ҳеҷ гоҳ `<input>` (§111). */}
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleMetric")}
              </span>
              <select
                required
                value={metric}
                onChange={(event) => setMetric(event.target.value)}
                style={controlStyle(false)}
              >
                <option value="">{t("executive.alerts.selectMetric")}</option>
                {(metrics.data ?? []).map((row) => (
                  <option key={row.code} value={row.code}>
                    {t(row.name_key)}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleOperator")}
              </span>
              <select
                value={operator}
                onChange={(event) => setOperator(event.target.value)}
                style={controlStyle(false)}
              >
                {ALERT_OPERATORS.map((item) => (
                  <option key={item} value={item}>
                    {t(`${EXECUTIVE_NAMESPACES.alertOperator}.${item}`)}
                  </option>
                ))}
              </select>
            </label>

            {/* `inputMode="decimal"` — қимат САТР мемонад: `parseFloat`
                дақиқии `Decimal`-ро мешиканад. */}
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleThreshold")}
              </span>
              <input
                required
                inputMode="decimal"
                value={threshold}
                onChange={(event) => setThreshold(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
          </div>

          <div className="bhx-grid-3">
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleSeverity")}
              </span>
              <select
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
                style={controlStyle(false)}
              >
                {ALERT_SEVERITIES.map((item) => (
                  <option key={item} value={item}>
                    {t(`${EXECUTIVE_NAMESPACES.alertSeverity}.${item}`)}
                  </option>
                ))}
              </select>
            </label>

            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleCooldown")}
              </span>
              <input
                type="number"
                min={0}
                max={ALERT_COOLDOWN_MAX_HOURS}
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value)}
                style={controlStyle(false)}
              />
            </label>

            <label className="row" style={{ gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={autoResolve}
                onChange={(event) => setAutoResolve(event.target.checked)}
              />
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.alerts.ruleAutoResolve")}
              </span>
            </label>
          </div>

          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {selectedMetric === undefined
              ? t("executive.alerts.ruleMetricHint")
              : `${t("executive.alerts.ruleUnit")}: ${selectedMetric.unit} · ${t(
                  "executive.alerts.rulePermission"
                )}: ${selectedMetric.permission ?? EMPTY_TEXT}`}
          </p>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.alerts.ruleAutoResolveHint")}
          </p>

          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <button type="submit" className="bh-btn" data-variant="primary" disabled={create.loading}>
              {t("executive.common.action.save")}
            </button>
            {create.error === null ? null : (
              <span role="alert" style={{ fontSize: 13 }}>
                {errors.message(create.error)}
              </span>
            )}
          </div>
        </form>
      ) : null}

      <div className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ExecutiveSectionState
          loading={rules.loading}
          error={rules.error}
          errorMessage={errors.message(rules.error)}
          requestId={errors.requestId(rules.error)}
          requiredPermission={errors.requiredPermission(rules.error)}
          forbidden={errors.isForbidden(rules.error)}
          onRetry={rules.reload}
          empty={(rules.data?.results ?? []).length === 0}
          emptyTitle={t("executive.alerts.rulesEmpty")}
        >
          <ExecutiveTable
            caption={t("executive.alerts.rulesTitle")}
            columns={columns}
            rows={rules.data?.results ?? []}
            rowKey={(row) => row.id}
            loading={rules.loading}
          />
        </ExecutiveSectionState>
      </div>
    </div>
  );
}
