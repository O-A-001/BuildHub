// Типҳои ТАВАҶҶУҲ БА ОБЪЕКТ (`UnitInterest`).
//
// САРЧАШМА: `backend/apps/crm/models.py` (`UnitInterest`),
// `serializers_interests.py`, `services_interests.py`, `filters_interests.py`.
// Роҳ: `/crm/unit-interests/` (+ `{id}/`, `allowed-actions`, `history`,
// `make-primary`, `reject`, `restore`).
//
// СЕ ҚАРОРИ МУҲИМ, ки шакли ин типҳоро муайян мекунанд:
//
// 1. **`interest_level` `string` аст, на union.** Рӯйхати сатҳҳо аз
//    `/crm/meta/statuses/` (домени `unit_interest` -> enum-и `InterestLevel`)
//    меояд. Union-и сахткодшуда маънои онро медошт, ки сатҳи нави backend дар
//    UI ҳамчун «номаълум» меафтад ё компилятсия мешиканад — ҳарду бад.
//
// 2. **`DELETE` вуҷуд надорад.** Ҳазфи таваҷҷуҳ таърихи фурӯшро вайрон мекард,
//    бинобар ин ба ҷои он `reject` (soft) ва `restore` ҳастанд.
//
// 3. **Snapshot-ҳо ТАҒЙИРНОПАЗИРАНД.** `price_snapshot`/`unit_snapshot` танҳо
//    ЯК бор — ҳангоми сохтан — навишта мешаванд ва дар serializer read-only
//    мебошанд. Ин қасдан аст: онҳо маҳз он чиро сабт мекунанд, ки дар лаҳзаи
//    пешниҳод ба муштарӣ гуфта шуд. UI бояд инро ошкоро фаҳмонад, вагарна
//    корбар фикр мекунад, ки нарх «кӯҳна шудааст» ва онро «ислоҳ» карданӣ
//    мешавад.

import type {
  CrmAllowedActions,
  CrmListParams,
  DecimalString,
  ISODateTime,
  UUID,
  WithExpectedVersion,
} from "./common";

// --- snapshot-ҳо -------------------------------------------------------------
/**
 * Нусхаи НАРХи объект дар лаҳзаи сабти таваҷҷуҳ (`services_interests.price_snapshot`).
 *
 * ЧАРО ҲАМА МАЙДОНҲО ИХТИЁРӢАНД. Дар модел ин `JSONField(default=dict)` аст,
 * яъне объекти ХОЛӢ шакли комилан қонунӣ мебошад (сатри пеш аз ҷорӣ шудани
 * snapshot ё сатри аз migration омада). Агар майдонҳо ҳатмӣ эълон мешуданд,
 * тип дурӯғ мегуфт ва UI ҳангоми иҷро ба `undefined` меафтод.
 *
 * Ҳамаи қиматҳои пулӣ САТРанд (`Decimal` ба JSON намеравад, `float` бошад
 * дақиқии тангаро вайрон мекунад).
 */
export interface CrmUnitInterestPriceSnapshot {
  currency?: string;
  base_price?: DecimalString | null;
  /** Қимат аз `DiscountType`-и Phase 2; сатри холӣ = танзим нашудааст. */
  discount_type?: string;
  discount_value?: DecimalString | null;
  discount_amount?: DecimalString | null;
  /** `final_price` ва агар он набошад — `current_price`-и объект. */
  final_price?: DecimalString | null;
  price_per_m2?: DecimalString | null;
  /** Қимат аз `PricingAreaType`-и Phase 2. */
  pricing_area_type?: string;
  /** Лаҳзаи гирифтани нусха — ҳамин сана «нархи ваъдашуда»-ро санадӣ мекунад. */
  captured_at?: ISODateTime;
}

/**
 * Нусхаи ХУСУСИЯТҲОи объект дар лаҳзаи сабт (`services_interests.unit_snapshot`).
 *
 * Ҳамон сабаби ихтиёрӣ будан, ки дар `CrmUnitInterestPriceSnapshot`.
 */
export interface CrmUnitInterestUnitSnapshot {
  number?: string;
  internal_code?: string;
  project_id?: UUID | null;
  building_id?: UUID | null;
  floor_number?: number | null;
  rooms?: number | null;
  bedrooms?: number | null;
  total_area?: DecimalString | null;
  /** Қимат аз `FinishingType`-и Phase 2. */
  finishing_type?: string;
  /** Қимат аз `ViewType`-и Phase 2. */
  view_type?: string;
  /** Ҳолати объект МАҲЗ дар лаҳзаи сабт — на ҳолати ҷории он. */
  status?: string;
  captured_at?: ISODateTime;
}

// --- сатр --------------------------------------------------------------------
/**
 * Намоиши ПУРРАи таваҷҷуҳ — `UnitInterestSerializer`.
 *
 * Ҳамаи майдонҳо read-only мебошанд: ҳар навиштан аз қабати service мегузарад
 * (қулф, таърих, аудит, `row_version`).
 */
