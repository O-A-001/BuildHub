"use client";

// Интихоби ҷойгиршавии сохтмон (`ConstructionLocation`).
//
// *** ЧАРО КОМПОНЕНТ МАЪЛУМОТРО ХУДАШ НАМЕГИРАД ***
// Дар CRM `CrmReferencePicker` худаш дархост мефиристад. Ин ҷо қасдан НЕ:
// қабати муштарак набояд ба API-и домене вобаста бошад, ки ҳанӯз шакли ниҳоӣ
// надорад. Саҳифа рӯйхатро мегирад ва ҳамчун `options` медиҳад — ҳамон қоидаи
// «компоненти презентатсионӣ ҳеҷ дархост намефиристад». Ин ҳамчунин маънои
// онро дорад, ки ҳамин як picker дар ҳама домен (вазифа, нуқс, санҷиш,
// ҳисоботи рӯзона) бе тағйир кор мекунад.
//
// *** ДЕГРАДАТСИЯИ БОЭЪТИМОД (дарси `CrmReferencePicker`) ***
// Рӯйхати ҷойгиршавӣ иҷозати ҷудогона талаб мекунад. Устои корхона метавонад
// `construction.task.update` дошта бошад, вале рӯйхати ҷойгиршавиро дида
// натавонад — ва он гоҳ дархост 403 медиҳад. ДУ роҳи нодуруст ҳаст:
//   * саҳифаро шикастан — корбар вазифаро таҳрир карда наметавонад;
//   * майдонро пинҳон кардан — таъини ҷойгиршавӣ умуман имконнопазир мешавад.
// РОҲИ ДУРУСТ: `loadFailed` -> майдони матнии идентификатор бо тавзеҳи ошкоро.
// Дар ҳарду ҳолат ҲАМОН қимат ба сервер меравад, ва қарори ниҳоӣ
// (`construction_location_invalid`) дар сервер мемонад.
//
// *** ФИЛТРИ НАВЪ ***
// Дар як лоиҳа садҳо ҷойгиршавӣ мешавад (ҳар воҳид як сатр). `<select>`-и
// ягона бо 500 вариант бекор аст, бинобар ин филтри `kind` ҳаст ва он ЯК
// `<select>`-и алоҳида мебошад — на «гурӯҳбандии оптгруп», зеро гурӯҳ рӯйхатро
// кӯтоҳ намекунад.

