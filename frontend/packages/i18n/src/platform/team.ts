// Дастаи платформа (`PlatformMembership`) ва журнали аудити платформа.
//
// *** ЧАРО ДУ БАХШ ДАР ЯК NAMESPACE ***
// Ҳарду хурданд (ҳар кадом як экрани ҷадвалӣ) ва ҳарду ба ЯК савол ҷавоб
// медиҳанд: «кӣ дар платформа чӣ кор кард?». Ҷудо кардани онҳо ду файли
// бисту чандсатра месохт ва ҷадвали префиксҳои parity-ро бе фоида дароз
// мекард. Префиксҳо ҳамоно ҶУДОанд (`platform.team.` ва `platform.audit.`),
// бинобар ин соҳибият дар тест ошкор мемонад.

import type { PlatformNamespace } from "./types";

export const team: PlatformNamespace = {
  tg: {
    // --- даста ---
    "platform.team.title": "Дастаи платформа",
    "platform.team.subtitle":
      "Ҳақи платформа танҳо аз ин ҷо дода мешавад ва танҳо маъмури калон онро дода метавонад.",
    "platform.team.column.email": "Почта",
    "platform.team.column.role": "Нақш",
    "platform.team.column.state": "Ҳолат",
    "platform.team.column.grantedAt": "Дода шуд",
    "platform.team.column.revokedAt": "Бекор шуд",
    "platform.team.column.note": "Эзоҳ",
    "platform.team.state.live": "Фаъол",
    "platform.team.state.revoked": "Бекоршуда",
    "platform.team.filter.activeOnly": "Танҳо фаъол",

    "platform.team.form.title": "Додани ҳақи платформа",
    "platform.team.form.userId": "Корбар (UUID)",
    // *** ЧАРО ИН ЯГОНА МАЙДОНИ ДАСТИИ БОҚИМОНДА АСТ ***
    // Backend ҳеҷ endpoint-и ҷустуҷӯи корбари ГЛОБАЛӢ надорад: `/memberships/`
    // дар доираи як tenant кор мекунад ва консол tenant надорад. Интихобгар
    // сохтан маънои дархости номавҷудро медошт. Матн ошкоро мегӯяд, ки рамзро
    // аз куҷо гирифтан мумкин аст.
    "platform.team.form.userIdHint":
      "Рамзро аз бахши «Корбарон»-и саҳифаи ширкат нусхабардорӣ кунед.",
    "platform.team.form.role": "Нақш",
    "platform.team.form.note": "Эзоҳ",
    "platform.team.form.submit": "Додан",
    "platform.team.form.submitting": "Фиристода истодааст…",
    "platform.team.form.success": "Ҳақи платформа дода шуд.",
    "platform.team.revoke.action": "Бекор кардан",
    "platform.team.revoke.success": "Узвият бекор карда шуд.",

    // --- аудит ---
    "platform.audit.title": "Аудити платформа",
    "platform.audit.subtitle":
      "Рӯйдодҳои сатҳи платформа ва сессияҳои дастгирӣ. Журнали дохилии ширкат ин ҷо нест.",
    "platform.audit.column.occurredAt": "Вақт",
    "platform.audit.column.action": "Амал",
    "platform.audit.column.severity": "Дараҷа",
    "platform.audit.column.source": "Манбаъ",
    "platform.audit.column.company": "Ширкат",
    "platform.audit.column.actor": "Иҷрокунанда",
    "platform.audit.column.entity": "Объект",
    "platform.audit.column.reason": "Сабаб",
    "platform.audit.filter.action": "Амал",
    "platform.audit.filter.severity": "Дараҷа",
    // Интихобгар шуд — оператор дигар UUID-ро дастӣ намедарорад.
    "platform.audit.filter.company": "Ширкат",
    "platform.audit.noCompany": "Бе ширкат",

    "platform.auditSource.platform": "Консоли платформа",
    "platform.auditSource.impersonation": "Сессияи дастгирӣ",
    "platform.auditSeverity.info": "Иттилоот",
    "platform.auditSeverity.notice": "Огоҳӣ",
    "platform.auditSeverity.warning": "Ҳушдор",
    "platform.auditSeverity.critical": "Бӯҳронӣ",
  },

  ru: {
    "platform.team.title": "Команда платформы",
    "platform.team.subtitle":
      "Права платформы выдаются только отсюда и только супер-администратором.",
    "platform.team.column.email": "Почта",
    "platform.team.column.role": "Роль",
    "platform.team.column.state": "Состояние",
    "platform.team.column.grantedAt": "Выдано",
    "platform.team.column.revokedAt": "Отозвано",
    "platform.team.column.note": "Заметка",
    "platform.team.state.live": "Активно",
    "platform.team.state.revoked": "Отозвано",
    "platform.team.filter.activeOnly": "Только активные",

    "platform.team.form.title": "Выдать право платформы",
    "platform.team.form.userId": "Пользователь (UUID)",
    "platform.team.form.userIdHint":
      "Скопируйте идентификатор из вкладки «Пользователи» на странице компании.",
    "platform.team.form.role": "Роль",
    "platform.team.form.note": "Заметка",
    "platform.team.form.submit": "Выдать",
    "platform.team.form.submitting": "Отправка…",
    "platform.team.form.success": "Право платформы выдано.",
    "platform.team.revoke.action": "Отозвать",
    "platform.team.revoke.success": "Членство отозвано.",

    "platform.audit.title": "Аудит платформы",
    "platform.audit.subtitle":
      "События уровня платформы и сессий поддержки. Внутреннего журнала компании здесь нет.",
    "platform.audit.column.occurredAt": "Время",
    "platform.audit.column.action": "Действие",
    "platform.audit.column.severity": "Уровень",
    "platform.audit.column.source": "Источник",
    "platform.audit.column.company": "Компания",
    "platform.audit.column.actor": "Исполнитель",
    "platform.audit.column.entity": "Объект",
    "platform.audit.column.reason": "Причина",
    "platform.audit.filter.action": "Действие",
    "platform.audit.filter.severity": "Уровень",
    "platform.audit.filter.company": "Компания",
    "platform.audit.noCompany": "Без компании",

    "platform.auditSource.platform": "Консоль платформы",
    "platform.auditSource.impersonation": "Сессия поддержки",
    "platform.auditSeverity.info": "Информация",
    "platform.auditSeverity.notice": "Уведомление",
    "platform.auditSeverity.warning": "Предупреждение",
    "platform.auditSeverity.critical": "Критично",
  },

  en: {
    "platform.team.title": "Platform team",
    "platform.team.subtitle":
      "Platform rights are granted only here, and only by a super admin.",
    "platform.team.column.email": "Email",
    "platform.team.column.role": "Role",
    "platform.team.column.state": "State",
    "platform.team.column.grantedAt": "Granted",
    "platform.team.column.revokedAt": "Revoked",
    "platform.team.column.note": "Note",
    "platform.team.state.live": "Active",
    "platform.team.state.revoked": "Revoked",
    "platform.team.filter.activeOnly": "Active only",

    "platform.team.form.title": "Grant a platform right",
    "platform.team.form.userId": "User (UUID)",
    "platform.team.form.userIdHint":
      "Copy the id from the Users tab on the company page.",
    "platform.team.form.role": "Role",
    "platform.team.form.note": "Note",
    "platform.team.form.submit": "Grant",
    "platform.team.form.submitting": "Submitting…",
    "platform.team.form.success": "The platform right was granted.",
    "platform.team.revoke.action": "Revoke",
    "platform.team.revoke.success": "The membership was revoked.",

    "platform.audit.title": "Platform audit",
    "platform.audit.subtitle":
      "Platform-level and support-session events. The company's internal log is not here.",
    "platform.audit.column.occurredAt": "Time",
    "platform.audit.column.action": "Action",
    "platform.audit.column.severity": "Severity",
    "platform.audit.column.source": "Source",
    "platform.audit.column.company": "Company",
    "platform.audit.column.actor": "Actor",
    "platform.audit.column.entity": "Entity",
    "platform.audit.column.reason": "Reason",
    "platform.audit.filter.action": "Action",
    "platform.audit.filter.severity": "Severity",
    "platform.audit.filter.company": "Company",
    "platform.audit.noCompany": "No company",

    "platform.auditSource.platform": "Platform console",
    "platform.auditSource.impersonation": "Support session",
    "platform.auditSeverity.info": "Info",
    "platform.auditSeverity.notice": "Notice",
    "platform.auditSeverity.warning": "Warning",
    "platform.auditSeverity.critical": "Critical",
  },
};
