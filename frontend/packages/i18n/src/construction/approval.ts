// Матни `ConstructionApprovalPanel` — панели ЯГОНАИ тасдиқ барои ҳамаи
// бахшҳое, ки қарори «тасдиқ/рад» доранд: ҳисоботи рӯзона, пешрафт, санҷиш ва
// ҳуҷҷат.
//
// Худи қарор (`approved`, `rejected`, `pending`, `approved_with_comments`) дар
// `status.ts` аст — `construction.decision.*`, зеро он рамзи backend аст.

import type { ConstructionNamespace } from "./types";

export const approval: ConstructionNamespace = {
  tg: {
    "construction.approval.title": "Тасдиқ",
    "construction.approval.empty": "Ҳанӯз қарор нест",
    "construction.approval.emptyHint": "Пас аз пешниҳод қарорҳо ин ҷо пайдо мешаванд.",
    "construction.approval.unknownApprover": "Тасдиқкунандаи номаълум",
    "construction.approval.approve": "Тасдиқ кардан",
    "construction.approval.reject": "Рад кардан",
    "construction.approval.approveTitle": "Тасдиқи сабт",
    "construction.approval.rejectTitle": "Рад кардани сабт",
    "construction.approval.approveMessage":
      "Пас аз тасдиқ сабт таҳрирнашаванда мешавад. Идома диҳем?",
    "construction.approval.rejectMessage":
      "Сабт ба муаллиф бармегардад. Сабабро нависед, то ӯ донад, ки чиро ислоҳ кунад.",
    "construction.approval.note": "Эзоҳи қарор",
    "construction.approval.noteOptional": "Эзоҳ ихтиёрӣ аст.",
  },

  ru: {
    "construction.approval.title": "Утверждение",
    "construction.approval.empty": "Решений пока нет",
    "construction.approval.emptyHint": "После отправки решения появятся здесь.",
    "construction.approval.unknownApprover": "Неизвестный утверждающий",
    "construction.approval.approve": "Утвердить",
    "construction.approval.reject": "Отклонить",
    "construction.approval.approveTitle": "Утверждение записи",
    "construction.approval.rejectTitle": "Отклонение записи",
    "construction.approval.approveMessage":
      "После утверждения запись станет нередактируемой. Продолжить?",
    "construction.approval.rejectMessage":
      "Запись вернётся автору. Напишите причину, чтобы он знал, что исправить.",
    "construction.approval.note": "Заметка к решению",
    "construction.approval.noteOptional": "Заметка необязательна.",
  },

  en: {
    "construction.approval.title": "Approval",
    "construction.approval.empty": "No decisions yet",
    "construction.approval.emptyHint": "Decisions appear here once the record is submitted.",
    "construction.approval.unknownApprover": "Unknown approver",
    "construction.approval.approve": "Approve",
    "construction.approval.reject": "Reject",
    "construction.approval.approveTitle": "Approve the record",
    "construction.approval.rejectTitle": "Reject the record",
    "construction.approval.approveMessage":
      "Once approved the record becomes read-only. Continue?",
    "construction.approval.rejectMessage":
      "The record goes back to its author. Write a reason so they know what to fix.",
    "construction.approval.note": "Decision note",
    "construction.approval.noteOptional": "The note is optional.",
  },
};
