// Доимиҳои домени deal: кодҳои иҷозат, роҳҳо ва майдонҳои тартиб.
//
// ҲАР КОД АЗ BACKEND ГИРИФТА ШУДААСТ ва ин ҷо ИХТИРОЪ нашудааст. Сарчашма —
// `apps/crm/views_leads.OpportunityViewSet.required_permissions` ва
// `services_opportunities.OVERRIDE_STAGE_REQUIREMENTS_PERMISSION`. Онҳо ин ҷо
// ҷамъ карда шудаанд, то ҳеҷ саҳифа сатри «ҷодугарӣ» дар дохили худ надошта
// бошад ва тағйири ном дар ЯК ҷо ислоҳ шавад.
//
// ДИҚҚАТ: мавҷудияти иҷозат ҲЕҶ ГОҲ ҷои `allowed-actions`-ро намегирад. Иҷозат
// танҳо ба саволи «оё тугмаро умуман нишон диҳем?» ҷавоб медиҳад; оё амал ҲОЗИР
// имконпазир аст — ин саволи дигар аст ва ҷавоби онро танҳо сервер медиҳад
// (ҳолати deal, талаботи марҳила, қоидаҳои бизнес).

/** Кодҳои иҷозати deal. */
export const OPPORTUNITY_PERMISSIONS = {
  view: "crm_opportunity.view",
  create: "crm_opportunity.create",
  update: "crm_opportunity.update",
  changeStage: "crm_opportunity.change_stage",
  assign: "crm_opportunity.assign",
  markWon: "crm_opportunity.mark_won",
  markLost: "crm_opportunity.mark_lost",
  /** Убури талаботи марҳилаи `negotiation` — танҳо director/owner. */
  overrideStageRequirements: "crm_opportunity.override_stage_requirements",
} as const;

// --- роҳҳо -------------------------------------------------------------------
/** Реша — ҳамон қимате, ки дар реестри навигатсия сабт шудааст. */
export const OPPORTUNITIES_HREF = "/crm/opportunities";
export const PIPELINE_HREF = "/crm/pipeline";

export function opportunityHref(id: string): string {
  return `${OPPORTUNITIES_HREF}/${id}`;
}

export function opportunityEditHref(id: string): string {
  return `${OPPORTUNITIES_HREF}/${id}/edit`;
}

export function opportunityTimelineHref(id: string): string {
  return `${OPPORTUNITIES_HREF}/${id}/timeline`;
}

export function opportunityNewHref(): string {
  return `${OPPORTUNITIES_HREF}/new`;
}

// --- тартиб ------------------------------------------------------------------
/**
 * Майдонҳое, ки backend барои `ordering` қабул мекунад.
 *
 * Сарчашма: `OpportunityViewSet.ordering_fields`. Ҳар майдони дигар аз ҷониби
 * DRF хомӯшона нодида гирифта мешавад — маҳз барои ҳамин рӯйхат ин ҷо ҳаст:
 * сутуни ҷадвал танҳо он гоҳ `sortable` мешавад, ки майдонаш дар ин рӯйхат
 * бошад, ва корбар ҳеҷ гоҳ тугмаи «беамал» намебинад.
 */
export const OPPORTUNITY_ORDERING_FIELDS = [
  "created_at",
  "expected_close_date",
  "estimated_value",
  "weighted_value",
  "stage_entered_at",
] as const;

/** Пешфарзи худи backend (`OpportunityViewSet.ordering`). */
export const OPPORTUNITY_DEFAULT_ORDERING = "-created_at";

// --- луғатҳо -----------------------------------------------------------------
/**
 * Номи enum-ҳо дар `/crm/meta/enums/`.
 *
 * Афзалияти deal ва lead ЯК модели `CRMPriority`-ро мубодила мекунанд, ва
 * реестри `meta.ENUMS` онро зери номи `LeadPriority` содир мекунад. Номи
 * `OpportunityPriority` вуҷуд НАДОРАД — агар онро талаб мекардем, рӯйхат холӣ
 * мемонд ва ҳар афзалият ҳамчун «номаълум» намоиш меёфт.
 */
export const OPPORTUNITY_ENUMS = {
  status: "OpportunityStatus",
  priority: "LeadPriority",
  discountType: "DiscountType",
  historySource: "CRMHistorySource",
} as const;
