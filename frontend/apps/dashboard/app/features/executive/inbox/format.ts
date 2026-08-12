"use client";

// Ёварони СОФи огоҳинома ва Management Inbox (Phase 10.6).
//
// *** ЧАРО `title_key` НАМЕТАВОНАД ДАР ПАКЕТ ТАРҶУМА ШАВАД ***
// Огоҳии қоидавӣ калиди `executive.alert.rule.{rule.code}`-ро мегирад ва
// `rule.code`-ро КОРБАР менависад. Яъне маҷмӯи калидҳо номаҳдуд аст ва луғати
// статикӣ онро дар бар гирифта наметавонад.
//
// `translate()` калиди ҳалнашударо ҲАМОН ТАВР бармегардонад — маҳз ҳамин
// ҷо матни техникии «executive.alert.rule.my_rule» ба экрани роҳбар мерасид
// (§127). Аз ин рӯ:
//   1. агар калид ҳал шавад — матни тарҷумашуда;
//   2. вагарна — номи ФАҲМОи `executive.alerts.untitled`.
// Коди қоида дар сутуни ҶУДОи «Қоида» мемонад: он шиносаи объект аст, на
// матни намоиш — ҳамон қоидае, ки бо коди портфел (`NORTH`) кор мекунад.

import type { ExecutiveAlert, ExecutiveInboxEntry } from "@buildhub/types";

export type Translate = (key: string) => string;

/** Матни намоиши огоҳинома; калиди ҳалнашуда -> номи фаҳмо (§127). */
export function alertTitle(t: Translate, alert: Pick<ExecutiveAlert, "title_key">): string {
  const key = alert.title_key;
  if (key === "") return t("executive.alerts.untitled");
  const text = t(key);
  return text === key ? t("executive.alerts.untitled") : text;
}

/**
 * Матни намоиши банди inbox.
 *
 * Ҳамон қоида, вале fallback ба навъи банд вобаста аст: хавф ва тасдиқ
 * калидҳои СОБИТ доранд (`executive.risk.item`,
 * `executive.inbox.approval.<DOC>`) ва онҳо ҳамеша ҳал мешаванд; танҳо
 * огоҳӣ метавонад калиди корбарсохта дошта бошад.
 */
export function inboxTitle(t: Translate, item: Pick<ExecutiveInboxEntry, "title_key">): string {
  const key = item.title_key;
  if (key === "") return t("executive.alerts.untitled");
  const text = t(key);
  return text === key ? t("executive.alerts.untitled") : text;
}

/**
 * Namespace-и нишонаи ДАРАҶА барои як банди inbox.
 *
 * Банди `risk` дар майдони `severity` СATҲи хавфро мефиристад
 * (`services_inbox._risk_item`: `"severity": risk.level`), на `AlertSeverity`.
 * Ҳарду `critical` доранд, вале «Бӯҳронии хавф» ва «Бӯҳронии огоҳинома» ду
 * луғати ҶУДО мебошанд ва набояд омехта шаванд.
 */
export function severityNamespace(kind: string): string {
  return kind === "risk" ? "executive.riskLevel" : "executive.alertSeverity";
}
