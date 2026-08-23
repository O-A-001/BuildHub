"use client";

// Ду ИНТИХОБКУНАНДАИ реестр: доираҳои калид (12) ва рӯйдодҳои webhook (136).
//
// *** ЧАРО ОНҲО ДУ КОМПОНЕНТИ ҶУДОАНД, НА ЯКЕ БО PROP ***
// Вазифаи корбар ТАМОМАН фарқ мекунад. 12 доира як рӯйхати кӯтоҳанд, ки одам
// онҳоро ЯК-ЯК мехонад ва қарори БЕХАТАРӢ мегирад — он ҷо тавсифи ҳар банд ва
// тамғаи `write` муҳимтарин чиз аст. 136 рӯйдод рӯйхати НАВИГАТСИЯӢ мебошад:
// касе онро сатр ба сатр намехонад, ва он ҷо ҷустуҷӯ, гурӯҳбандӣ аз рӯи домен
// ва «интихоби ҳамаи домен» муҳиманд. Як компоненти умумӣ ҳарду вазифаро бад
// иҷро мекард.
//
// *** ЧАРО ҲАР ДУ АЗ СЕРВЕР МЕОЯНД ***
// Каталог аз `GET /scopes/` ва `GET /events/` меояд, на аз собити мизоҷ:
// реестри backend метавонад аз мизоҷи насбшуда пеш равад ва рӯйхати сахти
// клиент рӯйдоди навро пинҳон мекард. Собитҳои `@buildhub/types` танҳо барои
// тест ва тартибанд.

