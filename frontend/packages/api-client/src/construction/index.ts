// Композитсияи API-и модули сохтмон (Phase 5).
//
// Ин ягона ҷоест, ки ҳамаи домен-ҳо ба ҳам меоянд. `ApiClient` танҳо як
// adapter-и `ConstructionHttp` месозад ва ҳамин функсияро даъват мекунад —
// бинобар ин ҳеҷ домен ба класси калон даст намерасонад.
//
// *** НОМИ КАЛИДҲО ***
// Калидҳо ба сохтори МЕНЮ мувофиқанд, на ба номи файли backend:
// `api.construction.tasks.list(...)`, `api.construction.wbs.move(...)`.
// Домен-ҳое, ки як роҳи ҷудогона доранд (locations, templates, calendars,
// measurements, …) калиди худро мегиранд — ҷамъ кардани онҳо дар як объекти
// «schedule» боиси он мешуд, ки хонанда роҳро аз ном тахмин карда натавонад.

import { createConstructionAnalyticsApi } from "./analytics";
import { createConstructionDailyReportsApi } from "./daily-reports";
import { createConstructionDefectsApi } from "./defects";
import {
  createConstructionDocumentsApi,
  createConstructionTransmittalsApi,
} from "./documents";
import {
  createConstructionCertificatesApi,
  createConstructionInspectionTemplatesApi,
  createConstructionInspectionsApi,
} from "./inspections";
import {
  createConstructionMeasurementsApi,
  createConstructionProgressApi,
  createConstructionProgressEvidenceApi,
} from "./progress";
import {
  createConstructionBaselinesApi,
  createConstructionCalendarsApi,
  createConstructionDependenciesApi,
  createConstructionMilestonesApi,
  createConstructionScheduleApi,
} from "./schedule";
import { createConstructionTasksApi } from "./tasks";
import {
  createConstructionLocationsApi,
  createConstructionTemplatesApi,
  createConstructionWbsApi,
} from "./wbs";
import type { ConstructionHttp } from "./http";

export function createConstructionApi(http: ConstructionHttp) {
  return {
    // 5.1 — WBS, ҷойгиршавӣ, шаблон
    wbs: createConstructionWbsApi(http),
    locations: createConstructionLocationsApi(http),
    templates: createConstructionTemplatesApi(http),

    // 5.2 — ҷадвал, marra, вобастагӣ, baseline, тақвим
    schedule: createConstructionScheduleApi(http),
    milestones: createConstructionMilestonesApi(http),
    dependencies: createConstructionDependenciesApi(http),
    baselines: createConstructionBaselinesApi(http),
    calendars: createConstructionCalendarsApi(http),

    // 5.3 — вазифаҳо
    tasks: createConstructionTasksApi(http),

    // 5.4 — ҳисоботи рӯзона
    dailyReports: createConstructionDailyReportsApi(http),

    // 5.5 — пешрафт
    progress: createConstructionProgressApi(http),
    measurements: createConstructionMeasurementsApi(http),
    progressEvidence: createConstructionProgressEvidenceApi(http),

    // 5.6 — санҷиш ва сифат
    inspectionTemplates: createConstructionInspectionTemplatesApi(http),
    inspections: createConstructionInspectionsApi(http),
    certificates: createConstructionCertificatesApi(http),

    // 5.7 — нуқсҳо
    defects: createConstructionDefectsApi(http),

    // 5.8 — ҳуҷҷатҳо
    documents: createConstructionDocumentsApi(http),
    transmittals: createConstructionTransmittalsApi(http),

    // кросс-доменӣ — таҳлил ва лентаи рӯйдодҳо
    analytics: createConstructionAnalyticsApi(http),
  };
}

export type ConstructionApi = ReturnType<typeof createConstructionApi>;

export type { ConstructionHttp } from "./http";
// `versioned` ҚАСДАН содир намешавад: `./crm` аллакай функсияи бо ҳамон
// ном дорад ва barrel-и решагӣ бо `TS2308` меафтод. Дар дохили домен
// он аз `./http` мустақим меояд.
export { CONSTRUCTION_ROOT, projectPath } from "./http";

export * from "./analytics";
export * from "./daily-reports";
export * from "./defects";
export * from "./documents";
export * from "./inspections";
export * from "./progress";
export * from "./schedule";
export * from "./tasks";
export * from "./wbs";
