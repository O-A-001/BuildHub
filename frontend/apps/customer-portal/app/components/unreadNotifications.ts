"use client";

// Шумораи огоҳиномаҳои ХОНДАНАШУДА — анбори хурди беруни React.
//
// *** ЧАРО POLLING НЕСТ ***
// Кабинети харидор аз телефон ва аксаран аз интернети мобилӣ кушода мешавад.
// Пурсиши даврӣ (ҳар 30 сония) на танҳо трафик, балки батареяро низ масраф
// мекунад ва ба сервер бори доимии бемаъно медиҳад: огоҳиномаи нав ба таври
// миёна дар як ҳафта чанд маротиба меояд. Аз ин рӯ рақам ДУ бор нав мешавад —
// ҳангоми боркунии қабати ҳимояшуда ва ФАВРАН пас аз амали худи корбар
// («ҳамаро хондашуда кун», кушодани як огоҳинома).
//
// *** ЧАРО АНБОРИ БЕРУНӢ, НА CONTEXT ***
// Хонанда `layout.tsx` аст, вале навсозанда — саҳифаи `/notifications`, ки
// ФАРЗАНДи он аст. Бо context саҳифа маҷбур мешуд функсияи навсозиро тавассути
// провайдер бигирад ва ҳар саҳифаи нав ҳамон вобастагиро мегирифт. Анбори
// модул ҳамон корро бе печонидани дарахт мекунад ва дар тести компонентӣ
// саҳифа БЕ layout низ render мешавад.
//
// `useSyncExternalStore` истифода мешавад, зеро он ҳамон API-и `nextNavigation`
// -и harness аст ва дар React 18 бе tearing кор мекунад.

import { useSyncExternalStore } from "react";

/** `null` = «ҳанӯз намедонем» (нишона умуман нишон дода намешавад). */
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

/** Рақами навро мегузорад (аз `GET /portal/notifications/unread-count/`). */
export function setUnreadCount(value: number | null): void {
  const next = value === null ? null : Math.max(0, value);
  if (next === unread) return;
  unread = next;
  emit();
}

/**
 * Рақамро ба ҳолати ибтидоӣ бармегардонад.
 *
 * ЯГОНА ҷои истифода — `beforeEach`-и тестҳо: анбор модулист ва байни ду
 * тест зинда мемонад.
 */
export function resetUnreadCount(): void {
  unread = null;
  emit();
}

/** Шумораи ҷорӣ ё `null`, агар ҳанӯз хонда нашуда бошад. */
export function useUnreadCount(): number | null {
  return useSyncExternalStore(subscribe, readSnapshot, readServerSnapshot);
}
