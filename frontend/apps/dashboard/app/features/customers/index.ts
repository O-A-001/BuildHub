// Barrel-и модули МУШТАРИЁН (Phase 9, мизи кории корманд).
//
// Саҳифаҳои `app/(protected)/customers/**` ТАНҲО аз ин ҷо ворид мекунанд ва
// ҳеҷ логикаи худӣ надоранд — дарси Phase 8: `page.tsx` бояд танҳо гейт +
// як компонент бошад, вагарна тестҳои компонентӣ ба Next router вобаста
// мешаванд.

export { CustomerListView } from "./customer-list-view";
export { CustomerDetailView } from "./customer-detail-view";
export { ProgressPublicationsView } from "./progress-publications-view";
export { HandoverPolicyView } from "./handover-policy-view";
export { HandoverTemplatesView } from "./handover-templates-view";
export {
  CustomersGuard,
  CUSTOMERS_PERMISSIONS,
  customersRoutes,
  // Луғати МАҲАЛЛИИ модул. `/settings` онро лозим дорад: калидҳои
  // `customers.*` дар `@buildhub/i18n` НЕСТАНД (ниг. сарлавҳаи `labels.ts`) ва
  // `t`-и глобалӣ калиди ХОМро ба экран мебаровард.
  useCustomersText,
} from "./shared";
