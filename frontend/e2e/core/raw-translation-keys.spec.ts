// Муҳофиз аз регрессия: КАЛИДИ ТАРҶУМАИ ХОМ набояд ба экран барояд.
//
// *** КАМБУДИИ ВОҚЕӢ, КИ ИН ГЕЙТ МЕБАНДАД (QA §20) ***
// `ConstructionAssigneePicker` нақши иҷрокунандаро бо калиди сохташудаи
// «construction.role.» + қимат месохт, дар ҳоле ки `useUserOptions` ба он
// майдони `job_title`-ро мегузорад —
// матни ОЗОДЕ, ки ширкат худаш менависад («Owner», «CTO»). Барои калиди
// номавҷуд `translate()` ХУДИ калидро бармегардонад, бинобар ин рӯйхати
// иҷрокунандагони `/construction/tasks/new` сатри
//
//     Demo Owner — construction.role.Owner
//
// нишон медод — дар ҲАР СЕ паҳноӣ (390/768/1440, ченкунии браузерӣ).
//
// *** ЧАРО ГЕЙТ ИН ҶО, ГАРЧАНДЕ ТЕСТИ КОМПОНЕНТӢ ҲАМ ҲАСТ ***
// `app/features/construction/shared/__tests__/pickers.test.tsx` худи функсияро
// мебандад, вале он ба маълумоти ВОҚЕИИ сервер даст намерасонад: маҳз пайванди
// «`job_title` -> `option.role`» камбудиро сохт ва он танҳо дар стеки зинда
// дида мешавад. Ин ҷо ҳамон занҷир аз аввал то охир санҷида мешавад.
//
// *** ЧАРО НАМУНА ТАНГ АСТ ***
// «Ҳеҷ калиди хом дар ҳеҷ ҷо» ҳамчун assert доми мусбати бардурӯғ месозад:
// матнҳои ТАРҶУМАШУДА рамзи иҷозатро қасдан иқтибос мекунанд (масалан
// `finance.reports.permissionHint`: «… иҷозати ҷудои «finance.export»-ро талаб
// мекунад»), ва сутуни техникии «Навъи рӯйдод»-и `/notifications` рамзро
// қасдан нишон медиҳад, зеро филтри ҳамон саҳифа маҳз ҳамон рамзро талаб
// мекунад (`notifications.list.filter.typePlaceholder`). Бинобар ин гейт маҳз
// ба префикси `construction.role.` нигаронида шудааст.

import { test, expect } from "../support/fixtures";
import { gotoProtected } from "../support/helpers";

const RAW_ROLE_KEY = "construction.role.";

test.describe("калиди тарҷумаи хом ба экран намебарояд", () => {
  test("/construction/tasks/new — нақши иҷрокунанда матн аст, на калид", async ({
    authedPage,
  }) => {
    await gotoProtected(authedPage, "/construction/tasks/new");

    const picker = authedPage.getByTestId("construction-assignee-picker");
    await expect(picker).toBeVisible();

    // `<option>`-ҳо ба `toHaveText` дастрас нестанд, бинобар ин матни ХОМИ
    // худи унсур гирифта мешавад — маҳз ҳамон чизе, ки корбар мебинад.
    const text = await picker.innerText();
    expect(
      text,
      `рӯйхати иҷрокунандагон калиди хоми «${RAW_ROLE_KEY}…»-ро нишон медиҳад. ` +
        `Сабаб: \`option.role\` метавонад \`job_title\`-и озод бошад — ` +
        `намоиш бояд аз \`assigneeRoleLabel()\` гузарад, на аз \`t()\`-и бевосита.`
    ).not.toContain(RAW_ROLE_KEY);
  });
});
