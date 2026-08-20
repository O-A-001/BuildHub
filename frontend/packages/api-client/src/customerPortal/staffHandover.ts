// Мизи кории КОРМАНД — супоридани квартира (Phase 9.8), `/customers/handovers/`.
//
// *** ЧАРО САРҲАДИ ҶУДОГОНА ***
// Ҳамон домен, вале дигар дарвоза: ин ҷо RBAC-и `customers.view` /
// `customers.manage_handover` кор мекунад, на `IsCustomerMembership`. Аз ин рӯ
// ҳар функсияи ин файл аз `STAFF_ROOT` сар мешавад ва портали муштарӣ онро
// ҳеҷ гоҳ даъват намекунад (`apps/customer-portal/.../isolation.test.ts`).
//
// *** ЧАРО `checklist`, `defects` ва `documents` ДУ ФУНКСИЯ доранд ***
// Дар backend онҳо як `@action`-и `["get", "post"]`-анд, вале ду КОРИ
// гуногунро иҷро мекунанд. Як функсияи «ҳам хондан, ҳам навиштан» имзои
// норавшан медод — ин ҷо ном мегӯяд, ки чӣ рух медиҳад.
//
// *** ГУЗАРИШ ҲЕҶ ГОҲ ДАР FRONTEND ҲИСОБ НАМЕШАВАД ***
// Матритсаи `TRANSITIONS`, дарвозаи омодагӣ (§63) ва `DEDICATED_TARGETS`
// (ҳолати `accepted` танҳо тавассути `accept/`) дар backend мемонанд. UI
// танҳо натиҷаро мехонад.

import type {
  Paginated,
  StaffHandoverAcceptBody,
  StaffHandoverAcceptance,
  StaffHandoverAppointment,
  StaffHandoverChecklistCreateBody,
  StaffHandoverChecklistItemUpdateBody,
  StaffHandoverChecklistResponse,
  StaffHandoverCreateBody,
  StaffHandoverDefect,
  StaffHandoverDefectCreateBody,
  StaffHandoverDocument,
  StaffHandoverDocumentCreateBody,
  StaffHandoverFilters,
  StaffHandoverPolicy,
  StaffHandoverPolicyUpdateBody,
  StaffHandoverReadiness,
  StaffHandoverScheduleBody,
  StaffHandoverTemplate,
  StaffHandoverTemplateCreateBody,
  StaffHandoverTemplateFilters,
  StaffHandoverTemplateItem,
  StaffHandoverTemplateItemCreateBody,
  StaffHandoverTemplateItemUpdateBody,
  StaffHandoverTemplateReorderBody,
  StaffHandoverTemplateUpdateBody,
  StaffHandoverTransitionBody,
  StaffHandoverUpdateBody,
  StaffPropertyHandover,
  UUID,
} from "@buildhub/types";
import { STAFF_ROOT, type CustomerPortalHttp } from "./http";

const HANDOVERS = `${STAFF_ROOT}handovers/`;
const POLICY = `${STAFF_ROOT}handover-policy/`;
const TEMPLATES = `${STAFF_ROOT}handover-templates/`;
const TEMPLATE_ITEMS = `${STAFF_ROOT}handover-template-items/`;

function handoverPath(handoverId: UUID): string {
  return `${HANDOVERS}${handoverId}/`;
}

