// Диалоги «Таъиноти нав» бояд НОМ пешниҳод кунад, на UUID.
//
// *** КАМБУДИИ ВОҚЕИЕ, КИ ИН ФАЙЛ МЕБАНДАД ***
//
// Майдонҳои «Корманд» ва «Лоиҳа» дар диалоги сохтан `<input>`-и матнии оддӣ
// буданд ва қиматашон рост ба API мерафт — яъне корбар бояд UUID-и ДОХИЛИИ
// сатрро аз ёд медонист. Чени зинда дар ширкати нав: навиштани номи корманд
// `400 validation_error` дод ва ҳеҷ роҳи дигар набуд.
//
// `useActiveWorkers` ва `useProjectOptions` аллакай вуҷуд доштанд ва дар
// ҷойҳои дигари ҳамин модул истифода мешаванд — танҳо ин ҷо васл нашуда
// буданд.

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PAGE = path.join(process.cwd(), "app/(protected)/workforce/assignments/page.tsx");
const source = fs.readFileSync(PAGE, "utf8");

/** Порчаи манбаи як майдон — аз тэги кушода то `</select>`-и худаш. */
function fieldSource(id: string): string {
  const at = source.indexOf(`id="${id}"`);
  expect(at, `майдони ${id} ёфт нашуд`).toBeGreaterThan(-1);
  const open = source.lastIndexOf("<", at);
  const close = source.indexOf("</select>", at);
  // Агар `</select>` набошад, майдон ҳанӯз `<input>` аст — он гоҳ тирезаи
  // маҳдуд бас аст ва тести «select аст» аллакай сурх мешавад.
  return source.slice(open, close === -1 ? at + 400 : close);
}

describe("таъиноти нав · интихобкунандаҳо", () => {
  for (const id of ["new-assignment-worker", "new-assignment-project"]) {
    it(`«${id}» <select> аст, на майдони матнӣ`, () => {
      expect(fieldSource(id).startsWith("<select"), `${id} ҳанӯз <input> аст`).toBe(true);
    });

    it(`«${id}» вариантҳоро аз рӯйхати зинда мегирад`, () => {
      expect(/\.data\?\.results \?\? \[\]/.test(fieldSource(id)), `${id} рӯйхат намегирад`).toBe(true);
    });
  }

  it("рӯйхатҳо ТАНҲО ҳангоми кушода будани диалог бор мешаванд", () => {
    // Вагарна ҳар кушодани саҳифа ду дархости зиёдатӣ мезад.
    expect(source).toContain("useActiveWorkers(createOpen)");
    expect(source).toContain("useProjectOptions(createOpen)");
  });
});
