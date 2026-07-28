// Матнҳои домени "pipeline" (қубури фурӯш — тахтаи Kanban).
//
// Қоида: калидҳо ҲАМВОР ва бо префикси `crm.pipeline.`; ҳар се забон бояд
// АЙНАН ҳамон маҷмӯи калидҳоро дошта бошанд (`__tests__/parity.test.ts`).
//
// Ин namespace ТАНҲО матни худи тахта дорад: сутун, корт, кашолакунӣ ва
// эъломияҳои дастрасӣ. Ҳама чизи марбут ба худи deal (майдонҳо, филтрҳо,
// диалогҳо) дар `crm.opportunities.*` мемонад ва ин ҷо ТАКРОР намешавад —
// вагарна ду ҷои нигоҳдории як матн пайдо мешуд.
//
// Номи сутунҳо ин ҷо НЕСТ: онҳо номи марҳилаанд ва аз луғати
// `/crm/deal-stages/` меоянд.
//
// ЭЪЛОМИЯҲОИ КАШОЛАКУНӢ (`grabbed`, `moved`, ...) бо `aria-live` хонда
// мешаванд. Онҳо қасдан кӯтоҳанд: screen reader матни дарозро дар байни
// амалҳо буррида мехонад.

import type { CrmNamespace } from "./types";