export interface CrmUnitInterest {
  id: UUID;
  lead: UUID | null;
  opportunity: UUID | null;
  contact: UUID;
  unit: UUID;
  /** Қимат аз enum-и `InterestLevel` (`/crm/meta/statuses/` -> `unit_interest`). */
  interest_level: string;
  /** Қимат аз enum-и `CRMHistorySource` — аз кадом ҷараён сатр пайдо шуд. */
  source: string;
  note: string;
  /** Нархи ба муштарӣ ЭЪЛОНШУДА (метавонад аз snapshot фарқ кунад). */
  quoted_price: DecimalString | null;
  quoted_currency: string;
  price_snapshot: CrmUnitInterestPriceSnapshot;
  unit_snapshot: CrmUnitInterestUnitSnapshot;
  is_primary: boolean;
  is_active: boolean;
  rejected_at: ISODateTime | null;
  rejection_reason: string;
  created_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Сатри РӮЙХАТ — `UnitInterestListSerializer`.
 *
 * Майдонҳои `*_name`/`*_title`/`unit_number` аз сервер бо `select_related`
 * меоянд. Онҳоро ИСТИФОДА БАРЕД: дархости иловагӣ барои номи контакт ё лоиҳа
 * маҳз ҳамон N+1-е мебуд, ки backend аз он ҳимоя мешавад.
 *
 * FK-и хом (`lead`, `opportunity`, `contact`, `unit`, `project`) дар паҳлӯи
 * матн мемонад — маҳз он барои сохтани пайванд лозим аст.
 */
export interface CrmUnitInterestListItem {
  id: UUID;
  lead: UUID | null;
  /** `default=""` дар сервер — ҷадвал ҳеҷ гоҳ `null` намегирад. */
  lead_title: string;
  opportunity: UUID | null;
  opportunity_title: string;
  contact: UUID;
  contact_name: string;
  unit: UUID;
  unit_number: string;
  /** UUID-и лоиҳаи объект (аз `unit.project_id`) — барои филтр ва пайванд. */
  project: UUID;
  project_name: string;
  interest_level: string;
  source: string;
  quoted_price: DecimalString | null;
  quoted_currency: string;
  is_primary: boolean;
  is_active: boolean;
  created_at: ISODateTime;
  row_version: number;
}

// --- филтрҳо -----------------------------------------------------------------
/**
 * Филтрҳои `GET /crm/unit-interests/` — `UnitInterestFilter`.
 *
 * `type` аст, на `interface` (ниг. `CrmPaginationParams`): танҳо alias-и типи
 * объект index signature-и ноошкоро мегирад ва бе он `buildQuery` бо TS2345
 * компил намешавад.
 *
 * `project` дар худи `UnitInterest` НЕСТ — сервер онро аз `unit__project_id`
 * мегирад. Майдонҳои иҷозатдодашудаи `ordering`: `created_at`,
 * `interest_level`, `is_primary` (бо префикси `-` барои тартиби баръакс).
 */
export type CrmUnitInterestFilters = CrmListParams & {
  contact?: UUID;
  lead?: UUID;
  opportunity?: UUID;
  unit?: UUID;
  project?: UUID;
  interest_level?: string;
  is_primary?: boolean;
  is_active?: boolean;
  created_after?: ISODateTime;
  created_before?: ISODateTime;
};

/** Филтрҳои `GET /crm/unit-interests/{id}/history/` — ҳамон маҷмӯъ. */
export type CrmUnitInterestHistoryFilters = CrmUnitInterestFilters;

// --- баданҳои навиштан -------------------------------------------------------
/**
 * Бадани сохтан — `UnitInterestCreateSerializer`.
 *
 * `expected_version` дар ин ҷо НЕСТ ва ин қасдан аст: сатр ҳанӯз вуҷуд надорад
 * ва optimistic locking чизе барои муқоиса надорад. Ҳимояи рақобат аз қулфи
 * сатри `Unit` ва constraint-и `uq_unit_interest_opp_unit` меояд — такрор
 * хатои 409 `duplicate_unit_interest` медиҳад.
 */
export interface CrmUnitInterestCreateBody {
  contact: UUID;
  unit: UUID;
  lead?: UUID | null;
  opportunity?: UUID | null;
  /** Агар дода нашавад, сервер `interested` мегузорад. */
  interest_level?: string;
  /** Ҳадди сервер: 512 аломат. */
  note?: string;
  quoted_price?: DecimalString | null;
  source?: string;
  /**
   * Убури сиёсати ҳолати объект.
   *
   * Танҳо барои ҳолатҳое кор мекунад, ки сервер онҳоро «бо ҷавобгарӣ» иҷозат
   * медиҳад, ва иҷозати алоҳидаи `crm_unit_interest.manage`-ро талаб мекунад.
   * Кадом ҳолатҳо — қоидаи ДОМЕН аст ва дар клиент такрор намешавад: UI онро
   * танҳо баъди хатои `unit_not_available` бо `details.forceable === true`
   * пешниҳод мекунад.
   */
  force?: boolean;
}

/**
 * Бадани `PATCH` — `UnitInterestUpdateSerializer`.
 *
 * Танҳо чор майдони «мулоим». `is_primary`/`is_active`/snapshot-ҳо/FK-ҳо ин ҷо
 * НЕСТАНД: ҳар кадоми онҳо action-и худро дорад (`make-primary`, `reject`,
 * `restore`) ё умуман тағйирнопазир аст.
 *
 * Майдони нафиристодашуда дар сервер умуман коркард намешавад — `PATCH`-и бо
 * танҳо `note` сатҳро ба пешфарз БАРНАМЕГАРДОНАД.
 */
export interface CrmUnitInterestUpdateBody extends WithExpectedVersion {
  interest_level?: string;
  note?: string;
  quoted_price?: DecimalString | null;
  source?: string;
}

/** `POST .../make-primary/` — сабаб ИХТИЁРӢ. */
export interface CrmMakePrimaryBody extends WithExpectedVersion {
  reason?: string;
}

/**
 * `POST .../reject/` — сабаб ҲАТМӢ.
 *
 * Талабот дар ҳарду қабат такрор мешавад (400-и майдон дар serializer ва
 * `validation_error`-и домен дар service), зеро бе сабаб ҳисоботи «чаро
 * муштарӣ ин объектро интихоб накард» ба рақами холӣ табдил меёфт.
 */
export interface CrmRejectInterestBody extends WithExpectedVersion {
  /** Ҳадди сервер: 255 аломат; сатри холӣ РАД мешавад. */
  reason: string;
}

/** `POST .../restore/` — сабаб ихтиёрӣ; `is_primary` БАРНАМЕГАРДАД. */
export interface CrmRestoreInterestBody extends WithExpectedVersion {
  reason?: string;
}

// --- ҷавобҳо -----------------------------------------------------------------
/**
 * Огоҳии сиёсати ҳолати объект — `UnitInterestWarningSerializer`.
 *
 * Амал ИҶРО ШУД, вале бо шарт: объект машғул/баста аст ё аз бозор баромадааст.
 * Кодҳои маълум: `unit_busy`, `unit_closed` (`services_interests`).
 */
export interface CrmUnitInterestWarning {
  code: string;
  /** Ҳолати объект дар лаҳзаи сабт. */
  status: string;
  /** Матни ТАЙЁРи сервер — фолбэк, агар тарҷумаи код набошад. */
  message: string;
}

/**
 * Ҷавоби `POST /crm/unit-interests/` — сатр + огоҳиҳо.
 *
 * ЭЗОҲИ ҚАРОРДОД: `views_interests.create` баданро ҲАМВОР бармегардонад
 * (майдонҳои `UnitInterest` + калиди `warnings`), дар ҳоле ки
 * `UnitInterestCreatedSerializer` дар `openapi.yaml` шакли печондашударо
 * (`{unit_interest, warnings}`) эълон мекунад. Ин номувофиқатии ВОҚЕИИ
 * backend аст; типи мо шакли ИҶРОШАВАНДАро тавсиф мекунад ва api-client ҳарду
 * шаклро қабул мекунад, то ислоҳи backend ҳеҷ чизро нашиканад.
 */
export type CrmUnitInterestCreated = CrmUnitInterest & {
  warnings: CrmUnitInterestWarning[];
};

/**
 * Ҷавоби `GET .../allowed-actions/` — `UnitInterestAllowedActionsSerializer`.
 *
 * МАНБАИ ЯГОНАИ ҳақиқат барои тугмаҳо. Рӯйхати амалҳо аз ҳолати сатр ВА
 * иҷозати корбар вобаста аст; такрори он дар клиент манъ аст.
 */
export interface CrmUnitInterestAllowedActions extends CrmAllowedActions {
  /** Сервер онро ҳамчун САТР медиҳад (`serializers.CharField`), на UUID. */
  unit_interest_id: string;
  interest_level: string;
  is_primary: boolean;
  is_active: boolean;
}

/**
 * Сатри таърихи append-only — `UnitInterestHistorySerializer`.
 *
 * `from_*`/`to_*` метавонанд `null` бошанд, вақте ки тағйирот ба он ҷанба
 * дахл надошт (масалан `reject` сатҳро иваз намекунад).
 */
export interface CrmUnitInterestHistoryEntry {
  id: UUID;
  unit_interest: UUID;
  from_level: string;
  to_level: string;
  from_is_primary: boolean | null;
  to_is_primary: boolean | null;
  reason: string;
  source: string;
  metadata: Record<string, unknown> | null;
  /** Нақши иҷрокунанда МАҲЗ дар лаҳзаи амал (баъдтар нақш иваз шуда метавонад). */
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}
