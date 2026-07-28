// Barrel-и домени «интихоби объект».

export { MatchingWorkspace, MAX_COMPARE } from "./MatchingWorkspace";
export type { MatchingWorkspaceProps } from "./MatchingWorkspace";

export { MatchScore } from "./MatchScore";
export type { MatchScoreProps } from "./MatchScore";

export { MatchReasons } from "./MatchReasons";
export type { MatchReasonsProps } from "./MatchReasons";

export { MatchUnitFacts } from "./MatchUnitFacts";
export type { MatchUnitFactsProps } from "./MatchUnitFacts";

export { MatchResultCard } from "./MatchResultCard";
export type { MatchResultCardProps } from "./MatchResultCard";

export { MatchCompare } from "./MatchCompare";
export type { MatchCompareProps } from "./MatchCompare";

export { MatchSearchPanel, neutralWeights, MAX_WEIGHT_INPUT, NEUTRAL_WEIGHT } from "./MatchSearchPanel";
export type { MatchSearchPanelProps, MatchSearchValue } from "./MatchSearchPanel";

export { LeadPreferencesPanel, featureCodes } from "./LeadPreferencesPanel";
export type { LeadPreferencesPanelProps } from "./LeadPreferencesPanel";

export { labelled, matchReasonKey, reasonDetail, useMatchReasonText } from "./reasons";
export type { MatchReasonText } from "./reasons";

export {
  decodeStatuses,
  decodeWeights,
  encodeStatuses,
  encodeWeights,
  hasUsableWeights,
} from "./searchState";

export { displayPrice, inventoryEnumLabel } from "./unitFacts";
export type { UnitLookups } from "./unitFacts";
