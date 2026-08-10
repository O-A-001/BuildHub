// Barrel-и типҳои портали муштарӣ (Phase 9).
//
// *** ЧАРО ҲАМАИ EXPORT-ҳо ОШКОРОАНД (дарси TS2303-и Phase 5/7/8) ***
// `./common` типи БАЗАВИИ `packages/types/src/index.ts`-ро (`UUID`)
// `import type` мекунад. Агар barrel `export *` мекард, реша alias-и худро
// аз нав содир мекард ва TypeScript `TS2303: Circular definition of import
// alias` медод. Ҳар ном ошкоро номбар мешавад.

export type {
  CustomerPortalActivateBody,
  CustomerPortalCompany,
  CustomerPortalDomainErrorCode,
  CustomerPortalErrorCodeLike,
  CustomerPortalLoginBody,
  CustomerPortalMe,
  CustomerPortalProfile,
  CustomerPortalRefreshResponse,
  CustomerPortalSessionResponse,
  CustomerPortalSummary,
  PortalStatus,
} from "./common";
export { CUSTOMER_PORTAL_DOMAIN_ERROR_CODES } from "./common";
