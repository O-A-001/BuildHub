// Матни саҳифаи ОММАВИИ «бекор кардани обуна» — `notifications.unsubscribe.*`.
//
// *** ЧАРО ИН NAMESPACE ПАЙДО ШУД ***
//
// Мактуби МАРКЕТИНГӢ ба гиранда мегуфт «аз истиноди «бекор кардани обуна»
// истифода баред» — вале ҳеҷ истинод вуҷуд надошт: матни қолаб ҳеҷ
// ҷойгирандаи URL надошт, токен ҳеҷ гоҳ дода намешуд ва дар frontend ҳеҷ
// саҳифаи мувофиқ набуд. Сарҳади backend бошад ЗИНДА буд
// (`GET /notifications/unsubscribe/?token=…` → `{"valid": false}`). Яъне ҳар
// гирандаи эълони оммавӣ дастури ИҶРОНАШАВАНДА мегирифт — хатари ҳуқуқӣ
// (GDPR/CAN-SPAM), на нуқси ороишӣ.
//
// *** ЧАРО МАТН ҲЕҶ МАЪЛУМОТИ ШАХСӢ ВАЪДА НАМЕДИҲАД ***
//
// Саҳифа бе auth кушода мешавад ва истинод метавонад ба даст афтад (форвард,
// log-и почта, таърихи браузер). Ҷавоби сервер қасдан танҳо ду байрақ дорад ва
// на e-mail, на номи ширкатро бармегардонад — ниг.
// `services_consent.confirm_unsubscribe_token`. Матн низ ҳамон қоидаро риоя
// мекунад: ҳеҷ ҷо «шумо, фалонӣ» навишта намешавад.
//
// *** ЧАРО ДУ ЗИНА (тасдиқ → тугма) ***
//
// Сканери зиддивируси почта ва пешбор кардани истинод дар мизоҷи почта ҳар
// `GET`-ро худ ба худ мекушоянд. Агар кушодани саҳифа обунаро бекор мекард,
// одам бе хости худ аз ҳама хабарҳо маҳрум мешуд. Аз ин рӯ саҳифа аввал
// ТАНҲО тасдиқ мекунад ва амали воқеӣ танҳо пас аз клики ошкор меравад.

import type { NotificationsNamespace } from "./types";

export const unsubscribe: NotificationsNamespace = {
  tg: {
    "notifications.unsubscribe.title": "Бекор кардани обунаи хабарнома",
    "notifications.unsubscribe.checking": "Истинод санҷида мешавад…",
    "notifications.unsubscribe.intro":
      "Пас аз тасдиқ шумо дигар хабарҳои таблиғотии ин ширкатро намегиред.",
    "notifications.unsubscribe.keepsTransactional":
      "Паёмҳои хидматӣ — ҳисобнома, тасдиқи пардохт ва огоҳиномаи ҳуқуқӣ — ҳамоно мерасанд.",
    "notifications.unsubscribe.action": "Обунаро бекор кардан",
    "notifications.unsubscribe.pending": "Иҷро шуда истодааст…",
    "notifications.unsubscribe.done": "Обуна бекор карда шуд.",
    "notifications.unsubscribe.already": "Обунаи шумо аллакай бекор карда шудааст.",
    "notifications.unsubscribe.invalid": "Ин истинод кор намекунад",
    "notifications.unsubscribe.invalidHint":
      "Метавонад истинод нопурра нусхабардорӣ шуда бошад. Матни пурраи истинодро аз мактуб кушоед ё ба фиристанда муроҷиат кунед.",
    "notifications.unsubscribe.missingToken": "Истинод токен надорад",
    "notifications.unsubscribe.failed":
      "Дархост иҷро нашуд. Пас аз чанд лаҳза бори дигар кӯшиш кунед.",
  },
  ru: {
    "notifications.unsubscribe.title": "Отписка от рассылки",
    "notifications.unsubscribe.checking": "Проверяем ссылку…",
    "notifications.unsubscribe.intro":
      "После подтверждения вы больше не будете получать рекламные рассылки этой компании.",
    "notifications.unsubscribe.keepsTransactional":
      "Служебные сообщения — счета, подтверждения платежей и юридические уведомления — продолжат приходить.",
    "notifications.unsubscribe.action": "Отписаться",
    "notifications.unsubscribe.pending": "Выполняется…",
    "notifications.unsubscribe.done": "Подписка отменена.",
    "notifications.unsubscribe.already": "Вы уже отписаны.",
    "notifications.unsubscribe.invalid": "Ссылка не работает",
    "notifications.unsubscribe.invalidHint":
      "Возможно, ссылка скопирована не полностью. Откройте её целиком из письма или свяжитесь с отправителем.",
    "notifications.unsubscribe.missingToken": "В ссылке нет токена",
    "notifications.unsubscribe.failed": "Запрос не выполнен. Попробуйте ещё раз через минуту.",
  },
  en: {
    "notifications.unsubscribe.title": "Unsubscribe from the mailing list",
    "notifications.unsubscribe.checking": "Checking the link…",
    "notifications.unsubscribe.intro":
      "After you confirm, you will no longer receive marketing messages from this company.",
    "notifications.unsubscribe.keepsTransactional":
      "Service messages — invoices, payment confirmations and legal notices — will still be delivered.",
    "notifications.unsubscribe.action": "Unsubscribe",
    "notifications.unsubscribe.pending": "Working…",
    "notifications.unsubscribe.done": "You have been unsubscribed.",
    "notifications.unsubscribe.already": "You are already unsubscribed.",
    "notifications.unsubscribe.invalid": "This link does not work",
    "notifications.unsubscribe.invalidHint":
      "The link may have been copied only partially. Open the full link from the email or contact the sender.",
    "notifications.unsubscribe.missingToken": "The link carries no token",
    "notifications.unsubscribe.failed": "The request failed. Please try again in a minute.",
  },
};
