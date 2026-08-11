// Management Inbox (Phase 10.6, §66, §67, §68, §132).
//
// Сарчашма: `services_inbox.py` ва `serializers_alert.py`
// (`InboxSerializer`/`InboxItemSerializer`).
//
// *** ЧАРО ЯК ТИПИ БАНД БАРОИ СЕ МАНБАЪ ***
// Backend се манбаъро (огоҳӣ, хавф, тасдиқ) ба ЯК рӯйхат меорад ва майдонҳои
// умумӣ ҳамеша ҳастанд. Майдонҳои ИЛОВАГӢ ба `kind` вобастаанд ва аз ин рӯ
// ИХТИЁРӢ эълон мешаванд — саҳифа онҳоро танҳо баъди санҷиши `kind` мехонад.
// Се интерфейси ҷудогонаи union рад шуд: `InboxItemSerializer` ЯК серализатор
// аст ва тести қарордод маҳз ҳамон рӯйхати майдонҳоро месанҷад.
//
// *** §132 — ҲЕҶ БАНДИ «МУРДА» ***
// Ҳар банд `source_link` бо `url`-и ТАЙЁР дорад (аз `SOURCE_URL_TEMPLATES`-и
// backend). Навъи ношинос `url=""` мегирад — UI бояд онро ҳамчун «истинод
// нест» коркард кунад, на ҳамчун истиноди вайрон.

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";
import type { AlertSeverity } from "./alert";

/** Бахшҳои §66 бо тартиби НАМОИШ (`services_inbox.INBOX_SECTIONS`). */
export const INBOX_SECTIONS = [
  "critical",
  "due_today",
  "overdue",
  "awaiting_my_decision",
  "acknowledged",
  "resolved",
] as const;
export type ExecutiveInboxSection = (typeof INBOX_SECTIONS)[number];

/** Навъи банд. */
export const INBOX_ITEM_KINDS = ["alert", "risk", "approval"] as const;
export type ExecutiveInboxItemKind = (typeof INBOX_ITEM_KINDS)[number];

/** Ҳадди ҳар бахш (`services_inbox.MAX_SECTION_ITEMS`). */
export const INBOX_MAX_SECTION_ITEMS = 50;

/** Тирезаи бахши «ҳалшуда» бо рӯз (`services_inbox.RESOLVED_WINDOW_DAYS`). */
export const INBOX_RESOLVED_WINDOW_DAYS = 7;

/** §132 — `{type, id, url}`. `url` холӣ = навъи ношиноси backend. */
export interface ExecutiveInboxSourceLink {
  type: string;
  id: string;
  url: string;
}

/**
 * Як банди inbox (`InboxItemSerializer` + майдонҳои вобаста ба `kind`).
 *
 * Майдонҳои умумӣ ҲАМЕША меоянд; боқӣ ихтиёрианд:
 *   * `alert`    — `occurrence_count`, `ready_for_review`, `last_seen_at`;
 *   * `risk`     — `exposure`;
 *   * `approval` — `number`, `amount`, `currency`, `step_sequence` (§68).
 */
export interface ExecutiveInboxItem {
  kind: ExecutiveInboxItemKind;
  id: string;
  title_key: string;
  /** Барои хавф ин `RiskLevel` аст, барои огоҳӣ — `AlertSeverity`. */
  severity: AlertSeverity | string;
  /** Барои огоҳӣ коди категория, барои хавф — ID-и луғати категория. */
  category: string;
  status: string;
  project_id: UUID | null;
  due_date: ISODate | null;
  source_link: ExecutiveInboxSourceLink;
}

/** Майдонҳои ИЛОВАГИИ банд — вобаста ба `kind` (ниг. `_alert_item`/`_risk_item`). */
export interface ExecutiveInboxItemExtras {
  /** `kind === "alert"` */
  occurrence_count?: number;
  /** `kind === "alert"` */
  ready_for_review?: boolean;
  /** `kind === "alert"` */
  last_seen_at?: ISODateTime;
  /** `kind === "risk"` */
  exposure?: number;
  /** `kind === "approval"` (§68) */
  number?: string;
  /** `kind === "approval"` — сатр мемонад, ҳеҷ гоҳ `number` намешавад. */
  amount?: DecimalString;
  /** `kind === "approval"` */
  currency?: string;
  /** `kind === "approval"` */
  step_sequence?: number;
}

/** Банди инбокс бо майдонҳои иловагӣ — маҳз ҳаминро саҳифа мехонад. */
export type ExecutiveInboxEntry = ExecutiveInboxItem & ExecutiveInboxItemExtras;

/** `GET /executive/inbox/` (`InboxSerializer`). */
export interface ExecutiveInbox {
  generated_at: ISODateTime;
  /**
   * Шумораи бандҳо дар ҳар бахш. Ҳангоми `?section=` танҳо ҲАМОН як калид
   * мемонад — саҳифа набояд ба мавҷудияти ҳамаи шаш такя кунад.
   */
  counts: Partial<Record<ExecutiveInboxSection, number>>;
  sections: Partial<Record<ExecutiveInboxSection, ExecutiveInboxEntry[]>>;
}

/** Параметрҳои `GET /executive/inbox/`. */
export type ExecutiveInboxParams = {
  section?: ExecutiveInboxSection | "";
};