import { useId, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { CONSTRUCTION_LOCATION_ZONES } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import type { ConstructionLocationOption } from "../contracts";
import { ConstructionField, controlStyle } from "./primitives";

/**
 * Он чи бе иерархияи иловагӣ сохта мешавад.
 *
 * *** ЧАРО МАҲЗ ИНҲО — ЧЕНКУНӢ, НА ТАХМИН ***
 * Кӯшиши аввал `["building", "zone", "other"]` буд ва ҳар се хато баромад,
 * ва сарҳад инро ошкоро гуфт:
 *   building → 422 `construction_location_invalid` (ID-и бино лозим);
 *   zone     → 422 `zone_required` (қимати минтақа лозим);
 *   other    → 400 `invalid_choice` — чунин навъ УМУМАН вуҷуд надорад
 *              (label-и он калиди хоми `construction.locationKind.other`-ро
 *              нишон медод — аломати равшани навъи сохта).
 *
 * `CONSTRUCTION_LOCATION_KINDS` ҳафт қимат дорад ва аз онҳо танҳо `project`
 * бо як `project` кифоя аст. `zone` кор мекунад, вале ҳатман бо яке аз
 * `CONSTRUCTION_LOCATION_ZONES`. Ҳамин ду роҳ ин ҷо пешниҳод мешаванд —
 * иерархияи бино/ошёна/воҳид экрани худро мехоҳад ва ин ҷо ҷой надорад.
 */
const CREATE_CHOICES = [
  { value: "project", kind: "project" as const, zone: "" as const },
  ...CONSTRUCTION_LOCATION_ZONES.map((zone) => ({ value: `zone:${zone}`, kind: "zone" as const, zone })),
];

export interface ConstructionLocationPickerProps {
  /** `id`-и унсури воридот — `label` ба он мебандад. */
  id?: string;
  label?: string;
  /** ID-и ҷойгиршавии интихобшуда; сатри холӣ = интихоб нашуд. */
  value: string;
  onChange: (value: string) => void;
  /** Рӯйхати вариантҳо (аз `locationOption(row)`-и `contracts.ts`). */
  options: readonly ConstructionLocationOption[];
  /** Рӯйхат бор шуда истодааст. */
  loading?: boolean;
  /**
   * Рӯйхат бор НАШУД (аксаран 403).
   *
   * Ин маънои «интихоб имконнопазир»-ро надорад — танҳо «ман номҳоро нишон
   * дода наметавонам».
   */
  loadFailed?: boolean;
  /** Филтри навъро нишон додан. */
  showKindFilter?: boolean;
  hint?: string;
  /** Хатои сервер барои ҳамин майдон (`fieldErrors["location"]`). */
  error?: string | undefined;
  required?: boolean;
  disabled?: boolean;
  /**
   * Сохтани ҷойгиршавии НАВ маҳз аз ҳамин ҷо.
   *
   * *** ЧАРО ИН ЛОЗИМ ШУД ***
   * `ConstructionDefect.location` FK-и ҲАТМӢ аст (бе `null=True`), ва формаи
   * нуқс submit-ро то интихоби ҷойгиршавӣ мебандад. Дар ширкати НАВ бошад
   * ҳеҷ ҷойгиршавӣ вуҷуд надорад ва — то ин тағйир — ҳеҷ экране онро НАМЕСОХТ:
   * `POST /construction/locations/` дар API-и мизоҷ буд, вале ҳеҷ ҷои UI онро
   * даъват намекард (`ConstructionLocationPicker` танҳо мехонд, иерархияи бино
   * бошад Блок/Даромадгоҳ/Ошёна месозад — на `ConstructionLocation`).
   *
   * Натиҷаи ченшуда дар браузери зинда: рӯйхат танҳо «Ҳеҷ» дошт ва тугмаи
   * «Сохтан»-и нуқс абадӣ хомӯш мемонд — ширкати нав нуқс сабт карда
   * НАМЕТАВОНИСТ.
   *
   * Ин ҷо экрани нав сохта НАМЕШАВАД: як сатри «илова» дар назди худи интихоб
   * кофист, ва `locations.create` аллакай идемпотент аст (ҳамон занҷир сатри
   * мавҷударо бармегардонад, на дубликат).
   */
  onCreate?: (choice: { kind: "project" | "zone"; zone: string }) => Promise<void>;
  /** Сохтан дар ҷараён аст. */
  creating?: boolean;
  /** Локатори устувори тест — ҲАР ДУ шохаи render онро мегиранд. */
  testId?: string;
  style?: CSSProperties;
}

export function ConstructionLocationPicker({
  id,
  label,
  value,
  onChange,
  options,
  loading = false,
  loadFailed = false,
  showKindFilter = true,
  hint,
  onCreate,
  creating = false,
  error,
  required = false,
  disabled = false,
  testId = "construction-location-picker",
  style,
}: ConstructionLocationPickerProps) {
  const { t } = useLocale();
  const generatedId = useId();
  const fieldId = id ?? `construction-location-${generatedId}`;
  const kindId = `${fieldId}-kind`;

  const [kind, setKind] = useState("");
  /** Навъи ҷойгиршавии НАВ — ҷудо аз филтри намоиш. */
  const [newChoice, setNewChoice] = useState("project");

  /** Навъҳое, ки ВОҚЕАН дар рӯйхат ҳастанд — на тамоми enum. */
  const kinds = useMemo(() => {
    const seen: string[] = [];
    for (const option of options) {
      if (option.kind !== "" && !seen.includes(option.kind)) seen.push(option.kind);
    }
    return seen;
  }, [options]);

  const visible = useMemo(
    () => (kind === "" ? options : options.filter((option) => option.kind === kind)),
    [kind, options]
  );

  /**
   * Қимати интихобшуда метавонад берун аз филтр афтад (масалан корбар навъро
   * иваз кард). Онро ба рӯйхат БАРМЕГАРДОНЕМ, вагарна `<select>` худсарона ба
   * варианти аввал мепарид ва интихоби корбар ХОМӮШОНА иваз мешуд.
   */
  const selected = options.find((option) => option.id === value) ?? null;
  const list =
    selected !== null && !visible.some((option) => option.id === selected.id)
      ? [selected, ...visible]
      : visible;

  const helper = loadFailed
    ? [hint, t("construction.location.manualHint")].filter(Boolean).join(" ")
    : hint;

  return (
    <div className="stack" style={{ gap: 8, minWidth: 0, ...style }}>
      {showKindFilter && !loadFailed && kinds.length > 1 ? (
        <ConstructionField label={t("construction.location.kind")} htmlFor={kindId}>
          {({ describedBy }) => (
            <select
              id={kindId}
              value={kind}
              disabled={disabled || loading}
              aria-describedby={describedBy}
              onChange={(event) => setKind(event.target.value)}
              style={controlStyle(false)}
            >
              <option value="">{t("construction.common.all")}</option>
              {kinds.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {t(`construction.locationKind.${candidate}`)}
                </option>
              ))}
            </select>
          )}
        </ConstructionField>
      ) : null}

      <ConstructionField
        label={label ?? t("construction.location.label")}
        htmlFor={fieldId}
        hint={helper}
        error={error}
        required={required}
      >
        {({ describedBy, invalid, required: needed }) =>
          loadFailed ? (
            <input
              id={fieldId}
              data-testid={testId}
              type="text"
              className="bhc-focusable"
              value={value}
              disabled={disabled}
              inputMode="text"
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
              aria-invalid={invalid ? true : undefined}
              onChange={(event) => onChange(event.target.value)}
              style={controlStyle(invalid)}
            />
          ) : (
            <select
              id={fieldId}
              data-testid={testId}
              className="bhc-focusable"
              value={value}
              disabled={disabled || loading}
              aria-describedby={describedBy}
              aria-required={needed ? true : undefined}
              aria-invalid={invalid ? true : undefined}
              onChange={(event) => onChange(event.target.value)}
              style={controlStyle(invalid)}
            >
              <option value="">
                {loading ? t("construction.common.loading") : t("construction.common.none")}
              </option>
              {list.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          )
        }
      </ConstructionField>

      {onCreate !== undefined && !loadFailed ? (
        <div className="row" style={{ gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <ConstructionField
            label={t("construction.location.addKind")}
            htmlFor={`${fieldId}-new-kind`}
            style={{ minWidth: 200 }}
          >
            {({ describedBy }) => (
              <select
                id={`${fieldId}-new-kind`}
                data-testid={`${testId}-new-kind`}
                className="bhc-focusable"
                value={newChoice}
                disabled={disabled || creating}
                aria-describedby={describedBy}
                onChange={(event) => setNewChoice(event.target.value)}
                style={controlStyle(false)}
              >
                {CREATE_CHOICES.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.zone === ""
                      ? t(`construction.locationKind.${choice.kind}`)
                      : t(`construction.locationZone.${choice.zone}`)}
                  </option>
                ))}
              </select>
            )}
          </ConstructionField>
          <button
            type="button"
            className="bhc-focusable"
            data-testid={`${testId}-add`}
            disabled={disabled || creating}
            onClick={() => {
              const choice = CREATE_CHOICES.find((item) => item.value === newChoice);
              if (choice !== undefined) void onCreate({ kind: choice.kind, zone: choice.zone });
            }}
            style={{ padding: "8px 14px", borderRadius: 8, cursor: "pointer" }}
          >
            {creating ? t("construction.common.saving") : t("construction.location.add")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default ConstructionLocationPicker;
