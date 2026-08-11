// Қабули квартира (супоридан) дар кабинети харидор — Phase 9.8.
//
// *** ЗАБОНИ РАВАНД ≠ ЗАБОНИ ХАРИДОР (§96) ***
// Backend 11 ҳолати техникӣ дорад (`inspection_in_progress`,
// `awaiting_resolution`, `ready_for_acceptance`). Ҳеҷ кадоме аз онҳо ба экран
// намебарояд: харидор ҷумларо мебинад, ки ба саволи «ҳоло чӣ мешавад ва аз
// ман чӣ талаб карда мешавад» ҷавоб медиҳад.
//
// *** BLOCKER: КОД ТАРҶУМА МЕШАВАД, МАТНИ СЕРВЕР — НЕ ***
// `evaluate_handover_readiness`-и backend ҳар blocker-ро ҳамчун
// `{code, message}` месозад, вале `message` барои КОРМАНД навишта шудааст ва
// метавонад ҷузъиёти дохилӣ дошта бошад — бинобар ин сарҳади муштарӣ ҳатто
// онро намебарорад (танҳо ШУМОРА меояд). Луғати `blocker.*` ин ҷо ЯГОНА
// сарчашмаи матн барои ин кодҳост: ҳар ҷое, ки код пайдо шавад, харидор
// ҷумлаи «чӣ бояд шавад»-ро мебинад, на `payment_overdue`.
//
// *** «ҚАБУЛ МЕКУНАМ» ҚАРОРИ ҲУҚУҚИСТ ***
// Матни тасдиқ ошкоро мегӯяд, ки ин амал бекор карда намешавад. Дархости
// такрорӣ 409 мегирад ва он ҳамчун «шумо аллакай қабул кардаед» навишта
// мешавад — на ҳамчун хатои система.

import type { CustomerPortalNamespace } from "./types";

