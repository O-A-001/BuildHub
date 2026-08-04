// ҲАМАИ калидҳои i18n, ки саҳифаҳои бахши кор истифода мебаранд — мавҷуданд?
//
// *** ЧАРО ИН ТЕСТ ЛОЗИМ АСТ ***
// `translate()` барои калиди НОМАВҶУД худи КАЛИДРО бармегардонад — бе хато, бе
// огоҳӣ. Дар браузер ин ба сатрҳои `construction.tasks.view.board` дар тугмаҳо
// табдил меёбад, ва ҳеҷ гейт онро намебинад: TypeScript сатрро месанҷад, на
// мазмунро. Маҳз ҳамин навъи камбудӣ дар Phase 4.5 то браузер расид.
//
// *** ЧАРО ЛУҒАТ АЗ САРЧАШМА ГИРИФТА МЕШАВАД, НА АЗ `translate()` ***
// Реестри `DOMAIN_DICTIONARIES` дар `packages/i18n/src/index.ts` аст ва он ба
// orchestrator тааллуқ дорад (ниг. `needs_from_orchestrator`). То сабти
// `construction` дар он ҷо `translate()` барои ҲАР калид худи калидро
// бармегардонад ва тест чизе исбот карда наметавонист. Бинобар ин ин ҷо худи
// namespace-ҳо хонда мешаванд: тест мавҷудияти калид ва пуррагии СЕ забонро
// месанҷад — маҳз он чизе, ки ба ман тааллуқ дорад.

import { describe, expect, it } from "vitest";
import { constructionMessages } from "../../../../../../../packages/i18n/src/construction";

/**
 * Ҳамаи калидҳое, ки компонентҳои бахши кор ба `t()` медиҳанд.
 *
 * Рӯйхат ДАСТӢ нигоҳ дошта мешавад — ҳамон принсипи `contracts.test.ts`:
 * агар он аз худи код ҳисоб мешуд, тест худашро бо худаш муқоиса мекард.
 */
const KEYS_USED: readonly string[] = [
  // --- умумӣ ---
  "construction.common.actions",
  "construction.common.all",
  "construction.common.apply",
  "construction.common.archive",
  "construction.common.archived",
  "construction.common.assign",
  "construction.common.back",
  "construction.common.cancel",
  "construction.common.clear",
  "construction.common.confirmArchive",
  "construction.common.confirmRestore",
  "construction.common.createdAt",
  "construction.common.delete",
  "construction.common.edit",
  "construction.common.errorHint",
  "construction.common.includeArchived",
  "construction.common.never",
  "construction.common.next",
  "construction.common.noDate",
  "construction.common.none",
  "construction.common.notFoundTitle",
  "construction.common.page",
  "construction.common.previous",
  "construction.common.restore",
  "construction.common.save",
  "construction.common.saving",
  "construction.common.search",
  "construction.common.searchPlaceholder",
  "construction.common.select",
  "construction.common.selectAll",
  "construction.common.selectProject",
  "construction.common.selected",
  "construction.common.showing",
  "construction.common.sort",
  "construction.common.sortOrder",
  "construction.common.status",
  "construction.common.submitInProgress",
  "construction.common.today",
  "construction.common.total",
  "construction.common.unknown",
  "construction.common.unsavedChanges",

  // --- хатоҳо ва валидатсия ---
  "construction.errors.unknown",
  "construction.errors.requiredPermission",
  "construction.validation.required",
  "construction.validation.invalidDate",
  "construction.validation.reasonRequired",
  "construction.validation.tooLarge",

  // --- намуди рӯйхат (аз namespace-и `timeline`) ---
  "construction.timeline.viewSwitch",
  "construction.timeline.view.table",
  "construction.tasks.view.board",
  "construction.tasks.view.calendar",

  // --- вазифа ---
  "construction.tasks.title",
  "construction.tasks.subtitle",
  "construction.tasks.createTitle",
  "construction.tasks.editTitle",
  "construction.tasks.detailTitle",
  "construction.tasks.transitionTitle",
  "construction.tasks.assignTitle",
  "construction.tasks.archiveTitle",
  "construction.tasks.emptyTitle",
  "construction.tasks.emptyHint",
  "construction.tasks.overdueBadge",
  "construction.tasks.field.title",
  "construction.tasks.field.description",
  "construction.tasks.field.status",
  "construction.tasks.field.priority",
  "construction.tasks.field.wbsNode",
  "construction.tasks.field.location",
  "construction.tasks.field.plannedStartDate",
  "construction.tasks.field.plannedEndDate",
  "construction.tasks.field.progressPercent",
  "construction.tasks.field.responsibleUser",
  "construction.tasks.field.estimatedHours",
  "construction.tasks.field.blockedReason",
  "construction.tasks.field.cancelReason",
  "construction.tasks.field.predecessors",
  "construction.tasks.filter.status",
  "construction.tasks.filter.priority",
  "construction.tasks.filter.responsible",
  "construction.tasks.checklist.title",
  "construction.tasks.checklist.addTitle",
  "construction.tasks.checklist.field.text",
  "construction.tasks.checklist.field.isRequired",
  "construction.tasks.checklist.completeAction",
  "construction.tasks.checklist.emptyTitle",
  "construction.tasks.checklist.emptyHint",
  "construction.tasks.assignee.title",
  "construction.tasks.assignee.emptyTitle",
  "construction.tasks.comment.title",
  "construction.tasks.comment.field.body",
  "construction.tasks.comment.placeholder",
  "construction.tasks.comment.addAction",
  "construction.tasks.comment.emptyTitle",
  "construction.tasks.attachment.title",
  "construction.tasks.attachment.uploadAction",
  "construction.tasks.attachment.emptyTitle",
  "construction.tasks.history.title",
  "construction.tasks.history.field.reason",
  "construction.tasks.history.emptyTitle",
  "construction.tasks.transition.field.toStatus",
  "construction.tasks.transition.noneAvailable",

  // --- ҳисоботи рӯзона ---
  "construction.dailyReports.title",
  "construction.dailyReports.subtitle",
  "construction.dailyReports.createTitle",
  "construction.dailyReports.editTitle",
  "construction.dailyReports.detailTitle",
  "construction.dailyReports.duplicateTitle",
  "construction.dailyReports.transitionTitle",
  "construction.dailyReports.emptyTitle",
  "construction.dailyReports.emptyHint",
  "construction.dailyReports.readOnlyNotice",
  "construction.dailyReports.field.reportDate",
  "construction.dailyReports.field.shift",
  "construction.dailyReports.field.weather",
  "construction.dailyReports.field.temperature",
  "construction.dailyReports.field.siteConditions",
  "construction.dailyReports.field.workerCount",
  "construction.dailyReports.field.submittedAt",
  "construction.dailyReports.field.approvedAt",
  "construction.dailyReports.field.rejectReason",
  "construction.dailyReports.filter.status",
  "construction.dailyReports.filter.shift",
  "construction.dailyReports.work.title",
  "construction.dailyReports.work.addAction",
  "construction.dailyReports.work.emptyTitle",
  "construction.dailyReports.work.field.wbsNode",
  "construction.dailyReports.work.field.location",
  "construction.dailyReports.work.field.description",
  "construction.dailyReports.work.field.quantity",
  "construction.dailyReports.work.field.unitOfMeasure",
  "construction.dailyReports.workers.title",
  "construction.dailyReports.workers.addAction",
  "construction.dailyReports.workers.emptyTitle",
  "construction.dailyReports.workers.field.trade",
  "construction.dailyReports.workers.field.contractorLabel",
  "construction.dailyReports.workers.field.count",
  "construction.dailyReports.workers.field.hours",
  "construction.dailyReports.equipment.title",
  "construction.dailyReports.equipment.addAction",
  "construction.dailyReports.equipment.emptyTitle",
  "construction.dailyReports.equipment.field.label",
  "construction.dailyReports.equipment.field.hoursUsed",
  "construction.dailyReports.equipment.field.downtimeHours",
  "construction.dailyReports.materials.title",
  "construction.dailyReports.materials.addAction",
  "construction.dailyReports.materials.emptyTitle",
  "construction.dailyReports.materials.field.kind",
  "construction.dailyReports.materials.field.materialLabel",
  "construction.dailyReports.materials.field.quantity",
  "construction.dailyReports.materials.field.unitOfMeasure",
  "construction.dailyReports.issues.title",
  "construction.dailyReports.issues.addAction",
  "construction.dailyReports.issues.emptyTitle",
  "construction.dailyReports.issues.criticalNotice",
  "construction.dailyReports.issues.field.severity",
  "construction.dailyReports.issues.field.description",
  "construction.dailyReports.issues.field.resolved",
  "construction.dailyReports.attachment.title",
  "construction.dailyReports.attachment.uploadAction",
  "construction.dailyReports.attachment.emptyTitle",
  "construction.dailyReports.action.submit",
  "construction.dailyReports.action.approve",
  "construction.dailyReports.action.reject",
  "construction.dailyReports.action.reopen",
  "construction.dailyReports.action.duplicate",
  "construction.dailyReports.duplicate.field.reportDate",
  "construction.dailyReports.duplicate.field.shift",
  "construction.dailyReports.duplicate.hint",
  "construction.dailyReports.history.emptyTitle",
];

