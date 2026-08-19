// Матни хатоҳои платформаи SaaS (Phase 11).
//
// *** САРЧАШМАИ РӮЙХАТ ***
// 12 коди ДОМЕНӢ АЙНАН аз блоки «Phase 11: saas platform»-и
// `backend/apps/common/api/errors.py` гирифта шудаанд (ҳамон анкери дақиқ, ки
// худи Python дорад). Рӯйхат дар `__tests__/parity.test.ts` ДАСТӢ такрор
// мешавад; вақте ки `SAAS_DOMAIN_ERROR_CODES` дар `@buildhub/types` пайдо
// шавад, тести қарордоди `api-client` онро бо худи Python дуҷониба муқоиса
// мекунад (ҳамон нақшаи Phase 8/9/10).
//
// *** ЧАРО ДУ КОДИ «STALE» ***
// Транспорт коди умумии `stale_version`-ро мефиристад, вале домени SaaS коди
// худи `saas_stale_version`-ро дорад (409). Ҳарду ҲАМОН маъноро доранд ва
// ҳарду матн мегиранд — вагарна саҳифаи обуна вобаста ба он, ки кадом қабат
// хаторо партофт, як бор паёми фаҳмо ва як бор коди хом нишон медод.
//
// *** ЧАРО МАТНИ ҲАДДИ ПЛАН ҚАДАМИ БАЪДИРО МЕГӮЯД ***
// `plan_limit_reached` ягона хатоест, ки корбар онро ХУДАШ ҳал карда
// метавонад: план такмил дода мешавад. Матн маҳз ҳаминро мегӯяд; рақамҳои
// `details` (`resource/current/limit`) -ро худи UI дар паҳлӯи он нишон
// медиҳад.

import type { SaasNamespace } from "./types";

