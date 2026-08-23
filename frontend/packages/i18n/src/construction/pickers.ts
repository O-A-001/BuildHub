// Матни компонентҳои муштараки интихоб ва галерея:
//   `construction.evidence.*` — `ConstructionEvidenceGallery`;
//   `construction.assignee.*` — `ConstructionAssigneePicker`;
//   `construction.location.*` — `ConstructionLocationPicker`.
//
// *** ЧАРО СЕ ПРЕФИКС ДАР ЯК ФАЙЛ ***
// Ҳар се аз ҳамон қабати `shared/components` меоянд ва ҳамагӣ 13 калид доранд.
// Се файли алоҳида барои 13 калид фоида надошт; сабаби «як файл — як agent»
// ин ҷо амал намекунад, зеро ҳар се ба ҲАМОН компоненти муштарак тааллуқ
// доранд ва якҷоя тағйир меёбанд.
//
// Рамзҳои enum ин ҷо НЕСТанд: навъи ҷойгиршавӣ `construction.locationKind.*`,
// нақши корбар `construction.role.*`, навъи далел `construction.evidenceKind.*`
// ва ҳолати файл `construction.fileStatus.*` — ҳама дар `status.ts`.

import type { ConstructionNamespace } from "./types";

export const pickers: ConstructionNamespace = {
  tg: {
    // --- галереяи далелҳо ---
    "construction.evidence.title": "Далелҳо",
    "construction.evidence.empty": "Далел нест",
    "construction.evidence.emptyHint": "Сурат ё ҳуҷҷат бор кунед, то кор тасдиқ шавад.",
    "construction.evidence.unnamed": "Файли беном",
    "construction.evidence.notReady":
      "Файл ҳанӯз тайёр нест — боркунӣ ё санҷиши он идома дорад.",

    // --- интихоби иҷрокунанда ---
    "construction.assignee.one": "Иҷрокунанда",
    "construction.assignee.many": "Иҷрокунандагон",
    "construction.assignee.empty": "Номзад ёфт нашуд",
    "construction.assignee.limitReached": "Ҳадди шумораи иҷрокунандагон пур шуд.",
    "construction.assignee.manualHint":
      "Ном ё почтаро нависед; танҳо аъзоёни дастаи лоиҳа нишон дода мешаванд.",

    // --- интихоби ҷойгиршавӣ ---
    "construction.location.kind": "Навъи ҷойгиршавӣ",
    "construction.location.label": "Ҷойгиршавӣ",
    "construction.location.add": "Илова кардани ҷойгиршавӣ",
    "construction.location.addKind": "Навъи ҷойгиршавии нав",
    "construction.location.manualHint":
      "Аввал навъро интихоб кунед — рӯйхат аз рӯи он кӯтоҳ мешавад.",
  },

  ru: {
    // --- галерея подтверждений ---
    "construction.evidence.title": "Подтверждения",
    "construction.evidence.empty": "Подтверждений нет",
    "construction.evidence.emptyHint": "Загрузите фото или документ, чтобы подтвердить работу.",
    "construction.evidence.unnamed": "Файл без имени",
    "construction.evidence.notReady":
      "Файл ещё не готов — загрузка или проверка не завершены.",

    // --- выбор исполнителя ---
    "construction.assignee.one": "Исполнитель",
    "construction.assignee.many": "Исполнители",
    "construction.assignee.empty": "Кандидаты не найдены",
    "construction.assignee.limitReached": "Достигнут предел числа исполнителей.",
    "construction.assignee.manualHint":
      "Введите имя или почту; показываются только участники команды проекта.",

    // --- выбор локации ---
    "construction.location.kind": "Тип локации",
    "construction.location.label": "Локация",
    "construction.location.add": "Добавить локацию",
    "construction.location.addKind": "Тип новой локации",
    "construction.location.manualHint":
      "Сначала выберите тип — список сократится по нему.",
  },

  en: {
    // --- evidence gallery ---
    "construction.evidence.title": "Evidence",
    "construction.evidence.empty": "No evidence",
    "construction.evidence.emptyHint": "Upload a photo or a document to back the work up.",
    "construction.evidence.unnamed": "Unnamed file",
    "construction.evidence.notReady":
      "The file is not ready yet — the upload or the scan is still running.",

    // --- assignee picker ---
    "construction.assignee.one": "Assignee",
    "construction.assignee.many": "Assignees",
    "construction.assignee.empty": "No candidates found",
    "construction.assignee.limitReached": "The assignee limit has been reached.",
    "construction.assignee.manualHint":
      "Type a name or an email; only project team members are listed.",

    // --- location picker ---
    "construction.location.kind": "Location kind",
    "construction.location.label": "Location",
    "construction.location.add": "Add location",
    "construction.location.addKind": "New location kind",
    "construction.location.manualHint":
      "Pick the kind first — the list narrows down accordingly.",
  },
};