/** Рамзҳои enum, ки ҳамчун `construction.<group>.<code>` сохта мешаванд. */
const ENUM_GROUPS: Readonly<Record<string, readonly string[]>> = {
  taskStatus: [
    "draft",
    "planned",
    "ready",
    "in_progress",
    "blocked",
    "on_hold",
    "completed",
    "verified",
    "cancelled",
  ],
  taskPriority: ["low", "normal", "high", "urgent"],
  dailyReportStatus: ["draft", "submitted", "approved", "rejected", "reopened"],
  shift: ["day", "night", "full"],
  weather: [
    "clear",
    "cloudy",
    "overcast",
    "rain",
    "heavy_rain",
    "snow",
    "wind",
    "fog",
    "storm",
    "unknown",
  ],
  materialNoteKind: ["delivered", "consumed", "shortage", "remark"],
  issueSeverity: ["low", "medium", "high", "critical"],
};

const LOCALES = ["tg", "ru", "en"] as const;

describe("калидҳои i18n-и бахши кор", () => {
  it.each(LOCALES)("ҳамаи калидҳои истифодашуда дар забони %s ҳастанд", (locale) => {
    const dictionary = constructionMessages[locale];
    const missing = KEYS_USED.filter((key) => dictionary[key] === undefined);
    expect(missing).toEqual([]);
  });

  it.each(LOCALES)("ҳамаи рамзҳои enum дар забони %s тарҷума доранд", (locale) => {
    const dictionary = constructionMessages[locale];
    const missing: string[] = [];
    for (const [group, codes] of Object.entries(ENUM_GROUPS)) {
      for (const code of codes) {
        const key = `construction.${group}.${code}`;
        if (dictionary[key] === undefined) missing.push(key);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳеҷ тарҷума холӣ нест", () => {
    // Матни холӣ ҳамон қадар бад аст, ки калиди набуда: тугма бе ном мемонад.
    for (const locale of LOCALES) {
      const dictionary = constructionMessages[locale];
      const blank = KEYS_USED.filter((key) => (dictionary[key] ?? "").trim() === "");
      expect(blank).toEqual([]);
    }
  });
});
