"use client";

// Саҳифаи асосӣ — маркази фармондеҳии ширкат.
//
// *** ЧӢ ИН ҶО ҲАСТ ВА ЧӢ НЕСТ ***
// Ин саҳифа ҳеҷ маълумоти нав намесозад ва ҳеҷ endpoint-и нав намехонад: ҳар
// рақам аз ҳамон рӯйхатҳое меояд, ки модулҳои худ аллакай нишон медиҳанд
// (`projects`, `units`, `construction.tasks`, `construction.defects`,
// `procurement.purchaseRequests`, `notifications.unreadCount`,
// `executive.dashboard.summary`). Ин ҷо танҳо ҷамъбасти намоишӣ аст.
//
// *** ДАРВОЗАҲО ҲАМОН ДАРВОЗАҲОИ МЕНЮ ***
// Ҳар бахш бо ҲАМОН ҷуфти иҷозат + план мебарояд, ки банди меню дорад
// (`(protected)/layout.tsx`). Агар корбар модулро дар меню намебинад, ин ҷо
// ҳам намебинад. Сервер ҳамеша ҳокими ниҳоӣ аст: 403-и ногаҳонӣ бахшро
// хомӯшона пинҳон мекунад, на саҳифаро мекушад.
//
// *** ҲАР БАХШ МУСТАҚИЛ ***
// Дархостҳо параллел мераванд ва ҳар яке нокомии худро дорад: як модули
// суст ё хато боқимондаро интизор намекунад ва намешиканад.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { formatDate } from "@buildhub/i18n";
import type { HealthStatus } from "@buildhub/types";
import {
  BH_TONES,
  bhColors,
  IconChecklist,
  IconConstruction,
  IconCrm,
  IconCustomers,
  IconDefect,
  IconDocuments,
  IconExecutive,
  IconFinance,
  IconForward,
  IconInventory,
  IconNotifications,
  IconProcurement,
  IconProjects,
  IconWarehouse,
  IconWorkforce,
  KpiCard,
  PageHeader,
  Panel,
  numericStyle,
  useBhUiStyles,
} from "@buildhub/ui";
import type { BhTone } from "@buildhub/ui";
import { useLocale } from "../../locale";
import { useEntitlements } from "../../features/saas/shared/entitlements";
import { CRM_HOME_HREF, hasAnyCrmPermission } from "../../features/crm/navigation";
import { DOCUMENTS_HOME, showDocumentsNav } from "../../features/documents/navigation";

type MetricState = { status: "loading" } | { status: "ready"; value: number } | { status: "failed" };

interface MetricDef {
  code: string;
  label: string;
  href: string;
  icon: React.ReactNode;
  /** Оҳанги тасма: рақами «бад» (мӯҳлатгузашта, нуқс) огоҳӣ мегирад, вақте ки > 0. */
  alertWhenPositive?: boolean;
  load: () => Promise<number>;
}

const HEALTH_ORDER: readonly HealthStatus[] = ["healthy", "watch", "at_risk", "critical"];
const HEALTH_TONE: Readonly<Record<HealthStatus, BhTone>> = {
  healthy: "success",
  watch: "info",
  at_risk: "warning",
  critical: "danger",
};

function MetricValue({ state }: { state: MetricState }) {
  if (state.status === "loading") {
    return (
      <span
        aria-hidden="true"
        style={{
          display: "inline-block",
          width: 56,
          height: 24,
          borderRadius: 6,
          background: bhColors.surfaceSunken,
        }}
      />
    );
  }
  if (state.status === "failed") return <span style={{ color: bhColors.textSubtle }}>—</span>;
  return <span>{state.value}</span>;
}