export const handover: CustomerPortalNamespace = {
  tg: {
    "customerPortal.handover.title": "Қабули квартира",
    "customerPortal.handover.subtitle":
      "Ин ҷо ҳолати супоридани квартираи шумо ва рӯзи вохӯрӣ нишон дода мешавад.",
    "customerPortal.handover.empty": "Қабули квартира ҳанӯз оғоз нашудааст.",
    "customerPortal.handover.error": "Маълумоти қабулро гирифта нашуд.",
    "customerPortal.handover.open": "Кушодан",

    "customerPortal.handover.detail.title": "Тафсилоти қабул",
    "customerPortal.handover.detail.error": "Тафсилоти қабулро гирифта нашуд.",

    "customerPortal.handover.field.number": "Рақами санад",
    "customerPortal.handover.field.status": "Ҳолат",
    "customerPortal.handover.field.unit": "Квартира",
    "customerPortal.handover.field.project": "Лоиҳа",
    "customerPortal.handover.field.createdAt": "Оғоз шуд",
    "customerPortal.handover.field.acceptedAt": "Қабул шуд",
    "customerPortal.handover.field.completedAt": "Ба анҷом расид",

    "customerPortal.handover.readiness.title": "Омодагӣ",
    "customerPortal.handover.readiness.ready": "Ҳама чиз барои қабул омода аст.",
    "customerPortal.handover.readiness.notReady": "Ҳанӯз ҳама шартҳо иҷро нашудаанд.",
    "customerPortal.handover.readiness.blockers": "Шартҳои иҷронашуда",
    "customerPortal.handover.readiness.hint":
      "Вақте ҳамаи шартҳо иҷро шаванд, мо санаи вохӯриро пешниҳод мекунем.",

    "customerPortal.handover.appointment.title": "Вохӯрӣ",
    "customerPortal.handover.appointment.none": "Санаи вохӯрӣ ҳанӯз таъин нашудааст.",
    "customerPortal.handover.appointment.date": "Сана ва вақт",
    "customerPortal.handover.appointment.location": "Ҷой",
    "customerPortal.handover.appointment.status": "Ҳолати вохӯрӣ",

    "customerPortal.handover.checklist.title": "Рӯйхати санҷиш",
    "customerPortal.handover.checklist.empty": "Рӯйхати санҷиш ҳанӯз пур нашудааст.",
    "customerPortal.handover.checklist.reading": "Нишондод",

    "customerPortal.handover.defects.title": "Нуқсҳо",
    "customerPortal.handover.defects.empty": "Ягон нуқс сабт нашудааст.",
    "customerPortal.handover.defects.open": "Бартараф нашудааст",
    "customerPortal.handover.defects.closed": "Бартараф шуд",
    "customerPortal.handover.defects.reportedBy": "Кӣ хабар дод",

    "customerPortal.handover.documents.title": "Ҳуҷҷатҳои қабул",
    "customerPortal.handover.documents.empty": "Ҳуҷҷат ҳанӯз кушода нашудааст.",
    "customerPortal.handover.documents.hint":
      "Файлҳоро аз бахши «Ҳуҷҷатҳо» боргирӣ кардан мумкин аст.",

    "customerPortal.handover.accept.action": "Қабул мекунам",
    "customerPortal.handover.accept.title": "Тасдиқи қабул",
    "customerPortal.handover.accept.hint":
      "Бо пахши тугма шумо тасдиқ мекунед, ки квартираро дидед ва қабул мекунед. Ин амалро бекор кардан мумкин нест.",
    "customerPortal.handover.accept.note": "Эзоҳ (ихтиёрӣ)",
    "customerPortal.handover.accept.confirm": "Тасдиқ мекунам",
    "customerPortal.handover.accept.cancel": "Бекор кардан",
    "customerPortal.handover.accept.submitting": "Фиристода истодааст…",
    "customerPortal.handover.accept.success": "Қабули шумо сабт шуд. Ташаккур!",
    // 409: ё худи ҳамин тараф аллакай қабул кардааст, ё сатр нав шудааст —
    // барои харидор ҳарду ЯК маъно доранд.
    "customerPortal.handover.accept.already": "Шумо аллакай қабул кардаед.",
    "customerPortal.handover.accept.unavailable":
      "Ҳоло қабул кардан мумкин нест — мунтазири хабари мо бошед.",
    "customerPortal.handover.accept.error.failed": "Қабулро сабт кардан нашуд.",

    "customerPortal.handover.accepted.customer": "Шумо қабул кардаед",
    "customerPortal.handover.accepted.staff": "Ширкат тасдиқ кардааст",

    "customerPortal.handover.property.empty": "Барои ин квартира қабул ҳанӯз оғоз нашудааст.",
    "customerPortal.handover.property.error": "Ҳолати қабулро гирифта нашуд.",

    // --- 11 ҳолати `HandoverStatus` ---
    "customerPortal.handover.status.not_ready": "Ҳанӯз омода нест",
    "customerPortal.handover.status.preparing": "Дар тайёрӣ",
    "customerPortal.handover.status.ready": "Барои вохӯрӣ омода",
    "customerPortal.handover.status.scheduled": "Вохӯрӣ таъин шуд",
    "customerPortal.handover.status.inspection_in_progress": "Санҷиши квартира",
    "customerPortal.handover.status.issues_found": "Нуқс ёфт шуд",
    "customerPortal.handover.status.awaiting_resolution": "Нуқсҳо бартараф мешаванд",
    "customerPortal.handover.status.ready_for_acceptance": "Барои қабули шумо омода",
    "customerPortal.handover.status.accepted": "Қабул шуд",
    "customerPortal.handover.status.completed": "Ба анҷом расид",
    "customerPortal.handover.status.cancelled": "Бекор карда шуд",

    // --- 5 ҳолати вохӯрӣ ---
    "customerPortal.handover.appointmentStatus.proposed": "Пешниҳод шуд",
    "customerPortal.handover.appointmentStatus.confirmed": "Тасдиқ шуд",
    "customerPortal.handover.appointmentStatus.rescheduled": "Кӯчонида шуд",
    "customerPortal.handover.appointmentStatus.completed": "Гузашт",
    "customerPortal.handover.appointmentStatus.cancelled": "Бекор шуд",

    // --- 4 натиҷаи рӯйхати санҷиш ---
    "customerPortal.handover.result.pending": "Ҳанӯз санҷида нашуд",
    "customerPortal.handover.result.ok": "Дуруст",
    "customerPortal.handover.result.issue": "Нуқс дорад",
    "customerPortal.handover.result.not_applicable": "Дахл надорад",

    // --- 6 навъи ҳуҷҷат ---
    "customerPortal.handover.documentType.handover_act": "Санади қабулу супоридан",
    "customerPortal.handover.documentType.keys_receipt": "Расиди калидҳо",
    "customerPortal.handover.documentType.technical_passport": "Шиносномаи техникӣ",
    "customerPortal.handover.documentType.meter_readings": "Нишондоди ҳисобакҳо",
    "customerPortal.handover.documentType.warranty": "Кафолат",
    "customerPortal.handover.documentType.other": "Дигар",

    // --- кӣ нуқсро хабар дод ---
    "customerPortal.handover.reporter.customer": "Шумо",
    "customerPortal.handover.reporter.staff": "Ширкат",

    // --- 6 коди blocker: «чӣ бояд шавад», на номи хато ---
    "customerPortal.handover.blocker.contract_missing":
      "Шартномаи имзошуда ҳанӯз нест — бо менеҷери худ тамос гиред.",
    "customerPortal.handover.blocker.payment_outstanding":
      "Маблағи боқимонда пардохт шавад.",
    "customerPortal.handover.blocker.payment_overdue":
      "Қисти мӯҳлаташ гузашта пардохт шавад.",
    "customerPortal.handover.blocker.construction_not_ready":
      "Сохтмон ҳанӯз ба дараҷаи лозимӣ нарасидааст.",
    "customerPortal.handover.blocker.documents_missing":
      "Ҳуҷҷатҳои ҳатмӣ пурра нашудаанд.",
    "customerPortal.handover.blocker.open_defects":
      "Нуқсҳои бартарафнашуда мавҷуданд.",
  },

  ru: {
    "customerPortal.handover.title": "Приёмка квартиры",
    "customerPortal.handover.subtitle":
      "Здесь показан статус передачи вашей квартиры и дата встречи.",
    "customerPortal.handover.empty": "Приёмка квартиры ещё не начата.",
    "customerPortal.handover.error": "Не удалось получить данные по приёмке.",
    "customerPortal.handover.open": "Открыть",

    "customerPortal.handover.detail.title": "Детали приёмки",
    "customerPortal.handover.detail.error": "Не удалось получить детали приёмки.",

    "customerPortal.handover.field.number": "Номер акта",
    "customerPortal.handover.field.status": "Статус",
    "customerPortal.handover.field.unit": "Квартира",
    "customerPortal.handover.field.project": "Проект",
    "customerPortal.handover.field.createdAt": "Начата",
    "customerPortal.handover.field.acceptedAt": "Принята",
    "customerPortal.handover.field.completedAt": "Завершена",

    "customerPortal.handover.readiness.title": "Готовность",
    "customerPortal.handover.readiness.ready": "Всё готово к приёмке.",
    "customerPortal.handover.readiness.notReady": "Пока выполнены не все условия.",
    "customerPortal.handover.readiness.blockers": "Невыполненные условия",
    "customerPortal.handover.readiness.hint":
      "Когда все условия будут выполнены, мы предложим дату встречи.",

    "customerPortal.handover.appointment.title": "Встреча",
    "customerPortal.handover.appointment.none": "Дата встречи ещё не назначена.",
    "customerPortal.handover.appointment.date": "Дата и время",
    "customerPortal.handover.appointment.location": "Место",
    "customerPortal.handover.appointment.status": "Статус встречи",

    "customerPortal.handover.checklist.title": "Лист осмотра",
    "customerPortal.handover.checklist.empty": "Лист осмотра ещё не заполнен.",
    "customerPortal.handover.checklist.reading": "Показание",

    "customerPortal.handover.defects.title": "Замечания",
    "customerPortal.handover.defects.empty": "Замечаний не зафиксировано.",
    "customerPortal.handover.defects.open": "Не устранено",
    "customerPortal.handover.defects.closed": "Устранено",
    "customerPortal.handover.defects.reportedBy": "Кто сообщил",

    "customerPortal.handover.documents.title": "Документы приёмки",
    "customerPortal.handover.documents.empty": "Документы ещё не открыты.",
    "customerPortal.handover.documents.hint": "Файлы можно скачать в разделе «Документы».",

    "customerPortal.handover.accept.action": "Принимаю",
    "customerPortal.handover.accept.title": "Подтверждение приёмки",
    "customerPortal.handover.accept.hint":
      "Нажимая кнопку, вы подтверждаете, что осмотрели квартиру и принимаете её. Отменить это действие нельзя.",
    "customerPortal.handover.accept.note": "Комментарий (необязательно)",
    "customerPortal.handover.accept.confirm": "Подтверждаю",
    "customerPortal.handover.accept.cancel": "Отмена",
    "customerPortal.handover.accept.submitting": "Отправка…",
    "customerPortal.handover.accept.success": "Ваша приёмка зафиксирована. Спасибо!",
    "customerPortal.handover.accept.already": "Вы уже приняли квартиру.",
    "customerPortal.handover.accept.unavailable":
      "Сейчас принять нельзя — дождитесь нашего сообщения.",
    "customerPortal.handover.accept.error.failed": "Не удалось зафиксировать приёмку.",

    "customerPortal.handover.accepted.customer": "Вы приняли",
    "customerPortal.handover.accepted.staff": "Компания подтвердила",

    "customerPortal.handover.property.empty": "По этой квартире приёмка ещё не начата.",
    "customerPortal.handover.property.error": "Не удалось получить статус приёмки.",

    "customerPortal.handover.status.not_ready": "Пока не готово",
    "customerPortal.handover.status.preparing": "Идёт подготовка",
    "customerPortal.handover.status.ready": "Готово к встрече",
    "customerPortal.handover.status.scheduled": "Встреча назначена",
    "customerPortal.handover.status.inspection_in_progress": "Осмотр квартиры",
    "customerPortal.handover.status.issues_found": "Найдены замечания",
    "customerPortal.handover.status.awaiting_resolution": "Замечания устраняются",
    "customerPortal.handover.status.ready_for_acceptance": "Готово к вашей приёмке",
    "customerPortal.handover.status.accepted": "Принято",
    "customerPortal.handover.status.completed": "Завершено",
    "customerPortal.handover.status.cancelled": "Отменено",

    "customerPortal.handover.appointmentStatus.proposed": "Предложена",
    "customerPortal.handover.appointmentStatus.confirmed": "Подтверждена",
    "customerPortal.handover.appointmentStatus.rescheduled": "Перенесена",
    "customerPortal.handover.appointmentStatus.completed": "Состоялась",
    "customerPortal.handover.appointmentStatus.cancelled": "Отменена",

    "customerPortal.handover.result.pending": "Ещё не проверено",
    "customerPortal.handover.result.ok": "В порядке",
    "customerPortal.handover.result.issue": "Есть замечание",
    "customerPortal.handover.result.not_applicable": "Не применимо",

    "customerPortal.handover.documentType.handover_act": "Акт приёма-передачи",
    "customerPortal.handover.documentType.keys_receipt": "Расписка о ключах",
    "customerPortal.handover.documentType.technical_passport": "Технический паспорт",
    "customerPortal.handover.documentType.meter_readings": "Показания счётчиков",
    "customerPortal.handover.documentType.warranty": "Гарантия",
    "customerPortal.handover.documentType.other": "Другое",

    "customerPortal.handover.reporter.customer": "Вы",
    "customerPortal.handover.reporter.staff": "Компания",

    "customerPortal.handover.blocker.contract_missing":
      "Подписанного договора пока нет — свяжитесь со своим менеджером.",
    "customerPortal.handover.blocker.payment_outstanding": "Нужно оплатить остаток суммы.",
    "customerPortal.handover.blocker.payment_overdue": "Нужно оплатить просроченный платёж.",
    "customerPortal.handover.blocker.construction_not_ready":
      "Стройка пока не достигла нужной готовности.",
    "customerPortal.handover.blocker.documents_missing": "Обязательные документы неполные.",
    "customerPortal.handover.blocker.open_defects": "Есть неустранённые замечания.",
  },

  en: {
    "customerPortal.handover.title": "Apartment handover",
    "customerPortal.handover.subtitle":
      "Here you can see the handover status of your apartment and the meeting date.",
    "customerPortal.handover.empty": "The apartment handover has not started yet.",
    "customerPortal.handover.error": "Could not load the handover data.",
    "customerPortal.handover.open": "Open",

    "customerPortal.handover.detail.title": "Handover details",
    "customerPortal.handover.detail.error": "Could not load the handover details.",

    "customerPortal.handover.field.number": "Act number",
    "customerPortal.handover.field.status": "Status",
    "customerPortal.handover.field.unit": "Apartment",
    "customerPortal.handover.field.project": "Project",
    "customerPortal.handover.field.createdAt": "Started",
    "customerPortal.handover.field.acceptedAt": "Accepted",
    "customerPortal.handover.field.completedAt": "Completed",

    "customerPortal.handover.readiness.title": "Readiness",
    "customerPortal.handover.readiness.ready": "Everything is ready for the handover.",
    "customerPortal.handover.readiness.notReady": "Some conditions are still open.",
    "customerPortal.handover.readiness.blockers": "Open conditions",
    "customerPortal.handover.readiness.hint":
      "Once every condition is met, we will propose a meeting date.",

    "customerPortal.handover.appointment.title": "Meeting",
    "customerPortal.handover.appointment.none": "No meeting date is scheduled yet.",
    "customerPortal.handover.appointment.date": "Date and time",
    "customerPortal.handover.appointment.location": "Place",
    "customerPortal.handover.appointment.status": "Meeting status",

    "customerPortal.handover.checklist.title": "Inspection list",
    "customerPortal.handover.checklist.empty": "The inspection list is not filled in yet.",
    "customerPortal.handover.checklist.reading": "Reading",

    "customerPortal.handover.defects.title": "Findings",
    "customerPortal.handover.defects.empty": "No finding has been recorded.",
    "customerPortal.handover.defects.open": "Not fixed",
    "customerPortal.handover.defects.closed": "Fixed",
    "customerPortal.handover.defects.reportedBy": "Reported by",

    "customerPortal.handover.documents.title": "Handover documents",
    "customerPortal.handover.documents.empty": "No document is available yet.",
    "customerPortal.handover.documents.hint": "You can download the files in the Documents section.",

    "customerPortal.handover.accept.action": "I accept",
    "customerPortal.handover.accept.title": "Confirm the handover",
    "customerPortal.handover.accept.hint":
      "By pressing the button you confirm that you inspected the apartment and accept it. This action cannot be undone.",
    "customerPortal.handover.accept.note": "Comment (optional)",
    "customerPortal.handover.accept.confirm": "Confirm",
    "customerPortal.handover.accept.cancel": "Cancel",
    "customerPortal.handover.accept.submitting": "Sending…",
    "customerPortal.handover.accept.success": "Your acceptance is recorded. Thank you!",
    "customerPortal.handover.accept.already": "You have already accepted the apartment.",
    "customerPortal.handover.accept.unavailable":
      "Acceptance is not possible right now — please wait for our message.",
    "customerPortal.handover.accept.error.failed": "Could not record the acceptance.",

    "customerPortal.handover.accepted.customer": "You accepted",
    "customerPortal.handover.accepted.staff": "The company confirmed",

    "customerPortal.handover.property.empty": "The handover for this apartment has not started yet.",
    "customerPortal.handover.property.error": "Could not load the handover status.",

    "customerPortal.handover.status.not_ready": "Not ready yet",
    "customerPortal.handover.status.preparing": "In preparation",
    "customerPortal.handover.status.ready": "Ready for a meeting",
    "customerPortal.handover.status.scheduled": "Meeting scheduled",
    "customerPortal.handover.status.inspection_in_progress": "Apartment inspection",
    "customerPortal.handover.status.issues_found": "Findings recorded",
    "customerPortal.handover.status.awaiting_resolution": "Findings are being fixed",
    "customerPortal.handover.status.ready_for_acceptance": "Ready for your acceptance",
    "customerPortal.handover.status.accepted": "Accepted",
    "customerPortal.handover.status.completed": "Completed",
    "customerPortal.handover.status.cancelled": "Cancelled",

    "customerPortal.handover.appointmentStatus.proposed": "Proposed",
    "customerPortal.handover.appointmentStatus.confirmed": "Confirmed",
    "customerPortal.handover.appointmentStatus.rescheduled": "Rescheduled",
    "customerPortal.handover.appointmentStatus.completed": "Took place",
    "customerPortal.handover.appointmentStatus.cancelled": "Cancelled",

    "customerPortal.handover.result.pending": "Not checked yet",
    "customerPortal.handover.result.ok": "In order",
    "customerPortal.handover.result.issue": "Has a finding",
    "customerPortal.handover.result.not_applicable": "Not applicable",

    "customerPortal.handover.documentType.handover_act": "Handover act",
    "customerPortal.handover.documentType.keys_receipt": "Keys receipt",
    "customerPortal.handover.documentType.technical_passport": "Technical passport",
    "customerPortal.handover.documentType.meter_readings": "Meter readings",
    "customerPortal.handover.documentType.warranty": "Warranty",
    "customerPortal.handover.documentType.other": "Other",

    "customerPortal.handover.reporter.customer": "You",
    "customerPortal.handover.reporter.staff": "The company",

    "customerPortal.handover.blocker.contract_missing":
      "There is no signed contract yet — please contact your manager.",
    "customerPortal.handover.blocker.payment_outstanding": "The remaining amount has to be paid.",
    "customerPortal.handover.blocker.payment_overdue": "The overdue instalment has to be paid.",
    "customerPortal.handover.blocker.construction_not_ready":
      "Construction has not reached the required readiness yet.",
    "customerPortal.handover.blocker.documents_missing": "The required documents are incomplete.",
    "customerPortal.handover.blocker.open_defects": "There are findings that are not fixed yet.",
  },
};