export const errors: SaasNamespace = {
  tg: {
    // --- 12 коди домении Phase 11 ---
    "saas.errors.plan_not_found": "Чунин план вуҷуд надорад ё аз каталог бароварда шудааст.",
    "saas.errors.plan_limit_reached":
      "Ҳадди плани ҷорӣ пур шуд. Барои идома план такмил дода шавад.",
    "saas.errors.feature_not_available": "Ин имконият дар плани ҷории ширкат фаъол нест.",
    "saas.errors.subscription_required": "Ин амал обунаи фаъолро талаб мекунад.",
    "saas.errors.subscription_expired": "Мӯҳлати обуна гузаштааст.",
    "saas.errors.subscription_not_found": "Обунаи ширкат ёфт нашуд.",
    "saas.errors.trial_expired": "Мӯҳлати санҷишӣ ба охир расид — планро интихоб кунед.",
    "saas.errors.invalid_plan_change":
      "Ин гузариши план иҷозат дода намешавад: плани ҳамон, архившуда ё ноаён.",
    "saas.errors.downgrade_usage_exceeded":
      "Пасткунии план номумкин: истифодаи ҷорӣ аз ҳадди плани нав зиёд аст.",
    "saas.errors.usage_metric_unknown": "Чунин метрикаи истифода дар реестр вуҷуд надорад.",
    "saas.errors.saas_wrong_tenant": "Сабт ба ширкати дигар тааллуқ дорад.",
    "saas.errors.saas_stale_version":
      "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",

    // --- биллинг ва таърихи истифода ---
    //
    // *** ЧАРО ИН БЛОК ЛОЗИМ ШУД ***
    // `saasErrorKey` калиди `saas.errors.<code>`-ро танҳо вақте бармегардонад,
    // ки он ВОҚЕАН тарҷума дошта бошад (`hasTranslation`); вагарна ба
    // `saas.errors.unknown` меафтад. Ҳамаи кодҳои зер аз `billing/…` ва
    // `usage/history/` меоянд — маҳз ҳамон дархостҳое, ки саҳифаи
    // `settings/billing` ҳар бор мефиристад. Бе ин сатрҳо корбар дар экрани
    // ПАРДОХТ «Хатои номаълум» медид ва намедонист, ки чӣ кор кунад.
    //
    // *** ЧАРО ҲАР КОД МАТНИ ҶУДО ДОРАД ***
    // Ҳар яке ба корбар ҚАРОРи дигар мегӯяд: `unavailable` — такрор кун,
    // `rejected` — корти дигар деҳ, `not_payable` — саҳифаро нав кун,
    // `profile_required` — профилро пур кун. Матни умумӣ маҳз ҳамин фарқро
    // нобуд мекард.
    "saas.errors.billing_profile_required":
      "Аввал профили ҳисоббаробаркуниро пур кунед: номи ҳуқуқӣ, РМА ва суроға. Бе онҳо ҳисобнома барорида намешавад.",
    "saas.errors.billing_invoice_not_found":
      "Ҳисобнома ёфт нашуд ё ба ширкати дигар тааллуқ дорад.",
    "saas.errors.billing_invoice_already_paid":
      "Ҳисобнома аллакай пардохт шудааст ва тағйир намеёбад.",
    "saas.errors.billing_invoice_not_payable":
      "Ҳолати ҷории ҳисобнома пардохтро қабул намекунад (лоиҳа ё бекоршуда). Саҳифаро нав кунед ва ҳисобномаи фаъолро интихоб намоед.",
    "saas.errors.billing_payment_already_processed":
      "Ин пардохт аллакай сабт шудааст — такрор пули дукарата намегирад.",
    "saas.errors.billing_payment_provider_unknown":
      "Чунин тарзи пардохт вуҷуд надорад — аз рӯйхати дастрас интихоб кунед.",
    "saas.errors.billing_currency_mismatch":
      "Асъори пардохт ба асъори ҳисобнома баробар нест. Пардохтро маҳз бо асъори ҳисобнома иҷро кунед.",
    "saas.errors.billing_provider_unavailable":
      "Хидмати пардохт ҳоло ҷавоб намедиҳад. Пул гирифта нашуд — каме баъдтар такрор кунед.",
    "saas.errors.billing_provider_rejected":
      "Хидмати пардохт амалро рад кард. Такрори ҳамон дархост ҳамон ҷавобро медиҳад — корти дигар ё тарзи дигари пардохтро санҷед.",
    "saas.errors.billing_provider_currency_unsupported":
      "Ин хидмати пардохт бо асъори ҳисобнома кор намекунад — тарзи дигари пардохтро интихоб кунед.",
    "saas.errors.subscription_unpaid_invoices":
      "Ҳисобномаи пардохтнашуда мавҷуд аст. Аввал онро пардохт кунед — пас аз он обуна барқарор мешавад.",
    "saas.errors.subscription_payment_required":
      "Обунаи боздошташуда танҳо бо пардохти воқеӣ зинда мешавад — ҳисобномаро пардохт кунед.",
    "saas.errors.usage_window_invalid":
      "Ин давраи таърих дастгирӣ намешавад — 30 рӯз, 90 рӯз ё 12 моҳро интихоб кунед.",
    "saas.errors.billing_payment_not_refundable":
      "Ин пардохт баргардонида намешавад: ё ҳанӯз тасдиқ нашудааст, ё аллакай баргардонида шудааст.",

    // --- бақайдгирӣ ва онбординг ---
    // Саҳифаи `onboarding` ҳангоми набудани `details.reason`-и шинос ба
    // `errors.message(error)` мегузарад (`onboarding/page.tsx:350`) — бе ин
    // сатрҳо корбар дар қадами аввалини система «Хатои номаълум» медид.
    "saas.errors.email_verification_required":
      "Аввал почтаи кориро тасдиқ кунед — пайванди тасдиқ ба ҳамон суроға фиристода шудааст.",
    "saas.errors.onboarding_step_invalid":
      "Ин қадам ҳоло иҷро намешавад: шарти воқеии он ҳанӯз қонеъ нашудааст. Аввал қадамҳои пештараро тамом кунед.",
    "saas.errors.onboarding_already_completed":
      "Онбординг аллакай анҷом ёфт — такрори амал лозим нест. Саҳифаро нав кунед.",

    // --- кодҳои МУШТАРАКи транспорт ---
    "saas.errors.stale_version": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "saas.errors.expected_version_required": "Версияи интизорӣ фиристода нашуд. Саҳифаро нав кунед.",
    "saas.errors.invalid_expected_version": "Версияи интизорӣ нодуруст аст.",
    "saas.errors.conflict": "Сабт аз ҷониби корбари дигар тағйир ёфт. Саҳифаро нав кунед.",
    "saas.errors.validation_error": "Маълумот нодуруст аст.",
    "saas.errors.permission_denied": "Иҷозат дода нашуд.",
    "saas.errors.not_found": "Ёфт нашуд.",
    "saas.errors.business_rule_violation": "Қоидаи бизнес вайрон шуд.",
    "saas.errors.cross_tenant_reference": "Истинод ба ширкати дигар иҷозат нест.",
    "saas.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "saas.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",
    "saas.errors.internal_error": "Хатои дохилӣ.",
    "saas.errors.unknown": "Хатои номаълум рӯй дод.",
  },

  ru: {
    "saas.errors.plan_not_found": "Такого плана нет или он выведен из каталога.",
    "saas.errors.plan_limit_reached":
      "Лимит текущего плана исчерпан. Чтобы продолжить, перейдите на старший план.",
    "saas.errors.feature_not_available": "Эта возможность не включена в текущий план компании.",
    "saas.errors.subscription_required": "Действие требует активной подписки.",
    "saas.errors.subscription_expired": "Срок подписки истёк.",
    "saas.errors.subscription_not_found": "Подписка компании не найдена.",
    "saas.errors.trial_expired": "Пробный период завершён — выберите план.",
    "saas.errors.invalid_plan_change":
      "Такая смена плана запрещена: тот же план, архивный или скрытый.",
    "saas.errors.downgrade_usage_exceeded":
      "Переход на младший план невозможен: текущее использование превышает его лимит.",
    "saas.errors.usage_metric_unknown": "Такой метрики использования нет в реестре.",
    "saas.errors.saas_wrong_tenant": "Запись принадлежит другой компании.",
    "saas.errors.saas_stale_version":
      "Запись изменена другим пользователем. Обновите страницу.",

    "saas.errors.billing_profile_required":
      "Сначала заполните платёжный профиль: юридическое наименование, ИНН и адрес. Без них счёт не выставляется.",
    "saas.errors.billing_invoice_not_found": "Счёт не найден или принадлежит другой компании.",
    "saas.errors.billing_invoice_already_paid": "Счёт уже оплачен и не изменяется.",
    "saas.errors.billing_invoice_not_payable":
      "Текущий статус счёта не допускает оплату (черновик или аннулирован). Обновите страницу и выберите действующий счёт.",
    "saas.errors.billing_payment_already_processed":
      "Этот платёж уже зарегистрирован — повтор не спишет деньги дважды.",
    "saas.errors.billing_payment_provider_unknown":
      "Такого способа оплаты нет — выберите один из доступных.",
    "saas.errors.billing_currency_mismatch":
      "Валюта платежа не совпадает с валютой счёта. Оплатите счёт именно в его валюте.",
    "saas.errors.billing_provider_unavailable":
      "Платёжный сервис сейчас не отвечает. Деньги не списаны — повторите чуть позже.",
    "saas.errors.billing_provider_rejected":
      "Платёжный сервис отклонил операцию. Повтор даст тот же ответ — используйте другую карту или другой способ оплаты.",
    "saas.errors.billing_provider_currency_unsupported":
      "Этот платёжный сервис не работает с валютой счёта — выберите другой способ оплаты.",
    "saas.errors.subscription_unpaid_invoices":
      "Есть неоплаченный счёт. Сначала оплатите его — после этого подписка восстановится.",
    "saas.errors.subscription_payment_required":
      "Приостановленная подписка возобновляется только реальной оплатой — оплатите счёт.",
    "saas.errors.usage_window_invalid":
      "Такой период истории не поддерживается — выберите 30 дней, 90 дней или 12 месяцев.",
    "saas.errors.billing_payment_not_refundable":
      "Этот платёж нельзя вернуть: он ещё не подтверждён или уже возвращён.",

    "saas.errors.email_verification_required":
      "Сначала подтвердите рабочую почту — ссылка для подтверждения отправлена на этот адрес.",
    "saas.errors.onboarding_step_invalid":
      "Шаг пока невыполним: его реальное условие ещё не выполнено. Завершите предыдущие шаги.",
    "saas.errors.onboarding_already_completed":
      "Онбординг уже завершён — повторное действие не требуется. Обновите страницу.",

    "saas.errors.stale_version": "Запись изменена другим пользователем. Обновите страницу.",
    "saas.errors.expected_version_required": "Не передана ожидаемая версия. Обновите страницу.",
    "saas.errors.invalid_expected_version": "Некорректная ожидаемая версия.",
    "saas.errors.conflict": "Запись изменена другим пользователем. Обновите страницу.",
    "saas.errors.validation_error": "Неверные данные.",
    "saas.errors.permission_denied": "Доступ запрещён.",
    "saas.errors.not_found": "Не найдено.",
    "saas.errors.business_rule_violation": "Нарушено бизнес-правило.",
    "saas.errors.cross_tenant_reference": "Ссылка на другую компанию запрещена.",
    "saas.errors.rate_limited": "Слишком много запросов; подождите.",
    "saas.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",
    "saas.errors.internal_error": "Внутренняя ошибка.",
    "saas.errors.unknown": "Произошла неизвестная ошибка.",
  },

  en: {
    "saas.errors.plan_not_found": "No such plan, or it has been removed from the catalogue.",
    "saas.errors.plan_limit_reached":
      "The current plan limit is reached. Upgrade the plan to continue.",
    "saas.errors.feature_not_available": "This feature is not enabled on the company plan.",
    "saas.errors.subscription_required": "This action requires an active subscription.",
    "saas.errors.subscription_expired": "The subscription has expired.",
    "saas.errors.subscription_not_found": "The company subscription was not found.",
    "saas.errors.trial_expired": "The trial has ended — choose a plan.",
    "saas.errors.invalid_plan_change":
      "This plan change is not allowed: same, archived or hidden plan.",
    "saas.errors.downgrade_usage_exceeded":
      "Downgrade is impossible: current usage exceeds the limit of the new plan.",
    "saas.errors.usage_metric_unknown": "No such usage metric in the registry.",
    "saas.errors.saas_wrong_tenant": "The record belongs to another company.",
    "saas.errors.saas_stale_version": "The record was changed by another user. Reload the page.",

    "saas.errors.billing_profile_required":
      "Fill in the billing profile first: legal name, tax id and address. No invoice can be issued without them.",
    "saas.errors.billing_invoice_not_found": "The invoice was not found or belongs to another company.",
    "saas.errors.billing_invoice_already_paid": "The invoice is already paid and cannot be changed.",
    "saas.errors.billing_invoice_not_payable":
      "The current invoice status does not accept payment (draft or void). Reload the page and pick an active invoice.",
    "saas.errors.billing_payment_already_processed":
      "This payment is already recorded — retrying will not charge you twice.",
    "saas.errors.billing_payment_provider_unknown":
      "No such payment method — choose one from the available list.",
    "saas.errors.billing_currency_mismatch":
      "The payment currency does not match the invoice currency. Pay the invoice in its own currency.",
    "saas.errors.billing_provider_unavailable":
      "The payment service is not responding right now. Nothing was charged — try again shortly.",
    "saas.errors.billing_provider_rejected":
      "The payment service declined the operation. Retrying returns the same answer — use another card or payment method.",
    "saas.errors.billing_provider_currency_unsupported":
      "This payment service does not handle the invoice currency — choose another payment method.",
    "saas.errors.subscription_unpaid_invoices":
      "There is an unpaid invoice. Settle it first — the subscription is restored afterwards.",
    "saas.errors.subscription_payment_required":
      "A suspended subscription is revived only by a real payment — pay the invoice.",
    "saas.errors.usage_window_invalid":
      "This history window is not supported — choose 30 days, 90 days or 12 months.",
    "saas.errors.billing_payment_not_refundable":
      "This payment cannot be refunded: it is not confirmed yet, or it has already been refunded.",

    "saas.errors.email_verification_required":
      "Verify your work email first — the confirmation link was sent to that address.",
    "saas.errors.onboarding_step_invalid":
      "This step cannot run yet: its real precondition is not met. Finish the earlier steps first.",
    "saas.errors.onboarding_already_completed":
      "Onboarding is already finished — the action is not needed. Reload the page.",

    "saas.errors.stale_version": "The record was changed by another user. Reload the page.",
    "saas.errors.expected_version_required": "Expected version was not sent. Reload the page.",
    "saas.errors.invalid_expected_version": "Invalid expected version.",
    "saas.errors.conflict": "The record was changed by another user. Reload the page.",
    "saas.errors.validation_error": "Invalid data.",
    "saas.errors.permission_denied": "Access denied.",
    "saas.errors.not_found": "Not found.",
    "saas.errors.business_rule_violation": "A business rule was violated.",
    "saas.errors.cross_tenant_reference": "Referencing another company is not allowed.",
    "saas.errors.rate_limited": "Too many requests; please wait.",
    "saas.errors.rate_limit_exceeded": "Too many requests; please wait.",
    "saas.errors.internal_error": "Internal error.",
    "saas.errors.unknown": "An unknown error occurred.",
  },
};