export default function DashboardPage() {
  useBhUiStyles();
  const { me, client, hasPermission, companyId } = useAuth();
  const { hasFeature } = useEntitlements();
  const { t, locale } = useLocale();

  const company = me?.companies.find((item) => item.id === companyId) ?? null;
  const today = useMemo(() => formatDate(locale, new Date().toISOString()), [locale]);

  // --- Нишондиҳандаҳо — ҳамон гейтҳои меню ---------------------------------
  const metrics = useMemo<MetricDef[]>(() => {
    const list: MetricDef[] = [];
    if (hasPermission("project.view")) {
      list.push({
        code: "projects",
        label: t("nav.projects"),
        href: "/projects",
        icon: <IconProjects size={18} />,
        load: async () => (await client.projects({ page_size: 1 })).count,
      });
    }
    if (hasPermission("unit.view")) {
      list.push({
        code: "units",
        label: t("nav.inventory"),
        href: "/inventory",
        icon: <IconInventory size={18} />,
        load: async () => (await client.units({ page_size: 1 })).count,
      });
    }
    if (hasPermission("construction.view") && hasFeature("construction")) {
      list.push({
        code: "tasks_overdue",
        label: t("home.kpi.tasksOverdue"),
        href: "/construction/tasks",
        icon: <IconChecklist size={18} />,
        alertWhenPositive: true,
        load: async () => (await client.construction.tasks.list({ page_size: 1, overdue: true })).count,
      });
      list.push({
        code: "defects_open",
        label: t("home.kpi.defectsOpen"),
        href: "/construction/defects",
        icon: <IconDefect size={18} />,
        alertWhenPositive: true,
        load: async () => (await client.construction.defects.list({ page_size: 1, is_open: true })).count,
      });
    }
    if (hasPermission("procurement.view") && hasFeature("procurement")) {
      list.push({
        code: "purchase_requests",
        label: t("procurement.requests.title"),
        href: "/procurement/requests",
        icon: <IconProcurement size={18} />,
        load: async () => (await client.procurement.purchaseRequests.list({ page_size: 1 })).count,
      });
    }
    if (hasPermission("notification.view")) {
      list.push({
        code: "unread",
        label: t("home.kpi.unread"),
        href: "/notifications",
        icon: <IconNotifications size={18} />,
        alertWhenPositive: true,
        load: async () => {
          const count = await client.notifications.unreadCount();
          if (count === null) throw new Error("unread_unavailable");
          return count;
        },
      });
    }
    if (hasPermission("membership.view")) {
      list.push({
        code: "members",
        label: t("nav.members"),
        href: "/members",
        icon: <IconCustomers size={18} />,
        load: async () => (await client.memberships({ page_size: 1 })).count,
      });
    }
    if (hasPermission("branch.view")) {
      list.push({
        code: "branches",
        label: t("nav.branches"),
        href: "/branches",
        icon: <IconWarehouse size={18} />,
        load: async () => (await client.branches({ page_size: 1 })).count,
      });
    }
    return list;
  }, [client, hasFeature, hasPermission, t]);

  const [states, setStates] = useState<Record<string, MetricState>>({});
  useEffect(() => {
    let active = true;
    setStates(Object.fromEntries(metrics.map((m) => [m.code, { status: "loading" } as MetricState])));
    for (const metric of metrics) {
      metric
        .load()
        .then((value) => {
          if (active) setStates((prev) => ({ ...prev, [metric.code]: { status: "ready", value } }));
        })
        .catch(() => {
          if (active) setStates((prev) => ({ ...prev, [metric.code]: { status: "failed" } }));
        });
    }
    return () => {
      active = false;
    };
  }, [metrics]);

  // --- Саломатии портфел (танҳо бо иҷозату плани executive) -----------------
  const showHealth = hasPermission("executive.view") && hasFeature("executive");
  const [health, setHealth] = useState<
    { status: "loading" } | { status: "ready"; counts: Record<HealthStatus, number>; projects: number } | { status: "failed" }
  >({ status: "loading" });
  useEffect(() => {
    if (!showHealth) return;
    let active = true;
    client.executive.dashboard
      .summary()
      .then((data) => {
        if (active) setHealth({ status: "ready", counts: data.health, projects: data.projects });
      })
      .catch(() => {
        if (active) setHealth({ status: "failed" });
      });
    return () => {
      active = false;
    };
  }, [client, showHealth]);

  // --- Гузариши зуд — ҳамон бандҳои меню, ҳамчун плиткаҳо -----------------
  const quickLinks = [
    { href: "/executive", label: t("executive.common.moduleName"), icon: <IconExecutive />, visible: showHealth },
    { href: CRM_HOME_HREF, label: t("crm.navigation.crm"), icon: <IconCrm />, visible: hasAnyCrmPermission(hasPermission) && hasFeature("crm") },
    { href: "/construction", label: t("construction.common.moduleTitle"), icon: <IconConstruction />, visible: hasPermission("construction.view") && hasFeature("construction") },
    { href: "/finance", label: t("finance.common.moduleName"), icon: <IconFinance />, visible: hasPermission("finance.view") && hasFeature("finance") },
    { href: "/workforce", label: t("workforce.common.moduleName"), icon: <IconWorkforce />, visible: hasPermission("workforce.view") && hasFeature("workforce") },
    { href: DOCUMENTS_HOME, label: t("documents.common.moduleName"), icon: <IconDocuments />, visible: showDocumentsNav(hasPermission, hasFeature) },
  ].filter((item) => item.visible);

  const healthTotal =
    health.status === "ready" ? HEALTH_ORDER.reduce((sum, key) => sum + (health.counts[key] ?? 0), 0) : 0;

  return (
    <div className="stack" style={{ gap: 20 }}>
      <PageHeader
        title={t("nav.dashboard")}
        subtitle={t("home.subtitle")}
        meta={
          <>
            {company ? <span>{company.name}</span> : null}
            <span>{today}</span>
          </>
        }
      />

      {metrics.length > 0 ? (
        <section
          aria-label={t("nav.dashboard")}
          style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}
        >
          {metrics.map((metric) => {
            const state = states[metric.code] ?? { status: "loading" };
            const alert = metric.alertWhenPositive && state.status === "ready" && state.value > 0;
            return (
              <Link
                key={metric.code}
                href={metric.href}
                style={{ color: "inherit", textDecoration: "none", display: "block", minWidth: 0 }}
              >
                <KpiCard
                  label={metric.label}
                  value={<MetricValue state={state} />}
                  icon={metric.icon}
                  tone={alert ? "warning" : metric.alertWhenPositive ? "success" : undefined}
                  hint={state.status === "failed" ? t("home.unavailable") : undefined}
                  data-testid={`home-kpi-${metric.code}`}
                  style={{ height: "100%" }}
                />
              </Link>
            );
          })}
        </section>
      ) : null}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: 16,
          alignItems: "start",
        }}
      >
        {showHealth ? (
          <Panel as="section" aria-labelledby="home-health-title" data-testid="home-health">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 14 }}>
              <h2 id="home-health-title" style={{ fontSize: 15 }}>
                {t("executive.health.title")}
              </h2>
              <Link href="/executive" style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 4 }}>
                {t("common.view")}
                <IconForward size={14} />
              </Link>
            </div>
            {health.status === "loading" ? (
              <div role="status" aria-live="polite" aria-busy="true" style={{ display: "grid", gap: 8 }}>
                <span aria-hidden="true" style={{ display: "block", height: 10, borderRadius: 5, background: bhColors.surfaceSunken }} />
                <span aria-hidden="true" style={{ display: "block", height: 10, width: "60%", borderRadius: 5, background: bhColors.surfaceSunken }} />
                <span style={{ fontSize: 12, color: bhColors.textMuted }}>{t("common.loading")}</span>
              </div>
            ) : health.status === "failed" ? (
              <p style={{ margin: 0, fontSize: 13, color: bhColors.textMuted }}>{t("home.unavailable")}</p>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span style={{ ...numericStyle, fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" }}>
                    {health.projects}
                  </span>
                  <span style={{ fontSize: 13, color: bhColors.textMuted }}>{t("nav.projects")}</span>
                </div>
                {/* Тасмаи муттаҳид: ҳар ҳолат бо ранг ВА бо рақаму матн дар легенда. */}
                <div
                  aria-hidden="true"
                  style={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden", background: bhColors.surfaceSunken }}
                >
                  {HEALTH_ORDER.map((key) => {
                    const count = health.counts[key] ?? 0;
                    if (count === 0 || healthTotal === 0) return null;
                    return (
                      <span
                        key={key}
                        style={{ width: `${(count / healthTotal) * 100}%`, background: BH_TONES[HEALTH_TONE[key]].dot }}
                      />
                    );
                  })}
                </div>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
                  {HEALTH_ORDER.map((key) => (
                    <li key={key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: BH_TONES[HEALTH_TONE[key]].dot, flex: "0 0 auto" }} />
                      <span style={{ color: bhColors.textMuted, flex: "1 1 auto", minWidth: 0 }}>{t(`executive.healthStatus.${key}`)}</span>
                      <span style={{ ...numericStyle, fontWeight: 600 }} data-testid={`home-health-${key}`}>
                        {health.counts[key] ?? 0}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        ) : null}

        {quickLinks.length > 0 ? (
          <Panel as="section" aria-labelledby="home-quick-title">
            <h2 id="home-quick-title" style={{ fontSize: 15, marginBottom: 12 }}>
              {t("home.quickLinks")}
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8 }}>
              {quickLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="bh-btn"
                  data-variant="secondary"
                  style={{ justifyContent: "flex-start", minHeight: 44, gap: 10, color: bhColors.textStrong, fontWeight: 500 }}
                >
                  <span style={{ color: bhColors.textMuted, display: "inline-flex" }}>{item.icon}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.label}</span>
                </Link>
              ))}
            </div>
          </Panel>
        ) : null}

        <Panel as="section" aria-labelledby="home-profile-title">
          <h2 id="home-profile-title" style={{ fontSize: 15, marginBottom: 12 }}>
            {t("auth.profile")}
          </h2>
          <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
            <strong style={{ fontSize: 15 }}>{me?.user.full_name || me?.user.email}</strong>
            {me?.user.full_name ? (
              <span style={{ color: bhColors.textMuted, overflowWrap: "anywhere" }}>{me.user.email}</span>
            ) : null}
            <span style={{ color: bhColors.textMuted, marginTop: 6 }}>
              {t("auth.permissionsCount")}: <span style={numericStyle}>{me?.permissions.length}</span>
            </span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
