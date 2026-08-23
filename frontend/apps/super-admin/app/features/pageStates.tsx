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
import Link from "next/link";
import {
  IconBack,
  IconChevronLeft,
  IconChevronRight,
  IconError,
  IconFilter,
  IconInbox,
} from "@buildhub/ui";
import type { PlatformErrorState } from "../errors";

export interface PlatformPageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Плейтҳо дар паҳлӯи унвон (масалан ҳолати ширкат). */
  badges?: React.ReactNode;
  /** Амалҳо — дар рост; ЯК тугмаи `primary` дар саҳифа. */
  actions?: React.ReactNode;
  /** Сатри мета (12px, хира) зери унвон. */
  meta?: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}

/**
 * Сарлавҳаи саҳифаи консол — ЯК `<h1>`, субтитр, амалҳо дар рост, хати 1px
 * дар поён.
 *
 * *** ЧАРО НА `PageHeader`-и `@buildhub/ui` ***
 * Он примитив палитраи РАВШАНИ мизи кориро бо CSS-и воридшаванда меорад
 * (`color: #15181c`), ки рӯи заминаи торики консол нахонда мешавад. Консол
 * қасдан торик аст (ниг. `globals.css`), пас сарлавҳа ин ҷо бо синфҳои худи
 * консол сохта мешавад — ҳамон зинанизом, ҳамон андозаҳо.
 */
export function PlatformPageHeader({
  title,
  subtitle,
  badges,
  actions,
  meta,
  backHref,
  backLabel,
}: PlatformPageHeaderProps): React.ReactElement {
  return (
    <header className="page-head">
      {backHref !== undefined && backLabel !== undefined ? (
        <Link href={backHref} className="page-back">
          <IconBack size={16} />
          {backLabel}
        </Link>
      ) : null}
      <div className="page-head-row">
        <div className="page-head-title">
          <h1>{title}</h1>
          {badges}
        </div>
        {actions !== undefined ? <div className="page-head-actions">{actions}</div> : null}
      </div>
      {subtitle !== undefined ? <p className="muted page-subtitle">{subtitle}</p> : null}
      {meta !== undefined ? <div className="page-meta">{meta}</div> : null}
    </header>
  );
}

export type PlatformTone = "neutral" | "info" | "success" | "warning" | "danger";

/**
 * Оҳанги плейти ҳолат аз рӯи коди сервер — ТАНҲО ранг; матн ҳамеша аз
 * `platformStatusLabel` меояд ва дар дохили плейт меистад (§28: ранг ҳеҷ гоҳ
 * ягона ҳомили маъно нест). Коди ношинос → `neutral`, ҳеҷ гоҳ crash.
 */
const STATUS_TONES: Readonly<Record<string, PlatformTone>> = {
  // ширкат
  pending: "warning",
  active: "success",
  suspended: "danger",
  archived: "neutral",
  // обуна
  trial: "info",
  past_due: "warning",
  grace_period: "warning",
  cancelled: "neutral",
  expired: "neutral",
  // ҳисобнома
  draft: "neutral",
  open: "info",
  paid: "success",
  void: "neutral",
  refunded: "warning",
  // пардохт
  succeeded: "success",
  failed: "danger",
  // аудит
  info: "info",
  warning: "warning",
  critical: "danger",
};

export function platformStatusTone(code: string | null | undefined): PlatformTone {
  if (!code) return "neutral";
  return STATUS_TONES[code] ?? "neutral";
}

export interface PlatformStatusPlateProps {
  /** Коди хом — танҳо барои интихоби ранг. */
  code: string | null | undefined;
  /** Матни тарҷумашуда — ҳамеша намоён. */
  children: React.ReactNode;
}

