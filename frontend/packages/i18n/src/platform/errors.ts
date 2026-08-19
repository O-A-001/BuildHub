// Матни хатоҳои консоли платформа — калид бо `code`-и backend
// (`platform.errors.<code>`).
//
// *** ЧАРО МАТНҲО «ЧӢ КОР КУНАМ»-РО МЕГӮЯНД ***
// Ҳамаи ин кодҳо ба амали ошкори оператор мувофиқанд: 409 маънои «касе
// пештар ҳамин корро кард» дорад, 422-и сабаб маънои «майдонро пур кун», ва
// `platform_mfa_required` маънои «2FA-ро фаъол кун»-ро. Матни умумии
// «дастрасӣ манъ аст» оператори платформаро ба лог мефиристод, дар ҳоле ки
// ҷавоб дар ҳамон экран буд.
//
// *** ДУ ҲОЛАТИ ХОСИ ДАРВОЗА ***
// `not_found` дар ин домен маънои «сабт нест»-ро НАДОРАД: дарвозаи
// `IsPlatformStaff` барои корбари бе узвияти платформа ошкоро 404 мепартояд,
// то худи МАВҶУДИЯТи консол пинҳон монад. Аз ин рӯ калиди ҷудо
// (`platform.errors.accessDenied404`) ҳаст ва саҳифаи login маҳз онро нишон
// медиҳад — на «сервер вайрон шуд».

import type { PlatformNamespace } from "./types";

