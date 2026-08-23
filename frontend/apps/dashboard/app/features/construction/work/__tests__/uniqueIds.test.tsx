// Ҳар `id`-и DOM бояд ЯГОНА бошад — гейти умумӣ барои формаҳои сохтмон.
//
// *** КАМБУДИИ ВОҚЕИЕ, КИ ИН ФАЙЛ МЕБАНДАД ***
//
// `TaskFormView` як сатрро ду ҷо мегузошт: ҳамчун `titleId`-и сарлавҳаи
// саҳифа (`<h1>`) ва ҳамчун `id`-и майдони ҲАТМИИ «Сарлавҳа». Дар браузери
// зинда ин чунин чен шуд:
//
//     id-и такрорӣ : construction-task-form-title → h1 + input
//     label[for=…]  → мерасад ба: h1
//
// Яъне `document.getElementById` ҳамеша АВВАЛИНро бармегардонад ва майдони
// ҳатмӣ барои screen reader БЕ НОМ мемонад; клики label низ ба он фокус
// намедиҳад. Playwright ҳамон бархӯрдро ҳамчун `strict mode violation` дид.
//
// Ин тест на як ҳолати мушаххас, балки ҚОИДАро мебандад: ҳеҷ форма набояд
// `id`-и такрорӣ дошта бошад, ва ҳар `label[for]` бояд ба контроли ВОҚЕӢ
// расад — на ба сарлавҳа.

import React from "react";
import { describe, expect, it } from "vitest";

import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { ConstructionPageHeader } from "../../shared/components/ConstructionPageHeader";

/** Ҳамаи `id`-ҳои такрорӣ дар як реша. */
function duplicateIds(root: ParentNode): string[] {
  const seen = new Map<string, number>();
  root.querySelectorAll("[id]").forEach((el) => {
    seen.set(el.id, (seen.get(el.id) ?? 0) + 1);
  });
  return [...seen.entries()].filter(([, n]) => n > 1).map(([id]) => id);
}

describe("формаҳои сохтмон · id-ҳои ягона", () => {
  it("сарлавҳаи саҳифа ва майдон набояд як `id` дошта бошанд", () => {
    // Худи бархӯрди ченшуда, ба таври мустақим: агар касе боз ҳамон сатрро
    // ба ҳарду диҳад, ин ҷо сурх мешавад.
    const { container } = renderWithLocale(
      <div>
        <ConstructionPageHeader title="Вазифаи нав" titleId="construction-task-form-heading" />
        <label htmlFor="construction-task-form-title">Сарлавҳа</label>
        <input id="construction-task-form-title" />
      </div>
    );

    expect(duplicateIds(container), "id-и такрорӣ").toEqual([]);

    const label = container.querySelector<HTMLLabelElement>(
      'label[for="construction-task-form-title"]'
    );
    const target = container.querySelector(`#${label?.htmlFor}`);
    expect(target?.tagName, "label бояд ба МАЙДОН расад, на ба сарлавҳа").toBe("INPUT");
  });

  it("гейт кӯр нест: бархӯрди қасдан ошкор мешавад", () => {
    // Бе ин ҳолат тести боло метавонист ҳамеша сабз бошад.
    const { container } = renderWithLocale(
      <div>
        <ConstructionPageHeader title="Вазифаи нав" titleId="collide" />
        <label htmlFor="collide">Сарлавҳа</label>
        <input id="collide" />
      </div>
    );

    expect(duplicateIds(container)).toEqual(["collide"]);
    const label = container.querySelector<HTMLLabelElement>('label[for="collide"]');
    expect(container.querySelector(`#${label?.htmlFor}`)?.tagName).not.toBe("INPUT");
  });
});