/** Плейти ҳолат — росткунҷаи радиуси 4, матн ҳатмист. */
export function PlatformStatusPlate({ code, children }: PlatformStatusPlateProps): React.ReactElement {
  return (
    <span className="plate" data-tone={platformStatusTone(code)}>
      {children}
    </span>
  );
}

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
export function PlatformErrorView({
  state,
  t,
}: PlatformErrorViewProps): React.ReactElement {
  const title = state.forbidden
    ? t("platform.errors.platform_access_denied")
    : state.notFound
      ? t("platform.errors.not_found")
      : t(state.key);

  return (
    <div className="error" role="alert">
      <p className="error-title">
        <IconError size={16} />
        {title}
      </p>
      {state.forbidden && state.requiredPermission !== "" ? (
        // Коди иҷозат ошкоро нишон дода мешавад: оператор онро ба маъмури
        // платформа мефиристад ва ӯ дақиқ медонад, кадом ҳақро додан лозим
        // аст. Бе он гуфтугӯ ба «ба ман дастрасӣ надодед» табдил меёфт.
        <p className="muted">
          <code className="tech-id">{state.requiredPermission}</code>
        </p>
      ) : null}
      {state.requestId !== "" ? (
        <p className="muted">
          {t("platform.common.requestId")}: <code className="tech-id">{state.requestId}</code>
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
export function PlatformEmptyView({
  filtered,
  t,
}: PlatformEmptyViewProps): React.ReactElement {
  return (
    <div className="empty-state" data-variant={filtered ? "noResults" : "empty"}>
      <span className="empty-mark" aria-hidden="true">
        {filtered ? <IconFilter size={22} /> : <IconInbox size={22} />}
      </span>
      <p className="empty-title">
        {t(filtered ? "platform.common.noResults" : "platform.common.empty")}
      </p>
      <p className="muted">
        {t(
          filtered
            ? "platform.common.noResultsHint"
            : "platform.common.emptyHint",
        )}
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
  /** `null` = сервер ҷавоб надод. Ниг. эзоҳи компонент. */
  count: number | null;
  pageSize: number;
  onGo: (target: number) => void;
  t: (key: string) => string;
}

/**
 * Саҳифабандии консол.
 *
 * *** ЧАРО `count` МЕТАВОНАД `null` БОШАД — ИН ҶО САҲИФА ДУРӮҒ МЕГУФТ ***
 *
 * Ҳар нӯҳ рӯйхати консол дар роҳи ХАТО `setCount(0)` мекарданд, ва ин рақам
 * рост ба экран мерафт. Дар QA-и §20 маҳз ҳамин ҳолат ба даст омад: дархости
 * рӯйхат `429` гирифт ва саҳифа ҳамзамон ду чиз мегуфт —
 *
 *     Хеле зиёд дархост; лутфан интизор шавед.
 *     Саҳифа 1 аз 1 · Ҳамагӣ: 0
 *
 * «0» ДАЪВОст, дар ҳоле ки ҳақиқат «намедонам» аст. Дар консоли платформа ин
 * махсусан гарон аст: «0 сессияи дастгирӣ» маънои «ҳеҷ кас ба ҳисоби муштарӣ
 * надаромадааст»-ро дорад, ва маҳз ҳамин саҳифа ҷои санҷиши он аст.
 *
 * Лоиҳа ин қоидаро аллакай дар ҷои дигар дорад: `client.notifications
 * .unreadCount()` ҳангоми ҷавоб надодани сервер `null` бармегардонад ва
 * зангӯла ҳеҷ рақам нишон намедиҳад. Ин ҷо ҳамон қоида татбиқ мешавад.
 *
 * Ҳангоми `null` тугмаҳо низ ғайрифаъол мемонанд: ба саҳифаи 2-и рӯйхате, ки
 * бор нашуд, гузаштан маъно надорад.
 */
export function PlatformPager({
  page,
  count,
  pageSize,
  onGo,
  t,
}: PlatformPagerProps): React.ReactElement {
  const unknown = count === null;
  const lastPage = unknown ? page : Math.max(1, Math.ceil(count / pageSize));
  return (
    <div className="pager">
      <button
        type="button"
        disabled={unknown || page <= 1}
        onClick={() => onGo(page - 1)}
      >
        <IconChevronLeft size={16} />
        {t("platform.common.previous")}
      </button>
      <span className="muted">
        {t("platform.common.page")} {page} {t("platform.common.of")}{" "}
        {unknown ? "—" : lastPage} · {t("platform.common.total")}:{" "}
        {unknown ? "—" : count}
      </span>
      <button
        type="button"
        disabled={unknown || page >= lastPage}
        onClick={() => onGo(page + 1)}
      >
        {t("platform.common.next")}
        <IconChevronRight size={16} />
      </button>
    </div>
  );
}