export const errors: PlatformNamespace = {
  tg: {
    // --- кодҳои домен (`PLATFORM_ERROR_CLASSES`) ---
    "platform.errors.platform_access_denied":
      "Нақши шумо ба ин бахши консол дастрасӣ надорад.",
    "platform.errors.platform_role_invalid":
      "Нақши платформавии шумо эътибор надорад. Ба маъмури платформа муроҷиат кунед.",
    "platform.errors.platform_mfa_required":
      "Барои консоли платформа тасдиқи дуқадама (2FA) ҲАТМИСТ. Онро дар профили худ фаъол кунед ва аз нав ворид шавед.",
    "platform.errors.company_suspension_reason_required":
      "Сабаб холӣ буда наметавонад — онро нависед.",
    "platform.errors.company_already_suspended":
      "Ширкат аллакай боздошта шудааст. Саҳифаро нав кунед.",
    "platform.errors.company_not_suspended":
      "Ширкат боздошта нашудааст — барқарорсозӣ маъно надорад. Саҳифаро нав кунед.",
    "platform.errors.impersonation_not_allowed":
      "Кушодани сессия ба ин корбар иҷозат дода намешавад.",
    "platform.errors.impersonation_session_expired": "Мӯҳлати сессияи дастгирӣ гузашт.",
    "platform.errors.impersonation_read_only":
      "Сессияи дастгирӣ танҳо-хониш аст — навиштан манъ.",
    "platform.errors.support_session_restricted":
      "Ин бахш дар сессияи дастгирӣ дастрас нест.",
    "platform.errors.support_session_reason_required":
      "Барои кушодани сессия сабаб ҲАТМИСТ.",
    "platform.errors.support_session_ttl_invalid":
      "Мӯҳлат бояд аз 1 то 60 дақиқа бошад.",

    // --- каталоги планҳо (11.18) ---
    "platform.errors.plan_feature_unknown":
      "Калиди ношиноси имконият ё ҳудуд: он дар реестри код нест. Рӯйхати иҷозатшуда дар поён нишон дода мешавад.",
    "platform.errors.plan_not_found": "Чунин план ёфт нашуд.",

    // --- мутатсияи биллинги платформа (17.2) ---
    //
    // *** ЧАРО ИН ЧОР КОД ДАР `PLATFORM_ERROR_CLASSES` НЕСТАНД ***
    // Онҳо дар `apps/common/exceptions.py` мезиянд ва домени ОБУНА низ
    // ҳамонҳоро мепартояд — рӯйхати `errors_platform.py` танҳо кодҳои ХОСИ
    // платформа аст. Вале консол ҳар чорро ВОҚЕАН мебинад, пас матн ҲАТМИСТ.
    "platform.errors.saas_stale_version":
      "Ин обунаро корбари дигар тағйир дод. Саҳифаро нав кунед ва амалро такрор намоед — версияи кӯҳна пӯшонида намешавад.",
    "platform.errors.downgrade_usage_exceeded":
      "Истифодаи ҷории ширкат аз ҳадди плани нав зиёд аст. Рӯйхати ҳудудҳои вайроншуда дар поён аст.",
    "platform.errors.billing_payment_already_processed":
      "Ин пардохт аллакай сабт шудааст (ҳамон рақами амалиёт). Такрор пули дукарата намесозад.",
    "platform.errors.billing_invoice_already_paid":
      "Ҳисобнома аллакай пардохт шудааст ва тағйир намеёбад.",
    // Ҳамон сабаб: инҳо низ аз домени обуна меоянд. Пас аз сахттар шудани
    // қоидаҳои dunning (Phase 18) консол ҳар дуро ВОҚЕАН мебинад — бе ин ду
    // сатр `platformErrorKey()` ба `platform.common.error` мегузашт ва
    // оператор ба ҷои сабаби аниқ «Хатогӣ рӯй дод»-и умумӣ медид.
    "platform.errors.subscription_payment_required":
      "Обунаи боздошташуда танҳо пас аз пардохти воқеӣ барқарор мешавад. Пардохтро сабт кунед — обуна худ ба худ фаъол мегардад.",
    "platform.errors.subscription_unpaid_invoices":
      "Ҳисобномаи пардохтнашуда мавҷуд аст. Аввал онро пӯшед, баъд обунаро барқарор кунед.",
    "platform.errors.subscription_not_live":
      "Плани обунаи бекоршуда ё мӯҳлаташ гузашта иваз намешавад. Аввал обунаро барқарор кунед.",
    // Ҳамон сабаб: `record_manual_payment`-и консол ба `record_payment`-и
    // домени обуна меравад ва се РАДи он бевосита ба оператор мерасад
    // (`services_billing.py:485–505`). Бе ин се сатр варақаи бонкии дастӣ ба
    // ҷои сабаби аниқ «Хатогӣ рӯй дод»-и умумиро медод.
    "platform.errors.billing_invoice_not_found":
      "Ҳисобнома ёфт нашуд ё ба ширкати дигар тааллуқ дорад. Рӯйхатро нав кунед.",
    "platform.errors.billing_invoice_not_payable":
      "Ҳолати ҷории ҳисобнома пардохтро қабул намекунад (лоиҳа ё бекоршуда). Аввал ҳисобномаро барорид ё ҳисобномаи дигарро интихоб кунед.",
    "platform.errors.billing_currency_mismatch":
      "Асъори пардохт ба асъори ҳисобнома баробар нест. Варақаро бо ҳамон асъори ҳисобнома сабт кунед — вагарна маблағҳо ғалат ҷамъ мешаванд.",

    // --- ҳолатҳои дарвоза ---
    "platform.errors.accessDenied404":
      "Шумо ба консоли платформа дастрасӣ надоред. Ин хатои система нест.",
    "platform.errors.sessionExpired": "Сессия тамом шуд. Аз нав ворид шавед.",

    // --- кодҳои умумии транспорт ---
    "platform.errors.authentication_required": "Аутентификатсия лозим аст.",
    "platform.errors.invalid_credentials": "Логин ё парол нодуруст аст.",
    "platform.errors.mfa_required": "Рамзи 2FA-ро ворид кунед.",
    "platform.errors.otp_invalid": "Рамзи яквақта нодуруст аст.",
    "platform.errors.otp_expired": "Мӯҳлати рамз гузашт.",
    "platform.errors.account_inactive": "Ҳисоб фаъол нест.",
    "platform.errors.permission_denied": "Иҷозат дода нашуд.",
    "platform.errors.not_found": "Ёфт нашуд.",
    "platform.errors.validation_error": "Маълумот нодуруст аст.",
    "platform.errors.conflict": "Сабт аз ҷониби корбари дигар тағйир ёфт.",
    "platform.errors.rate_limited": "Хеле зиёд дархост; лутфан интизор шавед.",
    "platform.errors.rate_limit_exceeded": "Хеле зиёд дархост; лутфан интизор шавед.",
    "platform.errors.network_error": "Пайвасти шабака нест.",
    "platform.errors.internal_error": "Хатои дохилӣ.",
    "platform.errors.unknown": "Хатои номаълум.",
  },

  ru: {
    "platform.errors.platform_access_denied": "Ваша роль не даёт доступ к этому разделу консоли.",
    "platform.errors.platform_role_invalid":
      "Ваша платформенная роль недействительна. Обратитесь к администратору платформы.",
    "platform.errors.platform_mfa_required":
      "Для консоли платформы ОБЯЗАТЕЛЬНА двухфакторная аутентификация (2FA). Включите её в профиле и войдите заново.",
    "platform.errors.company_suspension_reason_required": "Причина не может быть пустой — укажите её.",
    "platform.errors.company_already_suspended":
      "Компания уже приостановлена. Обновите страницу.",
    "platform.errors.company_not_suspended":
      "Компания не приостановлена — восстанавливать нечего. Обновите страницу.",
    "platform.errors.impersonation_not_allowed":
      "Открыть сессию для этого пользователя нельзя.",
    "platform.errors.impersonation_session_expired": "Срок сессии поддержки истёк.",
    "platform.errors.impersonation_read_only":
      "Сессия поддержки только для чтения — запись запрещена.",
    "platform.errors.support_session_restricted":
      "Этот раздел недоступен в сессии поддержки.",
    "platform.errors.support_session_reason_required":
      "Для открытия сессии причина ОБЯЗАТЕЛЬНА.",
    "platform.errors.support_session_ttl_invalid": "Срок должен быть от 1 до 60 минут.",

    "platform.errors.plan_feature_unknown":
      "Неизвестный ключ возможности или лимита: его нет в реестре кода. Список допустимых ключей показан ниже.",
    "platform.errors.plan_not_found": "Такой план не найден.",

    "platform.errors.saas_stale_version":
      "Эту подписку изменил другой пользователь. Обновите страницу и повторите действие — устаревшая версия не перезапишет чужую правку.",
    "platform.errors.downgrade_usage_exceeded":
      "Текущее потребление компании превышает лимиты нового плана. Список нарушенных лимитов показан ниже.",
    "platform.errors.billing_payment_already_processed":
      "Этот платёж уже записан (тот же номер операции). Повтор не создаёт двойного списания.",
    "platform.errors.billing_invoice_already_paid":
      "Счёт уже оплачен и не может быть изменён.",
    "platform.errors.subscription_payment_required":
      "Приостановленная подписка восстанавливается только после реального платежа. Запишите платёж — подписка активируется сама.",
    "platform.errors.subscription_unpaid_invoices":
      "Есть неоплаченный счёт. Сначала закройте его, затем восстанавливайте подписку.",
    "platform.errors.subscription_not_live":
      "План отменённой или истёкшей подписки не меняется. Сначала восстановите подписку.",
    "platform.errors.billing_invoice_not_found":
      "Счёт не найден или принадлежит другой компании. Обновите список.",
    "platform.errors.billing_invoice_not_payable":
      "Текущий статус счёта не допускает оплату (черновик или аннулирован). Сначала выставьте счёт или выберите другой.",
    "platform.errors.billing_currency_mismatch":
      "Валюта платежа не совпадает с валютой счёта. Проведите банковскую выписку в валюте счёта — иначе суммы сложатся неверно.",

    "platform.errors.accessDenied404":
      "У вас нет доступа к консоли платформы. Это не сбой системы.",
    "platform.errors.sessionExpired": "Сессия завершена. Войдите заново.",

    "platform.errors.authentication_required": "Требуется аутентификация.",
    "platform.errors.invalid_credentials": "Неверный логин или пароль.",
    "platform.errors.mfa_required": "Введите код 2FA.",
    "platform.errors.otp_invalid": "Неверный одноразовый код.",
    "platform.errors.otp_expired": "Срок действия кода истёк.",
    "platform.errors.account_inactive": "Учётная запись неактивна.",
    "platform.errors.permission_denied": "Доступ запрещён.",
    "platform.errors.not_found": "Не найдено.",
    "platform.errors.validation_error": "Неверные данные.",
    "platform.errors.conflict": "Запись изменена другим пользователем.",
    "platform.errors.rate_limited": "Слишком много запросов; подождите.",
    "platform.errors.rate_limit_exceeded": "Слишком много запросов; подождите.",
    "platform.errors.network_error": "Нет соединения с сетью.",
    "platform.errors.internal_error": "Внутренняя ошибка.",
    "platform.errors.unknown": "Неизвестная ошибка.",
  },

  en: {
    "platform.errors.platform_access_denied": "Your role has no access to this console section.",
    "platform.errors.platform_role_invalid":
      "Your platform role is not valid. Contact the platform administrator.",
    "platform.errors.platform_mfa_required":
      "The platform console REQUIRES two-factor authentication (2FA). Enable it in your profile and sign in again.",
    "platform.errors.company_suspension_reason_required": "The reason cannot be empty — provide it.",
    "platform.errors.company_already_suspended": "The company is already suspended. Reload the page.",
    "platform.errors.company_not_suspended":
      "The company is not suspended — there is nothing to reactivate. Reload the page.",
    "platform.errors.impersonation_not_allowed":
      "A support session cannot be opened for this user.",
    "platform.errors.impersonation_session_expired": "The support session has expired.",
    "platform.errors.impersonation_read_only":
      "The support session is read-only — writing is forbidden.",
    "platform.errors.support_session_restricted":
      "This area is not available inside a support session.",
    "platform.errors.support_session_reason_required":
      "Opening a session REQUIRES a reason.",
    "platform.errors.support_session_ttl_invalid": "The duration must be between 1 and 60 minutes.",

    "platform.errors.plan_feature_unknown":
      "Unknown feature or limit key: it is not in the code registry. The allowed keys are listed below.",
    "platform.errors.plan_not_found": "No such plan.",

    "platform.errors.saas_stale_version":
      "Another user changed this subscription. Reload the page and retry — a stale version never overwrites someone else's edit.",
    "platform.errors.downgrade_usage_exceeded":
      "The company's current usage exceeds the limits of the new plan. The breached limits are listed below.",
    "platform.errors.billing_payment_already_processed":
      "This payment was already recorded (same transaction id). A retry does not create a double charge.",
    "platform.errors.billing_invoice_already_paid":
      "The invoice is already paid and cannot be changed.",
    "platform.errors.subscription_payment_required":
      "A suspended subscription comes back only after a real payment. Record the payment and it reactivates on its own.",
    "platform.errors.subscription_unpaid_invoices":
      "An unpaid invoice is outstanding. Settle it first, then reactivate the subscription.",
    "platform.errors.subscription_not_live":
      "The plan of a cancelled or expired subscription cannot be changed. Reactivate it first.",
    "platform.errors.billing_invoice_not_found":
      "The invoice was not found or belongs to another company. Refresh the list.",
    "platform.errors.billing_invoice_not_payable":
      "The current invoice status does not accept payment (draft or void). Issue the invoice first, or pick another one.",
    "platform.errors.billing_currency_mismatch":
      "The payment currency does not match the invoice currency. Record the bank entry in the invoice currency — otherwise the totals add up wrong.",

    "platform.errors.accessDenied404":
      "You do not have access to the platform console. This is not a system failure.",
    "platform.errors.sessionExpired": "The session ended. Sign in again.",

    "platform.errors.authentication_required": "Authentication is required.",
    "platform.errors.invalid_credentials": "Wrong login or password.",
    "platform.errors.mfa_required": "Enter the 2FA code.",
    "platform.errors.otp_invalid": "Wrong one-time code.",
    "platform.errors.otp_expired": "The code has expired.",
    "platform.errors.account_inactive": "The account is inactive.",
    "platform.errors.permission_denied": "Access denied.",
    "platform.errors.not_found": "Not found.",
    "platform.errors.validation_error": "Invalid data.",
    "platform.errors.conflict": "The record was changed by another user.",
    "platform.errors.rate_limited": "Too many requests; please wait.",
    "platform.errors.rate_limit_exceeded": "Too many requests; please wait.",
    "platform.errors.network_error": "No network connection.",
    "platform.errors.internal_error": "Internal error.",
    "platform.errors.unknown": "Unknown error.",
  },
};
