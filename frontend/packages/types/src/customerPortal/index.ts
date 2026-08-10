// Barrel-и типҳои портали муштарӣ (Phase 9).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8) ***
// `./common` типи БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`,
// `ISODateTime`, `DecimalString`) `import type` мекунад. Агар barrel
// `export *` мекард, реша alias-и худро аз нав содир мекард ва TypeScript
// `TS2303: Circular definition of import alias` медод. Ҳар ном ошкоро
// номбар мешавад.

export type {
  CustomerNotificationPreference,
  CustomerPortalActivateBody,
  CustomerPortalDomainErrorCode,
  CustomerPortalErrorCodeLike,
  CustomerPortalLoginBody,
  CustomerPortalMe,
  CustomerPortalMeUpdateBody,
  CustomerPortalRefreshResponse,
  CustomerPortalSessionResponse,
  CustomerProfileSummary,
  CustomerPropertyId,
  PortalLanguage,
  PortalStatus,
} from "./common";
export {
  CUSTOMER_PORTAL_DOMAIN_ERROR_CODES,
  PORTAL_LANGUAGES,
  PORTAL_STATUSES,
} from "./common";

export type {
  CustomerPropertyDetail,
  CustomerPropertyFilters,
  CustomerPropertyListItem,
  PortalBuildingRef,
  PortalFloorRef,
  PortalPendingSection,
  PortalProjectRef,
  PortalUnitRef,
  PropertyLinkStatus,
  PropertyRole,
} from "./property";
export { PROPERTY_LINK_STATUSES, PROPERTY_ROLES } from "./property";

export type {
  CustomerInvitationChannel,
  CustomerInvitationResult,
  CustomerInviteBody,
  CustomerPropertyTransitionBody,
  CustomerStatusBody,
  StaffCustomerCreateBody,
  StaffCustomerDetail,
  StaffCustomerFilters,
  StaffCustomerListItem,
  StaffCustomerPropertyCreateBody,
  StaffCustomerPropertyLink,
  StaffCustomerUpdateBody,
  StaffPropertyLinkFilters,
} from "./staff";
export { CUSTOMER_INVITATION_CHANNELS } from "./staff";
