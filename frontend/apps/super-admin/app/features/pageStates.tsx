"use client";

// Ҳолатҳои УМУМИИ саҳифаҳои консол (§9): хато, «дастрасӣ нест», «ёфт нашуд»
// ва саҳифабандӣ.
//
// *** ЧАРО ҲАМАИ ҲОЛАТҲО ЯК ҶО ***
// Ҳафт саҳифаи ин мавҷ ҳамон панҷ ҳолатро доранд. То он даме, ки ҳар саҳифа
// онҳоро худаш менавишт, се фарқи хомӯш пайдо шуд: дар як ҷо `request_id`
// чоп мешуд ва дар ҷои дигар не; дар як ҷо 403 ҳамчун хатои техникӣ дида
// мешуд; дар ҷои сеюм «натиҷа нест» ва «ҳанӯз бор мешавад» як хел менамуд.
// Компоненти муштарак ин фарқҳоро ғайриимкон мекунад.
//
// `t` ҳамчун проп меояд, на аз контекст: ҳамон қоидаи `formatBytes` —
// компонент дар тест бе провайдер render мешавад.

import React from "react";
import type { PlatformErrorState } from "../errors";

export interface PlatformErrorViewProps {
  state: PlatformErrorState;
  t: (key: string) => string;
}

/**
 * Хато дар ҳар шакли он.
 *
 * `role="alert"` ҳатмист: скринридер бояд паёмро БЕ фокус эълон кунад —
 * оператор дар лаҳзаи хато ҳанӯз дар майдони филтр меистад.
 */
export function PlatformErrorView({ state, t }: PlatformErrorViewProps): React.ReactElement {
  const title = state.forbidden
    ? t("platform.errors.platform_access_denied")
    : state.notFound
      ? t("platform.errors.not_found")
      : t(state.key);

  return (
    <div className="error" role="alert">
      <p>{title}</p>
      {state.forbidden && state.requiredPermission !== "" ? (
        // Коди иҷозат ошкоро нишон дода мешавад: оператор онро ба маъмури
        // платформа мефиристад ва ӯ дақиқ медонад, кадом ҳақро додан лозим
        // аст. Бе он гуфтугӯ ба «ба ман дастрасӣ надодед» табдил меёфт.
        <p className="muted">{state.requiredPermission}</p>
      ) : null}
      {state.requestId !== "" ? (
        <p className="muted">
          {t("platform.common.requestId")}: {state.requestId}
        </p>
      ) : null}
    </div>
  );
}

export interface PlatformPagerProps {
  page: number;
  count: number;
  pageSize: number;
  onGo: (target: number) => void;
  t: (key: string) => string;
}

export function PlatformPager({
  page,
  count,
  pageSize,
  onGo,
  t,
}: PlatformPagerProps): React.ReactElement {
  const lastPage = Math.max(1, Math.ceil(count / pageSize));
  return (
    <div className="pager">
      <button type="button" disabled={page <= 1} onClick={() => onGo(page - 1)}>
        {t("platform.common.previous")}
      </button>
      <span className="muted">
        {t("platform.common.page")} {page} {t("platform.common.of")} {lastPage} ·{" "}
        {t("platform.common.total")}: {count}
      </span>
      <button type="button" disabled={page >= lastPage} onClick={() => onGo(page + 1)}>
        {t("platform.common.next")}
      </button>
    </div>
  );
}
