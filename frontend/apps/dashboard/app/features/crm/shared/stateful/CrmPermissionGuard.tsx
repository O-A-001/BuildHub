"use client";

// Гейти иҷозат бо ҳолати НАМОЁНИ «дастрасӣ нест».
//
// ЧАРО НЕ ТАНҲО `PermissionGate`. `PermissionGate`-и `@buildhub/permissions`
// ҳангоми набудани иҷозат ҳеҷ чиз render намекунад. Барои тугмаи хурд ин
// дуруст аст, вале барои БАХШИ ЯКУМ (саҳифа, панел, ҷадвал) — не: корбар
// саҳифаи холӣ мебинад ва намедонад, ки ин камбудист, маълумот нест ё иҷозат
// нест. Аз ин рӯ ин печонанда ду реҷа дорад ва реҷаи ПЕШФАРЗ шарҳдиҳанда аст.
//
// ЧАРО `anyOf`/`allOf`. `PermissionGate` танҳо ЯК код мегирад, вале қоидаҳои
// воқеии backend на ҳамеша якрамзӣ мебошанд: таҳлил бо ҳар яке аз се код
// кушода мешавад (`analytics_crm.SCOPE_PERMISSIONS`), содироти deal бошад
// ҲАРДУ кодро талаб мекунад (`services_exports.EXPORT_GATES`). Ҳамин ду шакл
// ин ҷо ошкоро ифода мешаванд.
//
// ИН ҲИМОЯ НЕСТ. Ҳимоя дар сервер аст; ин ҷо танҳо интерфейс аст, то корбар
// тугмаеро назанад, ки ба ҳар ҳол 403 мегирад.

import type { CSSProperties, ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { PermissionGate } from "@buildhub/permissions";
import { useLocale } from "../../../../locale";
import { CrmErrorState } from "../components";
import { crmColors } from "../components/styles";

export interface CrmPermissionGuardProps {
  /** Як код — роҳи маъмулӣ. */
  permission?: string;
  /** Ҳар яке кифоя аст. */
  anyOf?: readonly string[];
  /** Ҳамааш якҷоя лозим аст. */
  allOf?: readonly string[];
  children: ReactNode;
  /**
   * Ба ҷои ҳолати пешфарзи «дастрасӣ нест».
   *
   * `null` низ қимати комил аст — он ба таври ошкоро «ҳеҷ чиз нишон надеҳ»
   * маъно дорад (барои тугмаи дохили сатри ҷадвал).
   */
  fallback?: ReactNode;
  /** Ҳолати фишурда — барои панели дохили саҳифа, на барои тамоми саҳифа. */
  compact?: boolean;
  /** Сарлавҳаи дигар (масалан номи бахш). */
  title?: string;
  /** Паёми дигар (масалан `crm.permissions.cannotEdit`). */
  message?: string;
  /**
   * Кодҳои иҷозатро дар ҳолати рад нишон медиҳад.
   *
   * Код идентификатори техникист, вале маҳз он ба маъмури ширкат мегӯяд, ки
   * чиро додан лозим аст — бе он корбар «ба маъмур муроҷиат кунед»-ро мехонад
   * ва маъмур намедонад, ки чӣ пурсида шудааст. Пешфарз — фаъол.
   */
  showCodes?: boolean;
  style?: CSSProperties;
}

/**
 * Кодҳое, ки барои дидани мазмун лозиманд — ба тартиби устувор.
 *
 * Функсия СОФ аст ва ҷудо содир мешавад, то тест ва саҳифаҳо ҳамон рӯйхатро
 * бе render гирифта тавонанд.
 */
export function crmGuardCodes(
  props: Pick<CrmPermissionGuardProps, "permission" | "anyOf" | "allOf">
): readonly string[] {
  const codes: string[] = [];
  if (props.permission !== undefined && props.permission !== "") codes.push(props.permission);
  for (const code of props.anyOf ?? []) codes.push(code);
  for (const code of props.allOf ?? []) codes.push(code);
  return [...new Set(codes)];
}

export function CrmPermissionGuard({
  permission,
  anyOf,
  allOf,
  children,
  fallback,
  compact = false,
  title,
  message,
  showCodes = true,
  style,
}: CrmPermissionGuardProps) {
  const { hasPermission } = useAuth();
  const { t } = useLocale();

  // Коди ягона ҳамчун `string | null` нигоҳ дошта мешавад, то TypeScript онро
  // дар ҳар шохаи поён худаш танг кунад (бе `as` ва бе `!`).
  const singleCode = permission !== undefined && permission !== "" ? permission : null;
  const hasAny = (anyOf?.length ?? 0) > 0;
  const hasAll = (allOf?.length ?? 0) > 0;

  // Гейти бе шарт ҳеҷ чизро ҳимоя намекунад ва хомӯшона ҳама чизро мекушояд —
  // ин камбудии амниятӣ мебуд, ки ҳеҷ гоҳ дида намешуд. Бинобар ин хатои
  // ошкоро дар лаҳзаи render.
  if (singleCode === null && !hasAny && !hasAll) {
    throw new Error(
      "CrmPermissionGuard бе шарт даъват шуд: ҳадди аққал яке аз " +
        "`permission`, `anyOf`, `allOf` бояд дода шавад."
    );
  }

  const singleOk = singleCode === null || hasPermission(singleCode);
  const anyOk = !hasAny || (anyOf ?? []).some((code) => hasPermission(code));
  const allOk = !hasAll || (allOf ?? []).every((code) => hasPermission(code));
  const allowed = singleOk && anyOk && allOk;

  const denied =
    fallback !== undefined ? (
      <>{fallback}</>
    ) : (
      <CrmErrorState
        variant="forbidden"
        title={title ?? t("crm.permissions.deniedTitle")}
        message={message ?? t("crm.permissions.denied")}
        hint={t("crm.permissions.deniedHint")}
        compact={compact}
        details={showCodes ? <RequiredCodes codes={crmGuardCodes({ permission, anyOf, allOf })} /> : undefined}
        style={style}
      />
    );

  // Роҳи якрамзӣ ҳатман аз `PermissionGate`-и умумӣ мегузарад: сиёсати
  // санҷиш дар ЯК ҷо мемонад ва агар он рӯзе тағйир ёбад (масалан кэши
  // иҷозатҳо), CRM худ ба худ ҳамон рафторро мегирад.
  if (singleCode !== null && !hasAny && !hasAll) {
    return (
      <PermissionGate code={singleCode} fallback={denied}>
        {children}
      </PermissionGate>
    );
  }

  return <>{allowed ? children : denied}</>;
}

/** Рӯйхати кодҳои лозимӣ дар ҳолати рад. */
function RequiredCodes({ codes }: { codes: readonly string[] }) {
  const { t } = useLocale();
  if (codes.length === 0) return null;
  return (
    <div style={{ fontSize: 12, color: crmColors.textMuted }}>
      <span>{t("crm.permissions.requiresPermission")}</span>{" "}
      <span style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
        {codes.join(", ")}
      </span>
    </div>
  );
}

export default CrmPermissionGuard;
