// Barrel-и домени «таваҷҷуҳ ба объект».
//
// Воридот аз ин ҷо loader-и `allowed-actions`-ро низ ба реестр мебандад
// (`./loader` таъсири паҳлӯии огоҳона дорад) — бинобар ин ҳеҷ саҳифа
// `options.load`-ро дастӣ гузоштан лозим намекунад.

export { AddInterestDialog, isForceable } from "./AddInterestDialog";

export { INTEREST_LEVEL_KIND, interestLevelKey, useInterestLevels } from "./levels";
export type { InterestLevels } from "./levels";
export type { AddInterestDialogProps, AddInterestTarget } from "./AddInterestDialog";

export { InterestActionDialog } from "./InterestActionDialog";
export type { InterestActionDialogProps } from "./InterestActionDialog";

export { InterestSnapshot, isSnapshotEmpty } from "./InterestSnapshot";
export type { InterestSnapshotProps } from "./InterestSnapshot";

export { UnitInterestRow } from "./UnitInterestRow";
export type {
  ActionRequest,
  UnitInterestAction,
  UnitInterestRowProps,
} from "./UnitInterestRow";

export { UnitInterestPanel } from "./UnitInterestPanel";
export type { UnitInterestPanelProps, UnitPriceHint } from "./UnitInterestPanel";

export {
  isUnitInterestLoaderRegistered,
  registerUnitInterestAllowedActions,
} from "./loader";
