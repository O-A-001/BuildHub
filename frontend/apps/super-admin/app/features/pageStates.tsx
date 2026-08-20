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

export interface PlatformEmptyViewProps {
  /**
   * Оё ҳоло ақаллан ЯК филтр фаъол аст.
   *
   * Ин на «зебоӣ», балки ду ҳолати комилан ҷудо мебошанд ва оператор аз рӯи
   * онҳо қарори МУХОЛИФ мегирад: «маълумот нест» маънои «ин ҷо ҳанӯз ҳеҷ чиз
   * рӯй надод»-ро дорад ва кор ин ҷо тамом мешавад, «филтр ҳамаро бурид»
   * бошад маънои «маълумот ҲАСТ, шумо онро пинҳон кардед»-ро дорад ва кор
   * маҳз аз тоза кардани филтр давом мекунад. То ин мавҷ ҳарду як матн
   * («Ҳоло ягон сабт нест») мегирифтанд ва дар таҳқиқи ҳодиса ин ба хулосаи
   * «рӯйдод сабт нашуд» мебурд, дар ҳоле ки рӯйдод буд.
   */
  filtered: boolean;
  t: (key: string) => string;
}

/**
 * Ҳолати «рӯйхат холист» бо фарқи ОШКОРИ ду сабаб.
 *
 * Калидҳои `platform.common.emptyHint`/`noResultsHint` дар луғат аз аввал
 * буданд ва ҲЕҶ ҶО истифода намешуданд — ин компонент маҳз онҳоро ба кор
 * меандозад.
 */
export function PlatformEmptyView({ filtered, t }: PlatformEmptyViewProps): React.ReactElement {
  return (
    <div>
      <p className="muted">{t(filtered ? "platform.common.noResults" : "platform.common.empty")}</p>
      <p className="muted">
        {t(filtered ? "platform.common.noResultsHint" : "platform.common.emptyHint")}
      </p>
    </div>
  );
}

export interface PlatformTechnicalIdProps {
  value: string | null | undefined;
  /** Матни «ин идентификатори техникист» — аз луғат меояд. */
  label: string;
}

/**
 * Идентификатори техникӣ, ки ба НОМ табдил дода НАМЕШАВАД.
 *
 * *** ЧАРО ПУРРА, НА БУРИДА ***
 * `shortId()` «414d0c50…» медод. Он ҳам ном НЕСТ, ҳам ҳамчун идентификатор
 * бефоида аст: оператор наметавонад онро ба формаи дигар нусхабардорӣ кунад ва
 * маҷбур мешавад қиматро аз DevTools ё аз `title`-и hover бигирад — дар
 * телефон `title` умуман вуҷуд надорад. Агар қимат ба ном табдил дода
 * НАШАВАД, ягона шакли фоиданоки он ПУРРА будани он аст.
 *
 * `<code>` ва `aria-label` ошкоро мегӯянд, ки ин рамзи МОШИНӢ аст — маҳз
 * ҳамон истиснои «UUID-и қасдан техникӣ».
 */
export function PlatformTechnicalId({
  value,
  label,
}: PlatformTechnicalIdProps): React.ReactElement {
  if (value === null || value === undefined || value.trim() === "") {
    return <span>—</span>;
  }
  return (
    <code className="tech-id" aria-label={`${label}: ${value}`}>
      {value}
    </code>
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
