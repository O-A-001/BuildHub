// Матни `ConstructionTimeline` — таърихи ягонаи ҳолат
// (`ConstructionStatusHistory`) барои ҳамаи бахшҳои Phase 5.
//
// Компонент ду намуд дорад (`timeline` ва `table`) ва калидро ҳамчун
// `construction.timeline.view.<намуд>` месозад; сутунҳо —
// `construction.timeline.column.<майдон>`. Номи майдонҳо аз
// `ConstructionStatusHistorySerializer` (`serializers_document.py`) ва
// `DefectHistorySerializer`/`TaskHistorySerializer` меоянд.
//
// Номи навъи объект (`entity_type`) дар `status.ts` аст —
// `construction.entity.*`, зеро он рӯйхати рамзҳои backend аст, на матни
// компонент.

import type { ConstructionNamespace } from "./types";

export const timeline: ConstructionNamespace = {
  tg: {
    "construction.timeline.title": "Таърихи тағйирот",
    "construction.timeline.tableCaption": "Тағйироти ҳолат бо тартиби вақт",
    "construction.timeline.viewSwitch": "Намуди намоиш",
    "construction.timeline.view.timeline": "Хати вақт",
    "construction.timeline.view.table": "Ҷадвал",
    "construction.timeline.loadMore": "Боз нишон додан",
    "construction.timeline.actorSystem": "Система",
    "construction.timeline.empty": "Таърих холист",
    "construction.timeline.emptyHint": "Ҳанӯз ягон тағйири ҳолат сабт нашудааст.",
    "construction.timeline.column.occurredAt": "Вақт",
    "construction.timeline.column.entity": "Объект",
    "construction.timeline.column.fromStatus": "Ҳолати пешин",
    "construction.timeline.column.toStatus": "Ҳолати нав",
    "construction.timeline.column.reason": "Сабаб",
    "construction.timeline.column.changedBy": "Тағйир додааст",
  },

  ru: {
    "construction.timeline.title": "История изменений",
    "construction.timeline.tableCaption": "Изменения статуса в хронологическом порядке",
    "construction.timeline.viewSwitch": "Вид отображения",
    "construction.timeline.view.timeline": "Лента",
    "construction.timeline.view.table": "Таблица",
    "construction.timeline.loadMore": "Показать ещё",
    "construction.timeline.actorSystem": "Система",
    "construction.timeline.empty": "История пуста",
    "construction.timeline.emptyHint": "Изменений статуса пока не было.",
    "construction.timeline.column.occurredAt": "Время",
    "construction.timeline.column.entity": "Объект",
    "construction.timeline.column.fromStatus": "Прежний статус",
    "construction.timeline.column.toStatus": "Новый статус",
    "construction.timeline.column.reason": "Причина",
    "construction.timeline.column.changedBy": "Изменил",
  },

  en: {
    "construction.timeline.title": "Change history",
    "construction.timeline.tableCaption": "Status changes in chronological order",
    "construction.timeline.viewSwitch": "Display mode",
    "construction.timeline.view.timeline": "Timeline",
    "construction.timeline.view.table": "Table",
    "construction.timeline.loadMore": "Show more",
    "construction.timeline.actorSystem": "System",
    "construction.timeline.empty": "The history is empty",
    "construction.timeline.emptyHint": "No status change has been recorded yet.",
    "construction.timeline.column.occurredAt": "Time",
    "construction.timeline.column.entity": "Entity",
    "construction.timeline.column.fromStatus": "Previous status",
    "construction.timeline.column.toStatus": "New status",
    "construction.timeline.column.reason": "Reason",
    "construction.timeline.column.changedBy": "Changed by",
  },
};
