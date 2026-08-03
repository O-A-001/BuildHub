// Barrel-и бахши «кор» — вазифаҳо ва ҳисоботи рӯзона (Phase 5.3 ва 5.4).
//
// Route-ҳои `app/(protected)/construction/**` ТАНҲО аз ин ҷо мегиранд: файли
// саҳифа дар Next кӯтоҳ мемонад (гирифтани параметр + як компонент) ва тамоми
// мантиқ дар қабати `features` месанҷад, ки бо `vitest` бе router санҷида
// мешавад.
//
// Экспорти НОМДОР — `export *` экспорти пешфарзро гум мекунад ва ду ном
// (`default`) бархӯрд мекунанд.

export { TaskListView, monthDays, shiftMonth, type TaskListViewProps } from "./TaskListView";
export { TaskDetailView, type TaskDetailViewProps } from "./TaskDetailView";
export {
  TaskFormView,
  EMPTY_TASK_FORM,
  parseIdList,
  taskToForm,
  validateTaskForm,
  type TaskFormValues,
  type TaskFormViewProps,
} from "./TaskFormView";

export { DailyReportListView, type DailyReportListViewProps } from "./DailyReportListView";
export { DailyReportDetailView, type DailyReportDetailViewProps } from "./DailyReportDetailView";
export {
  DailyReportFormView,
  MAX_COLLECTION_ROWS,
  type DailyReportFormViewProps,
} from "./DailyReportFormView";

export {
  resolveConstructionWorkApi,
  type ConstructionWorkApi,
  type DailyReportsApiShape,
  type TasksApiShape,
} from "./api";

export {
  DAILY_REPORT_FILTER_DEFAULTS,
  DAILY_REPORT_ORDERING_FIELDS,
  DAILY_REPORT_SHIFT_OPTIONS,
  DAILY_REPORT_STATUS_OPTIONS,
  TASK_BOARD_COLUMNS,
  TASK_FILTER_DEFAULTS,
  TASK_ORDERING_FIELDS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  TASK_VIEW_MODES,
  WORK_PERMISSIONS,
  cleanParams,
  dailyReportRoutes,
  isReportEditable,
  isTaskOverdue,
  isTaskViewMode,
  taskRoutes,
  todayIso,
  type DailyReportFilterValues,
  type TaskFilterValues,
  type TaskViewMode,
} from "./constants";

export {
  DAILY_COLLECTIONS,
  collectionsFrom,
  collectionsPatch,
  createBodyFrom,
  emptyDailyForm,
  emptyEquipmentRow,
  emptyIssueRow,
  emptyMaterialRow,
  emptyWorkRow,
  emptyWorkerRow,
  reportToForm,
  updateBodyFrom,
  validateDailyForm,
  type DailyCollectionKey,
  type DailyFormValues,
} from "./dailyForm";

export {
  DRAFT_AUTOSAVE_DELAY_MS,
  DRAFT_KEY_PREFIX,
  DRAFT_SCHEMA_VERSION,
  DRAFT_TTL_MS,
  draftKey,
  dropDraft,
  loadDraft,
  saveDraft,
  useDailyReportDraft,
  type DraftState,
  type StoredDraft,
} from "./draft";

export {
  useDailyReport,
  useDailyReportHistory,
  useDailyReportList,
  useTask,
  useTaskAssignees,
  useTaskAttachments,
  useTaskChecklist,
  useTaskComments,
  useTaskHistory,
  useTaskList,
} from "./hooks";

export {
  useProjectOptions,
  useUserOptions,
  userName,
  type LookupState,
  type ProjectOption,
} from "./lookups";

export {
  PresignedUploadError,
  attachmentKindFor,
  openDownload,
  putPresigned,
} from "./upload";
