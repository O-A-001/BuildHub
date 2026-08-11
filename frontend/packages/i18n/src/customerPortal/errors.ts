// Матни хатоҳои портали муштарӣ: 32 коди домении Phase 9
// (`backend/apps/common/api/errors.py`, блоки «Phase 9: customer portal») +
// кодҳои умумии транспорт.
//
// Ҳар код паёми ХУДРО дорад — паёми умумӣ ба ҷои мушаххас манъ аст
// (санҷиш дар `__tests__/parity.test.ts`). Корбар ҳеҷ гоҳ коди хомро
// намебинад. Ҳамин рӯйхат дар
// `api-client/src/customerPortal/__tests__/contract.test.ts` бо худи Python
// дуҷониба муқоиса мешавад.
//
// *** ЗАБОН ***
// Хонанда харидор аст, на корманд. Бинобар ин ҳатто хатоҳои техникӣ бо
// забони рӯзмарра навишта шудаанд ва ҳамеша мегӯянд, ки корбар ЧӢ КОР КУНАД
// («саҳифаро нав кунед», «ба менеҷер занг занед»), на танҳо чӣ шуд.

import type { CustomerPortalNamespace } from "./types";

export const errors: CustomerPortalNamespace = {
  tg: {
    // --- муштарӣ ва дастрасии портал ---
    "customerPortal.errors.customer_not_found": "Ҳисоби шумо ёфт нашуд.",
    "customerPortal.errors.customer_portal_disabled":
      "Кабинети шумо хомӯш карда шудааст. Ба менеҷери худ занг занед.",
    "customerPortal.errors.customer_invitation_invalid":
      "Истиноди даъват нодуруст аст ё аллакай истифода шудааст.",
    "customerPortal.errors.customer_invitation_expired":
      "Мӯҳлати истиноди даъват гузаштааст. Даъвати навро дархост кунед.",
    "customerPortal.errors.customer_already_active":
      "Кабинет аллакай фаъол аст — танҳо ворид шавед.",
    "customerPortal.errors.customer_access_denied": "Ба ин бахш дастрасӣ надоред.",
    "customerPortal.errors.customer_wrong_tenant":
      "Ин маълумот ба ширкати дигар тааллуқ дорад.",
    "customerPortal.errors.customer_stale_version":
      "Маълумот навтар шуд — саҳифаро нав кунед ва такрор кунед.",

    // --- объект (квартира) ва шартнома ---
    "customerPortal.errors.customer_property_not_found": "Квартира ёфт нашуд.",
    "customerPortal.errors.customer_property_access_denied":
      "Ин квартира ба шумо тааллуқ надорад.",
    "customerPortal.errors.customer_contract_not_found": "Шартнома ёфт нашуд.",
    "customerPortal.errors.customer_contract_not_available":
      "Шартнома ҳанӯз барои дидан кушода нашудааст.",

    // --- нақшаи қистҳо ---
    "customerPortal.errors.installment_plan_not_found": "Ҷадвали пардохт ёфт нашуд.",
    "customerPortal.errors.installment_schedule_invalid":
      "Ҷадвали пардохт нодуруст аст. Ба менеҷери худ занг занед.",
    "customerPortal.errors.installment_already_paid": "Ин қист аллакай пардохт шудааст.",
    "customerPortal.errors.installment_overpayment":
      "Маблағ аз қарзи боқимондаи қист зиёд аст.",
    "customerPortal.errors.customer_plan_not_editable":
      "Ҷадвали пардохт дигар тағйир дода намешавад.",

    // --- пардохтҳо ---
    "customerPortal.errors.customer_payment_not_found": "Пардохт ёфт нашуд.",
    "customerPortal.errors.customer_payment_invalid": "Маълумоти пардохт нодуруст аст.",
    "customerPortal.errors.customer_payment_already_reversed":
      "Пардохт аллакай бекор карда шудааст.",
    "customerPortal.errors.payment_proof_invalid":
      "Расид хонда нашуд. Акси равшантар бор кунед.",

    // --- ҳуҷҷатҳо ва рафти сохтмон ---
    "customerPortal.errors.customer_document_not_found": "Ҳуҷҷат ёфт нашуд.",
    "customerPortal.errors.customer_progress_not_published":
      "Маълумоти рафти сохтмон ҳанӯз нашр нашудааст.",

    // --- дархостҳо ---
    "customerPortal.errors.customer_request_not_found": "Дархост ёфт нашуд.",
    "customerPortal.errors.customer_request_transition_invalid":
      "Ин амал бо дархост ҳоло имконнопазир аст.",
    "customerPortal.errors.customer_request_rate_limited":
      "Дархостҳои шумо аз ҳад зиёд шуданд. Каме сабр кунед.",

    // --- супоридани калид (қабул) ва кафолат ---
    "customerPortal.errors.handover_not_ready":
      "Квартира ҳанӯз ба супоридан омода нест.",
    "customerPortal.errors.handover_not_found": "Санади қабул ёфт нашуд.",
    "customerPortal.errors.handover_transition_invalid":
      "Ин амал бо санади қабул ҳоло имконнопазир аст.",
    "customerPortal.errors.customer_handover_already_accepted":
      "Санади қабул аллакай қабул шудааст.",
    "customerPortal.errors.warranty_expired": "Мӯҳлати кафолат гузаштааст.",
    "customerPortal.errors.warranty_request_invalid":
      "Дархости кафолат нодуруст аст — майдонҳоро санҷед.",

    // --- кодҳои умумии транспорт ---
    "customerPortal.errors.stale_version":
      "Маълумот навтар шуд — саҳифаро нав кунед ва такрор кунед.",
    "customerPortal.errors.expected_version_required":
      "Дархост нопурра фиристода шуд. Саҳифаро нав кунед.",
    "customerPortal.errors.invalid_expected_version":
      "Дархост нодуруст фиристода шуд. Саҳифаро нав кунед.",
    "customerPortal.errors.cross_tenant_reference":
      "Ин маълумот ба ширкати дигар тааллуқ дорад.",
    "customerPortal.errors.invalid_state_transition": "Ин амал ҳоло имконнопазир аст.",
    "customerPortal.errors.business_rule_violation":
      "Ин амал бо қоидаҳои ширкат мувофиқ нест.",
    "customerPortal.errors.conflict": "Чунин сабт аллакай ҳаст.",
    "customerPortal.errors.validation_error":
      "Маълумоти воридшуда нодуруст аст — майдонҳоро санҷед.",
    "customerPortal.errors.permission_denied": "Ба ин амал иҷозат надоред.",
    "customerPortal.errors.not_found": "Ёфт нашуд.",
    "customerPortal.errors.internal_error":
      "Хатои сервер. Каме баъдтар аз нав кӯшиш кунед.",
    "customerPortal.errors.rate_limited": "Дархост аз ҳад зиёд — каме сабр кунед.",
    "customerPortal.errors.rate_limit_exceeded": "Ҳадди дархостҳо гузашт.",
    "customerPortal.errors.idempotency_in_progress":
      "Ин дархост аллакай коркард шуда истодааст — натиҷаро интизор шавед.",
    "customerPortal.errors.immutable_record": "Ин сабт тағйир дода намешавад.",
    "customerPortal.errors.unknown": "Хатои номаълум. Аз нав кӯшиш кунед.",
  },

  ru: {
    "customerPortal.errors.customer_not_found": "Ваш профиль не найден.",
    "customerPortal.errors.customer_portal_disabled":
      "Ваш кабинет отключён. Позвоните своему менеджеру.",
    "customerPortal.errors.customer_invitation_invalid":
      "Ссылка приглашения неверна или уже использована.",
    "customerPortal.errors.customer_invitation_expired":
      "Срок ссылки приглашения истёк. Запросите новое приглашение.",
    "customerPortal.errors.customer_already_active":
      "Кабинет уже активирован — просто войдите.",
    "customerPortal.errors.customer_access_denied": "У вас нет доступа к этому разделу.",
    "customerPortal.errors.customer_wrong_tenant":
      "Эти данные относятся к другой компании.",
    "customerPortal.errors.customer_stale_version":
      "Данные обновились — обновите страницу и повторите.",

    "customerPortal.errors.customer_property_not_found": "Квартира не найдена.",
    "customerPortal.errors.customer_property_access_denied":
      "Эта квартира вам не принадлежит.",
    "customerPortal.errors.customer_contract_not_found": "Договор не найден.",
    "customerPortal.errors.customer_contract_not_available":
      "Договор пока не открыт для просмотра.",

    "customerPortal.errors.installment_plan_not_found": "График платежей не найден.",
    "customerPortal.errors.installment_schedule_invalid":
      "График платежей неверен. Позвоните своему менеджеру.",
    "customerPortal.errors.installment_already_paid": "Этот платёж уже оплачен.",
    "customerPortal.errors.installment_overpayment":
      "Сумма больше остатка по платежу.",
    "customerPortal.errors.customer_plan_not_editable":
      "График платежей больше нельзя изменить.",

    "customerPortal.errors.customer_payment_not_found": "Платёж не найден.",
    "customerPortal.errors.customer_payment_invalid": "Данные платежа неверны.",
    "customerPortal.errors.customer_payment_already_reversed":
      "Платёж уже отменён.",
    "customerPortal.errors.payment_proof_invalid":
      "Квитанцию не удалось прочитать. Загрузите более чёткое фото.",

    "customerPortal.errors.customer_document_not_found": "Документ не найден.",
    "customerPortal.errors.customer_progress_not_published":
      "Ход строительства ещё не опубликован.",

    "customerPortal.errors.customer_request_not_found": "Обращение не найдено.",
    "customerPortal.errors.customer_request_transition_invalid":
      "Это действие с обращением сейчас невозможно.",
    "customerPortal.errors.customer_request_rate_limited":
      "Слишком много обращений. Подождите немного.",

    "customerPortal.errors.handover_not_ready":
      "Квартира ещё не готова к приёмке.",
    "customerPortal.errors.handover_not_found": "Акт приёмки не найден.",
    "customerPortal.errors.handover_transition_invalid":
      "Это действие с актом приёмки сейчас невозможно.",
    "customerPortal.errors.customer_handover_already_accepted":
      "Акт приёмки уже принят.",
    "customerPortal.errors.warranty_expired": "Срок гарантии истёк.",
    "customerPortal.errors.warranty_request_invalid":
      "Гарантийная заявка неверна — проверьте поля.",

    "customerPortal.errors.stale_version":
      "Данные обновились — обновите страницу и повторите.",
    "customerPortal.errors.expected_version_required":
      "Запрос отправлен не полностью. Обновите страницу.",
    "customerPortal.errors.invalid_expected_version":
      "Запрос отправлен неверно. Обновите страницу.",
    "customerPortal.errors.cross_tenant_reference":
      "Эти данные относятся к другой компании.",
    "customerPortal.errors.invalid_state_transition": "Это действие сейчас невозможно.",
    "customerPortal.errors.business_rule_violation":
      "Действие не соответствует правилам компании.",
    "customerPortal.errors.conflict": "Такая запись уже есть.",
    "customerPortal.errors.validation_error":
      "Введённые данные неверны — проверьте поля.",
    "customerPortal.errors.permission_denied": "У вас нет прав на это действие.",
    "customerPortal.errors.not_found": "Не найдено.",
    "customerPortal.errors.internal_error": "Ошибка сервера. Попробуйте чуть позже.",
    "customerPortal.errors.rate_limited": "Слишком много запросов — подождите немного.",
    "customerPortal.errors.rate_limit_exceeded": "Лимит запросов превышен.",
    "customerPortal.errors.idempotency_in_progress":
      "Этот запрос уже обрабатывается — дождитесь результата.",
    "customerPortal.errors.immutable_record": "Эту запись нельзя изменить.",
    "customerPortal.errors.unknown": "Неизвестная ошибка. Попробуйте снова.",
  },

  en: {
    "customerPortal.errors.customer_not_found": "Your account was not found.",
    "customerPortal.errors.customer_portal_disabled":
      "Your portal is switched off. Call your manager.",
    "customerPortal.errors.customer_invitation_invalid":
      "The invitation link is not valid or was already used.",
    "customerPortal.errors.customer_invitation_expired":
      "The invitation link has expired. Ask for a new invitation.",
    "customerPortal.errors.customer_already_active":
      "The portal is already active — just sign in.",
    "customerPortal.errors.customer_access_denied": "You have no access to this section.",
    "customerPortal.errors.customer_wrong_tenant":
      "This data belongs to another company.",
    "customerPortal.errors.customer_stale_version":
      "The data changed — refresh the page and try again.",

    "customerPortal.errors.customer_property_not_found": "Apartment not found.",
    "customerPortal.errors.customer_property_access_denied":
      "This apartment is not yours.",
    "customerPortal.errors.customer_contract_not_found": "Contract not found.",
    "customerPortal.errors.customer_contract_not_available":
      "The contract is not open for viewing yet.",

    "customerPortal.errors.installment_plan_not_found": "Payment schedule not found.",
    "customerPortal.errors.installment_schedule_invalid":
      "The payment schedule is invalid. Call your manager.",
    "customerPortal.errors.installment_already_paid":
      "This instalment is already paid.",
    "customerPortal.errors.installment_overpayment":
      "The amount is larger than the remaining balance.",
    "customerPortal.errors.customer_plan_not_editable":
      "The payment schedule can no longer be changed.",

    "customerPortal.errors.customer_payment_not_found": "Payment not found.",
    "customerPortal.errors.customer_payment_invalid": "The payment data is invalid.",
    "customerPortal.errors.customer_payment_already_reversed":
      "The payment was already reversed.",
    "customerPortal.errors.payment_proof_invalid":
      "The receipt could not be read. Upload a clearer photo.",

    "customerPortal.errors.customer_document_not_found": "Document not found.",
    "customerPortal.errors.customer_progress_not_published":
      "Construction progress is not published yet.",

    "customerPortal.errors.customer_request_not_found": "Request not found.",
    "customerPortal.errors.customer_request_transition_invalid":
      "That action on the request is not possible now.",
    "customerPortal.errors.customer_request_rate_limited":
      "Too many requests from you. Wait a moment.",

    "customerPortal.errors.handover_not_ready":
      "The apartment is not ready for handover yet.",
    "customerPortal.errors.handover_not_found": "Handover record not found.",
    "customerPortal.errors.handover_transition_invalid":
      "That action on the handover record is not possible now.",
    "customerPortal.errors.customer_handover_already_accepted":
      "The handover was already accepted.",
    "customerPortal.errors.warranty_expired": "The warranty period has ended.",
    "customerPortal.errors.warranty_request_invalid":
      "The warranty request is invalid — check the fields.",

    "customerPortal.errors.stale_version":
      "The data changed — refresh the page and try again.",
    "customerPortal.errors.expected_version_required":
      "The request was incomplete. Refresh the page.",
    "customerPortal.errors.invalid_expected_version":
      "The request was malformed. Refresh the page.",
    "customerPortal.errors.cross_tenant_reference":
      "This data belongs to another company.",
    "customerPortal.errors.invalid_state_transition": "This action is not possible now.",
    "customerPortal.errors.business_rule_violation":
      "The action does not match the company's rules.",
    "customerPortal.errors.conflict": "Such a record already exists.",
    "customerPortal.errors.validation_error":
      "The submitted data is invalid — check the fields.",
    "customerPortal.errors.permission_denied": "You lack permission for this action.",
    "customerPortal.errors.not_found": "Not found.",
    "customerPortal.errors.internal_error": "Server error. Try again a bit later.",
    "customerPortal.errors.rate_limited": "Too many requests — wait a moment.",
    "customerPortal.errors.rate_limit_exceeded": "Request limit exceeded.",
    "customerPortal.errors.idempotency_in_progress":
      "This request is already being processed — wait for the result.",
    "customerPortal.errors.immutable_record": "This record cannot be changed.",
    "customerPortal.errors.unknown": "Unknown error. Please try again.",
  },
};
