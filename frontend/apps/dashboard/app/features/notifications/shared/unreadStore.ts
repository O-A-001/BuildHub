"use client";

// Шумораи огоҳиномаҳои ХОНДАНАШУДА — анбори хурди беруни React.
//
// *** ЧАРО АНБОРИ МОДУЛ, НА CONTEXT ***
// Хонанда `(protected)/layout.tsx` аст, вале навсозанда — саҳифаи
// `/notifications`, ки ФАРЗАНДи он аст. Бо context саҳифа маҷбур мешуд
// функсияи навсозиро тавассути провайдер бигирад ва ҳар саҳифаи нав ҳамон
// вобастагиро мегирифт. Анбори модул ҳамон корро бе печонидани дарахт мекунад
// ва дар тести компонентӣ саҳифа БЕ layout низ render мешавад.
//
// `useSyncExternalStore` истифода мешавад: он дар React 18 бе tearing кор
// мекунад ва snapshot-и сервер (SSR) -ро ошкоро талаб мекунад.
//
// *** ЧАРО `null` ВА `0` ДУ МАЪНОИ ТАМОМАН ГУНОГУН ДОРАНД ***
// `0` = «сервер гуфт: ҳеҷ хабари нохонда нест».
// `null` = «мо НАМЕДОНЕМ» — маҳз ҳолати ҲОЗИРАи ин лоиҳа: сарҳади рӯйхат
// филтри `status`-ро намехонад, бинобар ин `count`-и он шумораи ҲАМАИ сатрҳост.
// Нишони «12» дар ҳолате, ки 2 хабар нохонда аст, дурӯғи хомӯш мебуд. Бо `null`
// зангӯла ҳеҷ рақам НАМЕНАВИСАД ва `title`-и он сабабро ошкоро мегӯяд.
//
// *** ШУМОРИШИ МАҲАЛЛӢ МАНЪ АСТ ***
// Ҳеҷ даъваткунанда рақамро аз дарозии массиви сатрҳо намесозад: рӯйхат
// саҳифабандӣ шудааст ва чунин рақам танҳо саҳифаи аввалро мешумурд (§42).
// Ягона манбаи қимат — `client.notifications.unreadCount()`.

import { useSyncExternalStore } from "react";

/** `null` = «ҳанӯз намедонем» (рақам умуман нишон дода намешавад). */
let unread: number | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readSnapshot(): number | null {
  return unread;
}

/** Дар сервер рақам вуҷуд надорад — SSR ҳамеша `null` мебинад. */
function readServerSnapshot(): number | null {
  return null;
}

/**
 * Рақами навро мегузорад.
 *
 * Ягона даъваткунандаи иҷозатдодашуда — коде, ки натиҷаи
 * `client.notifications.unreadCount()`-ро мегирад. Қимати манфӣ ба сифр бурда
 * мешавад: сервер онро ҳеҷ гоҳ намедиҳад, вале рақами манфӣ дар нишона
 * бемаънист.
 */
export function setUnreadCount(value: number | null): void {
  const next = value === null ? null : Math.max(0, value);
  if (next === unread) return;
  unread = next;
  emit();
}

/**
 * Рақамро ба ҳолати ибтидоӣ бармегардонад.
 *
 * ЯГОНА ҷои истифода — `beforeEach`-и тестҳо: анбор модулист ва байни ду тест
 * зинда мемонад.
 */
export function resetUnreadCount(): void {
  unread = null;
  emit();
}

/** Шумораи ҷорӣ ё `null`, агар ҳанӯз хонда нашуда бошад. */
export function useUnreadCount(): number | null {
  return useSyncExternalStore(subscribe, readSnapshot, readServerSnapshot);
}
