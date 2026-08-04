// Barrel-и компонентҳои бахши «пешрафт, санҷиш ва нуқс».
//
// Танҳо экспорти НОМДОР: бо `export * from "./X"` экспорти пешфарзи ҳар файл
// гум мешуд ва ду ном (`default`) бархӯрд мекарданд.

export { QualityGuard, type QualityGuardProps } from "./QualityGuard";

export {
  QualityPagination,
  QualityTable,
  type QualityColumn,
  type QualityPaginationProps,
  type QualityTableProps,
} from "./QualityTable";

export {
  EMPTY_ANSWER,
  InspectionChecklist,
  hasCriticalFailure,
  uncheckedItems,
  type ChecklistAnswer,
  type InspectionChecklistProps,
} from "./InspectionChecklist";

export { DefectBoard, groupByStatus, type DefectBoardProps } from "./DefectBoard";