import { useId, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { IntegrationScopeDefinition, WebhookEventDefinition } from "@buildhub/types";
import { Button } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import { INTEGRATION_NAMESPACES, scopeDescriptionKey, scopeNameKey, eventNameKey } from "./constants";
import { IntegrationBadge } from "./primitives";
import { checkboxStyle, integrationColors, monoStyle, useIntegrationStyles } from "./styles";

// =============================================================================
// 1. Доираҳои калид
// =============================================================================

export interface ScopePickerProps {
  scopes: readonly IntegrationScopeDefinition[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  error?: string;
  style?: CSSProperties;
}

/**
 * Интихоби доираҳо бо гурӯҳбандӣ аз рӯи МОДУЛ.
 *
 * Тартиби модулҳо аз ХУДИ ҷавоби сервер меояд (`API_SCOPES` тартиби маънодор
 * дорад: аввал доменҳои кории мизоҷ, дар охир идораи webhook). Тартиби алифбоӣ
 * онро вайрон мекард.
 */
export function ScopePicker({
  scopes,
  selected,
  onChange,
  disabled = false,
  error,
  style,
}: ScopePickerProps) {
  const { t } = useLocale();
  const generatedId = useId();
  useIntegrationStyles();

  const chosen = useMemo(() => new Set(selected), [selected]);

  // Гурӯҳбандӣ бо нигоҳ доштани тартиби ҷавоб.
  const groups = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, IntegrationScopeDefinition[]>();
    for (const scope of scopes) {
      // Тағйирёбанда `moduleCode` ном дорад, на `module`: қоидаи
      // `@next/next/no-assign-module-variable` номи `module`-ро дар доираи
      // модул манъ мекунад (он бо CommonJS-и bundler бархӯрд мекунад).
      const moduleCode = scope.module;
      if (!map.has(moduleCode)) {
        map.set(moduleCode, []);
        order.push(moduleCode);
      }
      map.get(moduleCode)?.push(scope);
    }
    return order.map((module) => ({ module, items: map.get(module) ?? [] }));
  }, [scopes]);

  const toggle = (code: string) => {
    const next = new Set(chosen);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    // Тартиби РЕЕСТР нигоҳ дошта мешавад, на тартиби клик: backend низ ҳамин
    // корро мекунад (`validate_scopes`) ва диффи танзимот бояд устувор бошад.
    onChange(scopes.filter((scope) => next.has(scope.code)).map((scope) => scope.code));
  };

  /**
   * Оё ин доираро корбари ҷорӣ дода метавонад.
   *
   * `grantable` майдони НАВИ §W2-C аст. Мизоҷи кӯҳна метавонад ҷавоби бе он
   * бигирад (масалан кэши proxy), бинобар ин `undefined` ҳамчун «мумкин»
   * хонда мешавад: fail-OPEN дар ҚАБАТИ НАМОИШ дуруст аст — дарвозаи ҳақиқӣ
   * дар backend аст (`guard_scope_privileges`) ва он ҳамоно `422` медиҳад.
   * Fail-closed бошад пас аз ҳар нашри backend нисфи доираҳоро бе сабаб
   * мебаст.
   */
  const canGrant = (scope: IntegrationScopeDefinition): boolean => scope.grantable !== false;

  const hasWrite = scopes.some((scope) => scope.write && chosen.has(scope.code));

  return (
    <fieldset
      data-testid="bhin-scope-picker"
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0, ...style }}
    >
      <legend style={{ fontSize: 13, fontWeight: 600, padding: 0 }}>
        {t("integrations.apiKeys.scopesTitle")}
      </legend>
      <p className="muted" style={{ margin: "4px 0 8px", fontSize: 12 }}>
        {t("integrations.apiKeys.scopesHint")}
      </p>

      <div className="bhin-scroll stack" style={{ gap: 12 }}>
        {groups.map((group) => {
          const moduleKey = `${INTEGRATION_NAMESPACES.scopeModule}.${group.module}`;
          const moduleName = t(moduleKey);
          return (
            <div key={group.module} className="stack" style={{ gap: 6 }} data-module={group.module}>
              <span
                style={{ fontSize: 12, fontWeight: 700, color: integrationColors.textMuted }}
              >
                {moduleName === moduleKey ? group.module : moduleName}
              </span>
              {group.items.map((scope) => {
                const inputId = `bhin-scope-${generatedId}-${scope.code}`;
                const nameKey = scopeNameKey(scope.code);
                const name = t(nameKey);
                const descriptionKey = scopeDescriptionKey(scope.code);
                const description = t(descriptionKey);
                const grantable = canGrant(scope);
                const missing = scope.missing_permissions ?? [];
                return (
                  <label
                    key={scope.code}
                    htmlFor={inputId}
                    data-scope={scope.code}
                    data-write={scope.write ? "true" : "false"}
                    data-grantable={grantable ? "true" : "false"}
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "flex-start",
                      // §28: хокистарӣ ягона аломат НЕСТ — банд тамғаи матнии
                      // «Барои шумо дастнорас» ва рӯйхати иҷозатҳо низ дорад.
                      opacity: grantable ? 1 : 0.6,
                    }}
                  >
                    <input
                      id={inputId}
                      type="checkbox"
                      checked={chosen.has(scope.code)}
                      // Доираи додашаванда набуда УМУМАН интихоб намешавад:
                      // вагарна корбар тамоми формаро пур мекард ва танҳо
                      // баъд `422 api_scope_unknown`-и backend-ро мегирифт.
                      disabled={disabled || !grantable}
                      onChange={() => toggle(scope.code)}
                      style={checkboxStyle}
                    />
                    <span className="stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>
                          {name === nameKey ? scope.code : name}
                        </span>
                        {/* §28: `write` тамғаи МАТНӢ дорад, на танҳо ранг. */}
                        {scope.write ? (
                          <IntegrationBadge
                            label={t("integrations.apiKeys.writeBadge")}
                            namespace={INTEGRATION_NAMESPACES.scopeModule}
                            tone="warning"
                            withDot={false}
                          />
                        ) : null}
                        {grantable ? null : (
                          <IntegrationBadge
                            label={t("integrations.apiKeys.notGrantable")}
                            namespace={INTEGRATION_NAMESPACES.scopeModule}
                            tone="neutral"
                            withDot={false}
                          />
                        )}
                      </span>
                      <span className="muted" style={{ fontSize: 12 }}>
                        {description === descriptionKey ? "" : description}
                      </span>
                      {/*
                        Сабаби ДАҚИҚ, на «дастрасӣ манъ»-и беном: бе номи
                        иҷозат корбар маҷбур мешуд ҳамаашро аз маъмур пурсад.
                      */}
                      {grantable || missing.length === 0 ? null : (
                        <span
                          data-missing={scope.code}
                          style={{ fontSize: 12, color: integrationColors.danger }}
                        >
                          {t("integrations.apiKeys.missingPermissions")}:{" "}
                          <code style={monoStyle}>{missing.join(", ")}</code>
                        </span>
                      )}
                      <span style={{ ...monoStyle, color: integrationColors.textMuted }}>
                        {scope.code}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          );
        })}
      </div>

      <p style={{ margin: "8px 0 0", fontSize: 12 }}>
        {t("integrations.apiKeys.selectedScopes")}: <strong>{selected.length}</strong>
      </p>

      {scopes.some((scope) => !canGrant(scope)) ? (
        <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
          {t("integrations.apiKeys.notGrantableHint")}
        </p>
      ) : null}

      {hasWrite ? (
        <p style={{ margin: "4px 0 0", fontSize: 12, fontWeight: 600, color: integrationColors.danger }}>
          {t("integrations.apiKeys.writeWarning")}
        </p>
      ) : null}

      {error ? (
        <p role="alert" style={{ margin: "4px 0 0", fontSize: 12, color: integrationColors.danger }}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

// =============================================================================
// 2. Рӯйдодҳои webhook (136)
// =============================================================================

export interface EventPickerProps {
  events: readonly WebhookEventDefinition[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  error?: string;
  style?: CSSProperties;
}

/**
 * Интихоби обуна аз каталоги 136 рӯйдод.
 *
 * Се чиз ин рӯйхатро истифодашаванда мекунад ва ҳар се ҲАТМӢ мебошанд:
 *
 *   1. **ҷустуҷӯ** — аз рӯи НОМ ва аз рӯи КОД. Танҳо аз рӯи ном кофӣ нест:
 *      интегратсиякунанда коди дақиқро аз ҳуҷҷат мегирад ва маҳз онро меҷӯяд;
 *   2. **гурӯҳбандӣ аз рӯи домен** бо тартиби сервер — 136 сатри ҳамвор
 *      интихобнашаванда буд;
 *   3. **интихоби ҳамаи домен** — кейси аз ҳама зуд-зуд: «ҳамаи рӯйдодҳои
 *      молия ба системаи муҳосибӣ».
 *
 * Ҷустуҷӯ БАРОИ НАМОИШ филтр мекунад, вале интихобро тағйир НАМЕДИҲАД:
 * рӯйдоди берун аз натиҷаи ҷустуҷӯ интихобшуда мемонад. Дар акси ҳол як
 * ҳарфи тасодуфӣ дар майдони ҷустуҷӯ обунаро нест мекард.
 */
export function EventPicker({
  events,
  selected,
  onChange,
  disabled = false,
  error,
  style,
}: EventPickerProps) {
  const { t } = useLocale();
  const generatedId = useId();
  useIntegrationStyles();

  const [query, setQuery] = useState("");
  const searchId = `bhin-event-search-${generatedId}`;

  const chosen = useMemo(() => new Set(selected), [selected]);

  const named = useMemo(
    () =>
      events.map((event) => {
        const key = eventNameKey(event.code);
        const label = t(key);
        return { event, label: label === key ? event.code : label };
      }),
    [events, t]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (needle === "") return named;
    return named.filter(
      (item) =>
        item.event.code.toLowerCase().includes(needle) ||
        item.label.toLowerCase().includes(needle)
    );
  }, [named, query]);

  // Гурӯҳбандӣ бо нигоҳ доштани тартиби ҶАВОБИ сервер (`EVENT_DOMAINS`).
  const groups = useMemo(() => {
    const order: string[] = [];
    const map = new Map<string, typeof filtered>();
    for (const item of filtered) {
      const domain = item.event.domain;
      if (!map.has(domain)) {
        map.set(domain, []);
        order.push(domain);
      }
      map.get(domain)?.push(item);
    }
    return order.map((domain) => ({ domain, items: map.get(domain) ?? [] }));
  }, [filtered]);

  const emit = (next: Set<string>) => {
    // Тартиби КАТАЛОГ нигоҳ дошта мешавад — диффи танзимот устувор мемонад.
    onChange(events.filter((event) => next.has(event.code)).map((event) => event.code));
  };

  const toggle = (code: string) => {
    const next = new Set(chosen);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    emit(next);
  };

  const setDomain = (domain: string, on: boolean) => {
    const next = new Set(chosen);
    for (const event of events) {
      if (event.domain !== domain) continue;
      if (on) next.add(event.code);
      else next.delete(event.code);
    }
    emit(next);
  };

  const selectAll = () => emit(new Set(events.map((event) => event.code)));
  const clearAll = () => onChange([]);

  return (
    <fieldset
      data-testid="bhin-event-picker"
      style={{ border: 0, margin: 0, padding: 0, minWidth: 0, ...style }}
    >
      <legend style={{ fontSize: 13, fontWeight: 600, padding: 0 }}>
        {t("integrations.webhooks.eventPicker")}
      </legend>

      <div className="stack" style={{ gap: 6, margin: "6px 0 8px" }}>
        <label htmlFor={searchId} style={{ fontSize: 12, fontWeight: 600 }}>
          {t("integrations.webhooks.eventSearch")}
        </label>
        <input
          id={searchId}
          type="search"
          value={query}
          disabled={disabled}
          autoComplete="off"
          placeholder={t("integrations.webhooks.eventSearchHint")}
          onChange={(event) => setQuery(event.target.value)}
          style={{ width: "100%" }}
        />
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <Button
            variant="secondary"
            size="sm"
            className="bhin-focusable"
            disabled={disabled}
            onClick={selectAll}
          >
            {t("integrations.webhooks.eventSelectAll")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="bhin-focusable"
            disabled={disabled}
            onClick={clearAll}
          >
            {t("integrations.webhooks.eventClearAll")}
          </Button>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {t("integrations.webhooks.eventNoResults")}
        </p>
      ) : (
        <div className="bhin-scroll stack" style={{ gap: 14 }}>
          {groups.map((group) => {
            const domainKey = `${INTEGRATION_NAMESPACES.eventDomain}.${group.domain}`;
            const domainName = t(domainKey);
            // «Ҳамаи домен» ба ҲАМАИ рӯйдодҳои домен таъсир мекунад, на танҳо
            // ба онҳое, ки ҳозир дар натиҷаи ҷустуҷӯ дида мешаванд — вагарна
            // тугма вобаста ба матни майдон коре дигар мекард.
            const domainCodes = events.filter((event) => event.domain === group.domain);
            const allSelected =
              domainCodes.length > 0 && domainCodes.every((event) => chosen.has(event.code));
            return (
              <div key={group.domain} className="stack" style={{ gap: 6 }} data-domain={group.domain}>
                <div className="row" style={{ gap: 8, justifyContent: "space-between" }}>
                  <span
                    style={{ fontSize: 12, fontWeight: 700, color: integrationColors.textMuted }}
                  >
                    {domainName === domainKey ? group.domain : domainName}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="bhin-focusable"
                    disabled={disabled}
                    data-domain-toggle={group.domain}
                    aria-pressed={allSelected}
                    onClick={() => setDomain(group.domain, !allSelected)}
                  >
                    {allSelected
                      ? t("integrations.webhooks.eventClearDomain")
                      : t("integrations.webhooks.eventSelectDomain")}
                  </Button>
                </div>

                {group.items.map((item) => {
                  const inputId = `bhin-event-${generatedId}-${item.event.code}`;
                  return (
                    <label
                      key={item.event.code}
                      htmlFor={inputId}
                      data-event={item.event.code}
                      style={{ display: "flex", gap: 8, alignItems: "flex-start" }}
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={chosen.has(item.event.code)}
                        disabled={disabled}
                        onChange={() => toggle(item.event.code)}
                        style={checkboxStyle}
                      />
                      <span className="stack" style={{ gap: 1, minWidth: 0 }}>
                        <span style={{ fontSize: 13 }}>{item.label}</span>
                        <span style={{ ...monoStyle, color: integrationColors.textMuted }}>
                          {item.event.code}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      <p style={{ margin: "8px 0 0", fontSize: 12 }}>
        {t("integrations.webhooks.eventSelected")}: <strong data-testid="bhin-event-count">{selected.length}</strong>{" "}
        {t("integrations.common.of")} {events.length}
      </p>

      {error ? (
        <p role="alert" style={{ margin: "4px 0 0", fontSize: 12, color: integrationColors.danger }}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