export const pipeline: CrmNamespace = {
  tg: {
    "crm.pipeline.title": "Қубури фурӯш",
    "crm.pipeline.subtitle": "Deal-ҳо аз рӯи марҳилаҳо",

    "crm.pipeline.viewLabel": "Намуди намоиш",
    "crm.pipeline.viewBoard": "Тахта",
    "crm.pipeline.viewTable": "Ҷадвал",
    "crm.pipeline.boardLabel": "Тахтаи қубури фурӯш",

    "crm.pipeline.columnLabel": "Марҳила",
    "crm.pipeline.columnCount": "Deal",
    "crm.pipeline.columnTotal": "Ҷамъи арзиш",
    "crm.pipeline.columnWeighted": "Ҷамъи вазндор",
    "crm.pipeline.columnEmpty": "Дар ин марҳила deal нест",
    "crm.pipeline.columnPartial": "Дар саҳифа",
    "crm.pipeline.loadMore": "Боз нишон додан",

    "crm.pipeline.noStages": "Луғати марҳилаҳо холӣ аст",
    "crm.pipeline.noStagesHint": "Марҳилаҳоро дар танзимоти CRM илова кунед",

    "crm.pipeline.cardLabel": "Корти deal",
    "crm.pipeline.cardValue": "Арзиш",
    "crm.pipeline.cardWeighted": "Вазндор",
    "crm.pipeline.cardProbability": "Эҳтимолият",
    "crm.pipeline.cardOwner": "Масъул",
    "crm.pipeline.cardProject": "Лоиҳа",
    "crm.pipeline.cardUnit": "Объект",
    "crm.pipeline.cardStageAge": "Дар марҳила",

    "crm.pipeline.moveToLabel": "Гузаронидани deal ба марҳилаи дигар",
    "crm.pipeline.moveHere": "Ба ин ҷо гузошта шавад",
    "crm.pipeline.keyboardHint":
      "Бо Space кортро бардоред, бо тирчаҳои чап/рост марҳиларо интихоб кунед, бо Enter гузоред, бо Esc бекор кунед",
    "crm.pipeline.grabbed": "Корт бардошта шуд",
    "crm.pipeline.dropCancelled": "Кашолакунӣ бекор шуд",
    "crm.pipeline.moving": "Гузаронида истодааст",
    "crm.pipeline.moved": "Deal гузаронида шуд",
    "crm.pipeline.moveFailed": "Гузариш иҷро нашуд, корт ба ҷои пештара баргашт",
    "crm.pipeline.moveForbidden": "Барои гузаронидани deal иҷозат нест",
    "crm.pipeline.sameStage": "Deal аллакай дар ҳамин марҳила аст",

    "crm.pipeline.announcements": "Эъломияҳои тахта",
    "crm.pipeline.refresh": "Тахтаро нав кардан",
    "crm.pipeline.totalsLabel": "Ҷамъбасти қубур",
  },

  ru: {
    "crm.pipeline.title": "Воронка продаж",
    "crm.pipeline.subtitle": "Сделки по стадиям",

    "crm.pipeline.viewLabel": "Вид отображения",
    "crm.pipeline.viewBoard": "Доска",
    "crm.pipeline.viewTable": "Таблица",
    "crm.pipeline.boardLabel": "Доска воронки продаж",

    "crm.pipeline.columnLabel": "Стадия",
    "crm.pipeline.columnCount": "Сделок",
    "crm.pipeline.columnTotal": "Сумма",
    "crm.pipeline.columnWeighted": "Взвешенная сумма",
    "crm.pipeline.columnEmpty": "На этой стадии сделок нет",
    "crm.pipeline.columnPartial": "На странице",
    "crm.pipeline.loadMore": "Показать ещё",

    "crm.pipeline.noStages": "Справочник стадий пуст",
    "crm.pipeline.noStagesHint": "Добавьте стадии в настройках CRM",

    "crm.pipeline.cardLabel": "Карточка сделки",
    "crm.pipeline.cardValue": "Сумма",
    "crm.pipeline.cardWeighted": "Взвешенная",
    "crm.pipeline.cardProbability": "Вероятность",
    "crm.pipeline.cardOwner": "Ответственный",
    "crm.pipeline.cardProject": "Проект",
    "crm.pipeline.cardUnit": "Объект",
    "crm.pipeline.cardStageAge": "На стадии",

    "crm.pipeline.moveToLabel": "Перевод сделки в другую стадию",
    "crm.pipeline.moveHere": "Переместить сюда",
    "crm.pipeline.keyboardHint":
      "Space — взять карточку, стрелки влево/вправо — выбрать стадию, Enter — положить, Esc — отменить",
    "crm.pipeline.grabbed": "Карточка взята",
    "crm.pipeline.dropCancelled": "Перетаскивание отменено",
    "crm.pipeline.moving": "Идёт перенос",
    "crm.pipeline.moved": "Сделка перенесена",
    "crm.pipeline.moveFailed": "Переход не выполнен, карточка вернулась на место",
    "crm.pipeline.moveForbidden": "Нет права переводить сделку",
    "crm.pipeline.sameStage": "Сделка уже на этой стадии",

    "crm.pipeline.announcements": "Оповещения доски",
    "crm.pipeline.refresh": "Обновить доску",
    "crm.pipeline.totalsLabel": "Итоги воронки",
  },

  en: {
    "crm.pipeline.title": "Sales pipeline",
    "crm.pipeline.subtitle": "Deals grouped by stage",

    "crm.pipeline.viewLabel": "View mode",
    "crm.pipeline.viewBoard": "Board",
    "crm.pipeline.viewTable": "Table",
    "crm.pipeline.boardLabel": "Sales pipeline board",

    "crm.pipeline.columnLabel": "Stage",
    "crm.pipeline.columnCount": "Deals",
    "crm.pipeline.columnTotal": "Total value",
    "crm.pipeline.columnWeighted": "Weighted total",
    "crm.pipeline.columnEmpty": "No deals in this stage",
    "crm.pipeline.columnPartial": "On this page",
    "crm.pipeline.loadMore": "Show more",

    "crm.pipeline.noStages": "The stage dictionary is empty",
    "crm.pipeline.noStagesHint": "Add stages in the CRM settings",

    "crm.pipeline.cardLabel": "Deal card",
    "crm.pipeline.cardValue": "Value",
    "crm.pipeline.cardWeighted": "Weighted",
    "crm.pipeline.cardProbability": "Probability",
    "crm.pipeline.cardOwner": "Owner",
    "crm.pipeline.cardProject": "Project",
    "crm.pipeline.cardUnit": "Unit",
    "crm.pipeline.cardStageAge": "In stage",

    "crm.pipeline.moveToLabel": "Move the deal to another stage",
    "crm.pipeline.moveHere": "Drop here",
    "crm.pipeline.keyboardHint":
      "Space picks the card up, left/right arrows choose a stage, Enter drops it, Esc cancels",
    "crm.pipeline.grabbed": "Card picked up",
    "crm.pipeline.dropCancelled": "Drag cancelled",
    "crm.pipeline.moving": "Moving",
    "crm.pipeline.moved": "Deal moved",
    "crm.pipeline.moveFailed": "The move failed and the card returned to its place",
    "crm.pipeline.moveForbidden": "You may not move this deal",
    "crm.pipeline.sameStage": "The deal is already in this stage",

    "crm.pipeline.announcements": "Board announcements",
    "crm.pipeline.refresh": "Refresh the board",
    "crm.pipeline.totalsLabel": "Pipeline totals",
  },
};