/** `/customers/handovers/` — CRUD ва ҳамаи амалҳои раванди супоридан. */
export function createStaffHandoversApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffHandoverFilters): Promise<Paginated<StaffPropertyHandover>> {
      return http.getList<StaffPropertyHandover>(HANDOVERS, { ...params });
    },

    get(handoverId: UUID): Promise<StaffPropertyHandover> {
      return http.get<StaffPropertyHandover>(handoverPath(handoverId));
    },

    /** Раванди нав. Версия НЕСТ — сатр ҳанӯз вуҷуд надорад. */
    create(body: StaffHandoverCreateBody): Promise<StaffPropertyHandover> {
      return http.post<StaffPropertyHandover>(HANDOVERS, body);
    },

    /** `PATCH` — ТАНҲО `note`; ҳолат ва рақам аз сервис меоянд. */
    update(
      handoverId: UUID,
      body: StaffHandoverUpdateBody,
      expectedVersion: number
    ): Promise<StaffPropertyHandover> {
      return http.patch<StaffPropertyHandover>(
        handoverPath(handoverId),
        http.withVersion(body, expectedVersion)
      );
    },

    remove(handoverId: UUID, expectedVersion: number): Promise<void> {
      return http.del(handoverPath(handoverId), { expected_version: expectedVersion });
    },

    /**
     * `GET …/readiness/` — панҷ дарвоза бо кодҳо ва матни КОРМАНД.
     *
     * Ҳамин ҷо ЯГОНА ҷоест, ки худи blocker-ҳо бармегарданд: сарҳади муштарӣ
     * танҳо шумораи онҳоро мебинад.
     */
    readiness(handoverId: UUID): Promise<StaffHandoverReadiness> {
      return http.get<StaffHandoverReadiness>(`${handoverPath(handoverId)}readiness/`);
    },

    transition(
      handoverId: UUID,
      body: StaffHandoverTransitionBody,
      expectedVersion: number
    ): Promise<StaffPropertyHandover> {
      return http.post<StaffPropertyHandover>(
        `${handoverPath(handoverId)}transition/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `POST …/schedule/` — вохӯрии нав; ҷавоб худи вохӯрӣ аст. */
    schedule(
      handoverId: UUID,
      body: StaffHandoverScheduleBody,
      expectedVersion: number
    ): Promise<StaffHandoverAppointment> {
      return http.post<StaffHandoverAppointment>(
        `${handoverPath(handoverId)}schedule/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `POST …/accept/` — тарафи КОРМАНД (тарафи муштарӣ дар портал аст). */
    accept(
      handoverId: UUID,
      body: StaffHandoverAcceptBody,
      expectedVersion: number
    ): Promise<StaffPropertyHandover> {
      return http.post<StaffPropertyHandover>(
        `${handoverPath(handoverId)}accept/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** `GET …/checklist/` — рӯйхат ё `{detail: null, items: []}`. */
    checklist(handoverId: UUID): Promise<StaffHandoverChecklistResponse> {
      return http.get<StaffHandoverChecklistResponse>(`${handoverPath(handoverId)}checklist/`);
    },

    /** `POST …/checklist/` БЕ `item` — рӯйхатро аз шаблон месозад. */
    createChecklist(
      handoverId: UUID,
      body: StaffHandoverChecklistCreateBody
    ): Promise<StaffHandoverChecklistResponse> {
      return http.post<StaffHandoverChecklistResponse>(
        `${handoverPath(handoverId)}checklist/`,
        body
      );
    },

    /**
     * `POST …/checklist/` БО `item` — натиҷаи як сатрро мегузорад.
     *
     * Версия ин ҷо НЕСТ: backend `expected_version`-ро дар ин бадан эълон
     * накардааст (сатри рӯйхат объекти мустақили versioned нест).
     */
    setChecklistResult(
      handoverId: UUID,
      body: StaffHandoverChecklistItemUpdateBody
    ): Promise<StaffHandoverChecklistResponse> {
      return http.post<StaffHandoverChecklistResponse>(
        `${handoverPath(handoverId)}checklist/`,
        body
      );
    },

    /** `GET …/defects/` — нуқсҳо бо кэши НАВШУДА. */
    defects(handoverId: UUID): Promise<StaffHandoverDefect[]> {
      return http.get<StaffHandoverDefect[]>(`${handoverPath(handoverId)}defects/`);
    },

    /** `POST …/defects/` — нуқси ВОҚЕИИ домени сохтмон низ сохта мешавад. */
    addDefect(
      handoverId: UUID,
      body: StaffHandoverDefectCreateBody
    ): Promise<StaffHandoverDefect> {
      return http.post<StaffHandoverDefect>(`${handoverPath(handoverId)}defects/`, body);
    },

    documents(handoverId: UUID): Promise<StaffHandoverDocument[]> {
      return http.get<StaffHandoverDocument[]>(`${handoverPath(handoverId)}documents/`);
    },

    addDocument(
      handoverId: UUID,
      body: StaffHandoverDocumentCreateBody
    ): Promise<StaffHandoverDocument> {
      return http.post<StaffHandoverDocument>(`${handoverPath(handoverId)}documents/`, body);
    },

    appointments(handoverId: UUID): Promise<StaffHandoverAppointment[]> {
      return http.get<StaffHandoverAppointment[]>(`${handoverPath(handoverId)}appointments/`);
    },

    /** `GET …/acceptance/` — 404 бо коди `handover_not_found`, агар ҳанӯз набошад. */
    acceptance(handoverId: UUID): Promise<StaffHandoverAcceptance> {
      return http.get<StaffHandoverAcceptance>(`${handoverPath(handoverId)}acceptance/`);
    },
  };
}

export type StaffHandoversApi = ReturnType<typeof createStaffHandoversApi>;

/**
 * `/customers/handover-policy/` — сиёсати супоридани ШИРКАТ (singleton).
 *
 * *** ЧАРО API-и ҶУДО, НА МЕТОДИ `createStaffHandoversApi` ***
 * Ин ЯК сатри дигар бо ЯК роҳи дигар ва ЯК иҷозати дигар аст
 * (`customers.manage_handover` барои навишт, `customers.view` барои хониш).
 * Дар дохили API-и раванди супоридан гузоштани он маънои «ин ҳам як амали
 * раванд аст»-ро медод — ҳол он ки он танзими сатҳи ШИРКАТ аст ва аз
 * саҳифаи ТАНЗИМОТ даъват мешавад, на аз кортаи муштарӣ.
 */
export function createStaffHandoverPolicyApi(http: CustomerPortalHttp) {
  return {
    /**
     * `GET handover-policy/` singleton-ро БЕ рӯйхат бармегардонад ва дар
     * аввалин хониш онро аз сиёсати АЛЛАКАЙ АМАЛКУНАНДА месозад — бе он
     * `PATCH` ба `id`/`row_version`-и мавҷуднабуда такя мекард.
     */
    get(): Promise<StaffHandoverPolicy> {
      return http.get<StaffHandoverPolicy>(POLICY);
    },

    /** `PATCH handover-policy/{id}/` — версия ҳатмист (`InventoryViewSetMixin`). */
    update(
      policyId: UUID,
      body: StaffHandoverPolicyUpdateBody,
      expectedVersion: number
    ): Promise<StaffHandoverPolicy> {
      return http.patch<StaffHandoverPolicy>(
        `${POLICY}${policyId}/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type StaffHandoverPolicyApi = ReturnType<typeof createStaffHandoverPolicyApi>;

/**
 * `/customers/handover-templates/` — ШАБЛОНи рӯйхати санҷиш.
 *
 * *** ЧАРО ИН API УМУМАН ПАЙДО ШУД ***
 * `HandoverChecklistTemplate` аз рӯзи сохта шуданаш ТАНҲО аз `seed_portal`
 * сохта мешуд. Дар ҳар ширкати ВОҚЕӢ ин маънои ҳамин буд: `POST
 * …/checklist/` бо 201 ҷавоб медод ва рӯйхати ХОЛӢ месохт. Санҷиши супоридан
 * бе ҳеҷ банд маънои худро гум мекард.
 *
 * *** ЧАРО БАНДҲО API-и ҶУДО ДОРАНД ***
 * Дар backend онҳо ДУ route-и ҳамворанд (`handover-templates` ва
 * `handover-template-items`), на роҳи тудартУ: `DefaultRouter` action-ҳои
 * иловагиро аз рӯи НОМИ метод ба тартиб медарорад ва `items/reorder/` ба
 * намунаи умумии `items/{item_id}/` меафтод. Ин ҷо ҳамон сарҳад такрор
 * мешавад — ҳар функсия роҳи ВОҚЕИи серверро месозад.
 *
 * `reorder` бошад ҚАСДАН аз рӯи ШАБЛОН (`detail`) меравад: маҳз ҳамин ҷои
 * шаблонро дар сарҳади tenant дуруст мегузорад — шаблони ширкати бегона 404
 * мегирад, на 400.
 */
export function createStaffHandoverTemplatesApi(http: CustomerPortalHttp) {
  return {
    list(params?: StaffHandoverTemplateFilters): Promise<Paginated<StaffHandoverTemplate>> {
      return http.getList<StaffHandoverTemplate>(TEMPLATES, { ...params });
    },

    get(templateId: UUID): Promise<StaffHandoverTemplate> {
      return http.get<StaffHandoverTemplate>(`${TEMPLATES}${templateId}/`);
    },

    /** Версия НЕСТ — сатр ҳанӯз вуҷуд надорад. */
    create(body: StaffHandoverTemplateCreateBody): Promise<StaffHandoverTemplate> {
      return http.post<StaffHandoverTemplate>(TEMPLATES, body);
    },

    update(
      templateId: UUID,
      body: StaffHandoverTemplateUpdateBody,
      expectedVersion: number
    ): Promise<StaffHandoverTemplate> {
      return http.patch<StaffHandoverTemplate>(
        `${TEMPLATES}${templateId}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Шаблони ПЕШФАРЗ 409 `conflict` бо
     * `details.reason = "default_template_protected"` медиҳад — UI бояд
     * матни «аввал пешфарзро иваз кунед»-ро нависад, на хатои техникӣ.
     */
    remove(templateId: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TEMPLATES}${templateId}/`, { expected_version: expectedVersion });
    },

    /** Бойгонӣ — шаблон аз интихоби ХУДКОР мебарояд ва пешфарз пок мешавад. */
    archive(templateId: UUID, expectedVersion: number): Promise<StaffHandoverTemplate> {
      return http.post<StaffHandoverTemplate>(
        `${TEMPLATES}${templateId}/archive/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /** Баргардонидан — ФАЪОЛ, вале пешфарз барқарор НАМЕШАВАД. */
    restore(templateId: UUID, expectedVersion: number): Promise<StaffHandoverTemplate> {
      return http.post<StaffHandoverTemplate>(
        `${TEMPLATES}${templateId}/restore/`,
        http.withVersion({}, expectedVersion)
      );
    },

    /**
     * `POST …/reorder-items/` — ҳар банд `expected_version`-и ХУД дорад,
     * бинобар ин `http.withVersion` ин ҷо истифода НАМЕШАВАД.
     */
    reorderItems(
      templateId: UUID,
      body: StaffHandoverTemplateReorderBody
    ): Promise<StaffHandoverTemplate> {
      return http.post<StaffHandoverTemplate>(`${TEMPLATES}${templateId}/reorder-items/`, body);
    },

    items(templateId: UUID): Promise<Paginated<StaffHandoverTemplateItem>> {
      return http.getList<StaffHandoverTemplateItem>(TEMPLATE_ITEMS, { template: templateId });
    },

    addItem(body: StaffHandoverTemplateItemCreateBody): Promise<StaffHandoverTemplateItem> {
      return http.post<StaffHandoverTemplateItem>(TEMPLATE_ITEMS, body);
    },

    updateItem(
      itemId: UUID,
      body: StaffHandoverTemplateItemUpdateBody,
      expectedVersion: number
    ): Promise<StaffHandoverTemplateItem> {
      return http.patch<StaffHandoverTemplateItem>(
        `${TEMPLATE_ITEMS}${itemId}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    removeItem(itemId: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${TEMPLATE_ITEMS}${itemId}/`, { expected_version: expectedVersion });
    },
  };
}

export type StaffHandoverTemplatesApi = ReturnType<typeof createStaffHandoverTemplatesApi>;
