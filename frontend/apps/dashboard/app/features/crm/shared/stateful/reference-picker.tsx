"use client";

// Интихоби ҲАВОЛА (FK) бо деградатсияи боэътимод.
//
// ЧАРО ИН ҶО, дар `shared/stateful`, на дар `shared/components`. Ин компонент
// худаш ба сервер муроҷиат мекунад (`useAuth().client` + `useCrmQuery`), яъне
// бе provider render намешавад — маҳз ҳамин чизе, ки модули `components`-ро аз
// модули `stateful` ҷудо мекунад.
//
// МУАММОИ ВОҚЕӢ. Майдонҳои `assigned_to`, `preferred_project`,
// `preferred_unit_type`, `primary_unit` идентификатори объекти домени ДИГАР
// мегиранд, ва рӯйхати онҳо иҷозати ҷудогона талаб мекунад: `membership.view`,
// `project.view`, `unit.view`. Агенти фурӯш метавонад `crm_lead.create` дошта
// бошад, вале `membership.view`-ро не — ва он гоҳ дархости рӯйхат 403 медиҳад.
//
// ДУ роҳи нодуруст ҳаст, ки мо аз ҳарду даст мекашем:
//   * саҳифаро бо хато шикастан — корбар lead сохта наметавонад, ҳол он ки
//     сервер ба ӯ иҷозат медиҳад;
//   * майдонро пинҳон кардан — он гоҳ таъинот умуман имконнопазир мешавад.
//
// РОҲИ ДУРУСТ: агар рӯйхат бор шавад — `<select>`-и воқеӣ; агар не — майдони
// матнии идентификатор бо тавзеҳи ошкоро. Дар ҳарду ҳолат ҳамон як қимат ба
// сервер меравад, ва қарори ниҳоӣ (мавҷудият, ҳамширкатӣ) дар сервер мемонад.

import type { ApiClient } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import { useLocale } from "../../../../locale";
import { CrmField, CrmSelect, controlStyle, type CrmOption } from "../components";
import { useCrmQuery } from "../hooks";

export interface CrmReferencePickerProps {
  id: string;
  label: string;
  /** Қимати ҷорӣ — идентификатор ё сатри холӣ. */
  value: string;
  onChange: (value: string) => void;
  /**
   * Худи дархост.
   *
   * `signal` дода мешавад, вале метод-ҳои `ApiClient` онро ҳоло қабул
   * намекунанд — ҳимояи асосии «ҷавоби кӯҳна» дар худи `useCrmQuery` аст.
   */
  load: (client: ApiClient, signal: AbortSignal) => Promise<CrmOption[]>;
  /** Вобастагиҳои дархост (масалан ID-и лоиҳаи волид). */
  deps?: readonly unknown[];
  hint?: string;
  error?: string | undefined;
  required?: boolean;
  disabled?: boolean;
  enabled?: boolean;
  /**
   * Локатори устувори қарордоди CRM (`crm-<домен>-<майдон>`).
   *
   * Ҳатмист, ки ҳарду шохаи render онро гиранд: ҳамин компонент вобаста ба
   * иҷозати корбар ё `<select>` ё майдони матнӣ медиҳад, ва локатор набояд аз
   * иҷозат вобаста бошад.
   */
  testId?: string;
}

export function CrmReferencePicker({
  id,
  label,
  value,
  onChange,
  load,
  deps = [],
  hint,
  error,
  required = false,
  disabled = false,
  enabled = true,
  testId,
}: CrmReferencePickerProps) {
  const { client } = useAuth();
  const { t } = useLocale();

  const query = useCrmQuery<CrmOption[]>((signal) => load(client, signal), {
    enabled,
    deps,
    keepPreviousData: true,
  });

  const options = query.data ?? [];
  // Хатои рӯйхат (аксаран 403) маънои «интихоб имконнопазир» надорад — он танҳо
  // маънои «ман номҳоро нишон дода наметавонам» дорад.
  const manual = query.error !== null;

  const helper = manual ? [hint, t("crm.contacts.ref.manual")].filter(Boolean).join(" ") : hint;

  return (
    <CrmField label={label} htmlFor={id} hint={helper} error={error} required={required}>
      {({ describedBy, invalid, required: needed }) =>
        manual ? (
          <input
            id={id}
            data-testid={testId}
            type="text"
            className="crm-focusable"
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
          <CrmSelect
            id={id}
            testId={testId}
            value={value}
            options={options}
            onChange={onChange}
            disabled={disabled || query.loading}
            describedBy={describedBy}
            invalid={invalid}
            required={needed}
            placeholder={query.loading ? t("crm.contacts.ref.loading") : t("crm.contacts.ref.none")}
          />
        )
      }
    </CrmField>
  );
}

/**
 * Рӯйхати корбарони ФАЪОЛи ширкат барои майдони `assigned_to`.
 *
 * ДИҚҚАТ: ба сервер ID-и КОРБАР меравад, на ID-и узвият — маҳз ҳамин хатои
 * маъмулист, зеро `/memberships/` ҳарду ID-ро дар як объект медиҳад.
 */
export async function loadCompanyUsers(client: ApiClient): Promise<CrmOption[]> {
  const page = await client.memberships({ page_size: 200, status: "active" });
  return page.results.map((membership) => ({
    value: membership.user.id,
    label: membership.user.full_name === "" ? membership.user.email : membership.user.full_name,
  }));
}

/** Рӯйхати лоиҳаҳои фаъол барои `preferred_project`/`primary_project`. */
export async function loadProjects(client: ApiClient): Promise<CrmOption[]> {
  const page = await client.projects({ page_size: 200, is_active: true });
  return page.results.map((project) => ({ value: project.id, label: project.name }));
}

/** Рӯйхати навъҳои объект барои `preferred_unit_type`. */
export async function loadUnitTypes(client: ApiClient): Promise<CrmOption[]> {
  const page = await client.unitTypes({ page_size: 200 });
  return page.results.map((unitType) => ({ value: unitType.id, label: unitType.name }));
}
