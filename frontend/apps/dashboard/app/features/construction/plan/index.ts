// Barrel-и бахши «нақша» (WBS, ҷадвал, marra, шаблон) — Phase 5.1/5.2.
//
// Саҳифаҳо ЯК роҳи ворид доранд:
//
//   import { useWbsTree, wbsRows, constructionRoutes } from "@/app/features/construction/plan";
//
// Компонентҳои МУШТАРАК (сарлавҳа, диалог, нишона, ҳолати хато) ин ҷо НЕСТанд —
// онҳо аз `features/construction/shared` меоянд ва ба ҳамаи ҳашт домени
// сохтмон тааллуқ доранд. Ин ҷо танҳо он чизест, ки МАҲЗ ба нақша тааллуқ
// дорад.

export * from "./constants";
export * from "./api";
export * from "./hooks";
export * from "./tree";
export * from "./timeline";

export { WbsTreeTable, type WbsTreeTableProps, type WbsViewMode } from "./components/WbsTreeTable";
export {
  WbsNodeDialog,
  type WbsDialogMode,
  type WbsDialogSubmit,
  type WbsNodeDialogProps,
} from "./components/WbsNodeDialog";
export {
  ScheduleTimeline,
  type ScheduleTimelineProps,
  type ScheduleViewMode,
} from "./components/ScheduleTimeline";
export {
  ScheduleEntryDialog,
  type ScheduleEntryDialogMode,
  type ScheduleEntryDialogProps,
  type ScheduleEntryValues,
} from "./components/ScheduleEntryDialog";
export {
  DependencyPanel,
  type DependencyDraft,
  type DependencyPanelProps,
} from "./components/DependencyPanel";
export {
  MilestoneDialog,
  type MilestoneDialogMode,
  type MilestoneDialogProps,
  type MilestoneValues,
} from "./components/MilestoneDialog";
export {
  BaselinePanel,
  type BaselineCaptureDraft,
  type BaselinePanelProps,
} from "./components/BaselinePanel";
