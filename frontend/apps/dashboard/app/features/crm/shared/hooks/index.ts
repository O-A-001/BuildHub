// Barrel-и hook-ҳои муштараки CRM.
//
// Саҳифаҳо ҳамаро аз ҳамин як роҳ мегиранд:
//
//   import { useCrmList, useCrmMutation } from "@/app/features/crm/shared/hooks";
//
// Ҳар hook дар файли ҶУДОГОНАИ худ зиндагӣ мекунад: ҳамин тавр чанд agent
// ҳамзамон дар як working tree кор карда метавонанд ва дар як файл бархӯрд
// намекунанд. Ин ҷо ҳеҷ мантиқ НЕСТ — танҳо содирот.

export {
  useCrmQuery,
  type CrmDataUpdate,
  type CrmFetcher,
  type CrmQueryOptions,
  type CrmQueryState,
} from "./useCrmQuery";

export {
  useCrmMutation,
  type CrmMutationOptions,
  type CrmMutationOutcome,
  type CrmMutationState,
} from "./useCrmMutation";

export {
  DEFAULT_PAGE_SIZE,
  countActiveFilters,
  useCrmList,
  type CrmFilterValues,
  type CrmListOptions,
  type CrmListRequest,
  type CrmListState,
  type CrmPageState,
} from "./useCrmList";

export {
  CRM_ALLOWED_ACTIONS_KINDS,
  getAllowedActionsLoader,
  registerAllowedActionsLoader,
  resetAllowedActionsLoaders,
  useAllowedActions,
  type AllowedActionsPayload,
  type CrmAllowedActionsKind,
  type CrmAllowedActionsLoader,
  type CrmAllowedActionsState,
  type UseAllowedActionsOptions,
} from "./useAllowedActions";

export {
  clearCompanyUserNamesCache,
  useCompanyUserNames,
  type CompanyUserNames,
} from "./useCompanyUserName";

export {
  CRM_DICTIONARY_KINDS,
  clearCrmDictionariesCache,
  resolveCrmLabel,
  resolveCrmOptions,
  useCrmDictionaries,
  type CrmDictionariesState,
  type CrmDictionaryData,
  type CrmDictionaryKind,
} from "./useCrmDictionaries";

export {
  configureCrmRealtime,
  createEventDeduper,
  crmWebSocketUrl,
  parseRealtimeMessage,
  realtimeEventKey,
  reconnectDelay,
  useCrmRealtime,
  useCrmRealtimeEvent,
  type CrmRealtimeConfig,
  type CrmRealtimeEvent,
  type CrmRealtimeHandler,
  type CrmRealtimeState,
  type CrmRealtimeStatus,
  type SocketLike,
  type Unsubscribe,
} from "./useCrmRealtime";
