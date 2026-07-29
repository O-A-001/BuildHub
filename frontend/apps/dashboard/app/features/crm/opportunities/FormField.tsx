"use client";

// Ҷилди ЯГОНАИ майдони форма: label + нишони ҳатмӣ + матни ёрирасон + хато.
//
// ЧАРО ДУ ҚИСМ (`FieldShell` + `fieldAria`), НА ЯК КОМПОНЕНТИ БАСТА. Ҷилд бояд
// ҳам `<input>`, ҳам `<select>`, ҳам `<textarea>` ва ҳам гурӯҳи radio-ро дар бар
// гирад — типҳои элемент гуногунанд ва «клонкунии» бача бо `cloneElement` типро
// вайрон мекунад. Бинобар ин ҷилд ТАНҲО матнро render мекунад, ва атрибутҳои
// дастрасӣ (`aria-describedby`, `aria-invalid`) аз функсияи соф гирифта
// мешаванд. Ҳамин тавр ҳеҷ cast лозим намешавад ва ҳар се элемент якхела рафтор
// мекунанд.
//
// ҚОИДАИ ДАСТРАСӢ: агар хато бошад, `aria-describedby` ҲАМ ба матни ёрирасон ва
// ҲАМ ба хато ишора мекунад — screen reader аввал хато, баъд шарҳро мехонад ва
// корбар маънои майдонро гум намекунад.

import type { CSSProperties, ReactNode } from "react";
import { useLocale } from "../../../locale";
import { crmColors } from "../shared/components";

export interface FieldAriaOptions {
  help?: string | undefined;
  error?: string | undefined;
  required?: boolean;
  /**
   * Номи майдони API (`estimated_value`, `to_stage` ...).
   *
   * Аз он локатори устувори `crm-<домен>-<майдон>` сохта мешавад. Матни label
   * барои ин кор намеояд: он тарҷумашаванда аст ва дар ду забон ду хел.
   */
  field?: string;
  /** Домен барои префикси локатор; пешфарз — `opportunity`. */
  domain?: string;
}

export interface FieldAria {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
  "aria-required": true | undefined;
  "data-testid": string | undefined;
}

/** Атрибутҳои дастрасии майдон — ҳамеша бо ҳамон `id`-и `FieldShell`. */
export function fieldAria(id: string, options: FieldAriaOptions = {}): FieldAria {
  const described: string[] = [];
  if (options.error !== undefined && options.error !== "") described.push(`${id}-error`);
  if (options.help !== undefined && options.help !== "") described.push(`${id}-help`);
  return {
    id,
    "aria-describedby": described.length > 0 ? described.join(" ") : undefined,
    "aria-invalid": options.error !== undefined && options.error !== "" ? true : undefined,
    "aria-required": options.required === true ? true : undefined,
    "data-testid":
      options.field === undefined
        ? undefined
        : `crm-${options.domain ?? "opportunity"}-${options.field}`,
  };
}

export interface FieldShellProps extends FieldAriaOptions {
  id: string;
  label: string;
  children: ReactNode;
  style?: CSSProperties;
}

export function FieldShell({
  id,
  label,
  help,
  error,
  required = false,
  children,
  style,
}: FieldShellProps) {
  const { t } = useLocale();
  const hasError = error !== undefined && error !== "";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      <label htmlFor={id} style={{ fontSize: 13, fontWeight: 600, color: crmColors.text }}>
        {label}
        {required ? (
          <>
            {" "}
            <span aria-hidden="true" style={{ color: crmColors.danger }}>
              *
            </span>
            <span
              style={{
                position: "absolute",
                width: 1,
                height: 1,
                overflow: "hidden",
                clipPath: "inset(50%)",
              }}
            >
              {t("crm.common.required")}
            </span>
          </>
        ) : null}
      </label>

      {children}

      {help !== undefined && help !== "" ? (
        <p id={`${id}-help`} style={{ margin: 0, fontSize: 12, color: crmColors.textMuted }}>
          {help}
        </p>
      ) : null}

      {hasError ? (
        <p
          id={`${id}-error`}
          role="alert"
          style={{ margin: 0, fontSize: 12, color: crmColors.danger, fontWeight: 600 }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

export default FieldShell;
