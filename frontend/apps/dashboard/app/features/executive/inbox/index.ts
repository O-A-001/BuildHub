// Barrel-и гурӯҳи ОГОҲӢ ва QУТТИИ КОРӢ (Phase 10.6).
//
// Гурӯҳ аз `features/executive/risk` ҶУДО аст: ин ҷо ҳар экран MUTATION
// дорад (эътироф, супоридан, ҳал, рад, арзёбии фаврӣ) ва ҳолати диалогҳо
// нигоҳ дошта мешавад, дар ҳоле ки феҳристи хавф асосан хониш аст.
//
// Саҳифаҳои `app/(protected)/executive/*` ТУНУКанд: танҳо `default export`,
// `ExecutiveGuard` ва як компоненти ин ҷо.

export { ExecutiveAlertRulesView } from "./alert-rules-view";
export { ExecutiveAlertsView } from "./alerts-view";
export { alertTitle, inboxTitle, severityNamespace, type Translate } from "./format";
export { ExecutiveInboxView } from "./inbox-view";
