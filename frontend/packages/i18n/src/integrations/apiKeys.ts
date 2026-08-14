// Матни саҳифаи КАЛИДҲОИ API (Phase 12).
//
// *** МУҲИМТАРИН МАТНИ ИН ФАЙЛ — ЭКРАНИ СИРРИ ЯКДАФЪАИНА ***
// Он ба корбар як чизро мегӯяд, ки дигар ҳеҷ ҷо гуфта намешавад: калид ДАР ИН
// ЛАҲЗА ва ТАНҲО ҲОЗИР дида мешавад. Дар база танҳо `sha256` мемонад, бинобар
// ин «баъдтар нигоҳ мекунам» вуҷуд надорад. Матн ин ҷумларо ошкоро мегӯяд,
// на бо ишора.

import type { IntegrationsNamespace } from "./types";

export const apiKeys: IntegrationsNamespace = {
  tg: {
    "integrations.apiKeys.title": "Калидҳои API",
    "integrations.apiKeys.subtitle":
      "Эътимодномаи системаҳои беруна барои сарҳади /api/ext/v1/",
    "integrations.apiKeys.tableCaption": "Рӯйхати калидҳои API-и ширкат",
    "integrations.apiKeys.empty": "Ҳанӯз ягон калид сохта нашудааст",
    "integrations.apiKeys.emptyHint":
      "Калид ҳуқуқи узвияти созандаро мерос мегирад ва аз он зиёд шуда наметавонад.",

    // --- сутунҳо ---
    "integrations.apiKeys.name": "Ном",
    "integrations.apiKeys.prefix": "Префикс",
    "integrations.apiKeys.scopes": "Доираҳо",
    "integrations.apiKeys.status": "Ҳолат",
    "integrations.apiKeys.lastUsed": "Охирин истифода",
    "integrations.apiKeys.expiresAt": "Муддати эътибор",
    "integrations.apiKeys.createdBy": "Созанда",
    "integrations.apiKeys.createdAt": "Санаи сохт",
    "integrations.apiKeys.lastUsedIp": "IP-и охирин",
    "integrations.apiKeys.noExpiry": "Бе мӯҳлат",
    "integrations.apiKeys.neverUsed": "Ҳанӯз истифода нашудааст",
    "integrations.apiKeys.rotatedFrom": "Ҷойгузини калиди кӯҳна",
    "integrations.apiKeys.revokeReason": "Сабаби бекоркунӣ",
    "integrations.apiKeys.scopeCount": "доира",

    // --- сохтан ---
    "integrations.apiKeys.create": "Калиди нав",
    "integrations.apiKeys.createTitle": "Сохтани калиди API",
    "integrations.apiKeys.nameHint": "Номи фаҳмо: кадом система бо ин калид кор мекунад.",
    "integrations.apiKeys.expiresHint":
      "Ихтиёрӣ. Пас аз ин сана калид худ аз худ қабул намешавад.",
    "integrations.apiKeys.scopesTitle": "Доираҳои дастрасӣ",
    "integrations.apiKeys.scopesHint":
      "Танҳо ҳамонҳоеро интихоб кунед, ки система воқеан лозим дорад. Доира васеъ намешавад — танҳо танг.",
    "integrations.apiKeys.scopesRequired": "Ҳадди аққал як доираро интихоб кунед.",
    "integrations.apiKeys.writeBadge": "навиштан",
    "integrations.apiKeys.writeWarning":
      "Доираҳои навиштан маълумоти ширкатро тағйир дода метавонанд.",
    "integrations.apiKeys.selectedScopes": "Интихобшуда",
    "integrations.apiKeys.notGrantable": "Барои шумо дастнорас",
    "integrations.apiKeys.notGrantableHint":
      "Калид ҳуқуқи узвияти шуморо мерос мегирад ва аз он зиёд шуда наметавонад.",
    "integrations.apiKeys.missingPermissions": "Иҷозатҳои нарасида",

    // --- экрани сирр ---
    "integrations.apiKeys.secretTitle": "Калид сохта шуд",
    "integrations.apiKeys.secretWarning":
      "Ин калид ФАҚАТ ҲОЗИР нишон дода мешавад. Пас аз пӯшидани ин равзана онро дигар дида наметавонед — дар сервер танҳо ҳиссаи рамзгузошта нигоҳ дошта мешавад.",
    "integrations.apiKeys.secretLabel": "Сатри пурраи калид",
    "integrations.apiKeys.secretCopyHint":
      "Онро ҳозир нусхабардорӣ кунед ва ба анбори сирри система гузоред.",
    "integrations.apiKeys.secretLost":
      "Агар калид гум шавад, ягона роҳ ротатсия аст — калиди нав месозад ва кӯҳнаро мекушад.",
    "integrations.apiKeys.secretAcknowledge": "Ман калидро нигоҳ доштам",
    "integrations.apiKeys.curlTitle": "Намунаи дархост",
    "integrations.apiKeys.curlHint":
      "Дар намуна ба ҷои калиди воқеӣ ҷойгузин истодааст — сирр ҳеҷ гоҳ ба матни намунавӣ гузошта намешавад.",

    // --- бекоркунӣ ва ротатсия ---
    "integrations.apiKeys.revoke": "Бекор кардан",
    "integrations.apiKeys.revokeTitle": "Бекор кардани калид",
    "integrations.apiKeys.revokeMessage":
      "Пас аз бекоркунӣ ҳар дархост бо ин калид фавран рад мешавад. Гузариши баръакс вуҷуд надорад.",
    "integrations.apiKeys.revokeConfirmLabel": "Барои тасдиқ номи калидро нависед",
    "integrations.apiKeys.revokeConfirmMismatch": "Ном мувофиқ намеояд.",
    "integrations.apiKeys.rotate": "Ротатсия",
    "integrations.apiKeys.rotateTitle": "Ротатсияи калид",
    "integrations.apiKeys.rotateMessage":
      "Калиди нав бо ҳамон доираҳо сохта мешавад, вале калиди кӯҳна ФАВРАН мемирад. Системаро пеш аз ротатсия барои иваз кардани сирр омода кунед.",
    "integrations.apiKeys.rotateConfirm": "Калиди навро созед",
  },

  ru: {
    "integrations.apiKeys.title": "Ключи API",
    "integrations.apiKeys.subtitle":
      "Учётные данные внешних систем для границы /api/ext/v1/",
    "integrations.apiKeys.tableCaption": "Список ключей API компании",
    "integrations.apiKeys.empty": "Ключи ещё не созданы",
    "integrations.apiKeys.emptyHint":
      "Ключ наследует права членства создателя и не может их превысить.",

    "integrations.apiKeys.name": "Название",
    "integrations.apiKeys.prefix": "Префикс",
    "integrations.apiKeys.scopes": "Области доступа",
    "integrations.apiKeys.status": "Статус",
    "integrations.apiKeys.lastUsed": "Последнее использование",
    "integrations.apiKeys.expiresAt": "Срок действия",
    "integrations.apiKeys.createdBy": "Создал",
    "integrations.apiKeys.createdAt": "Дата создания",
    "integrations.apiKeys.lastUsedIp": "Последний IP",
    "integrations.apiKeys.noExpiry": "Без срока",
    "integrations.apiKeys.neverUsed": "Ещё не использовался",
    "integrations.apiKeys.rotatedFrom": "Замена старого ключа",
    "integrations.apiKeys.revokeReason": "Причина отзыва",
    "integrations.apiKeys.scopeCount": "обл.",

    "integrations.apiKeys.create": "Новый ключ",
    "integrations.apiKeys.createTitle": "Создание ключа API",
    "integrations.apiKeys.nameHint": "Понятное название: какая система работает этим ключом.",
    "integrations.apiKeys.expiresHint":
      "Необязательно. После этой даты ключ перестанет приниматься.",
    "integrations.apiKeys.scopesTitle": "Области доступа",
    "integrations.apiKeys.scopesHint":
      "Отметьте только то, что системе действительно нужно. Область нельзя расширить — только сузить.",
    "integrations.apiKeys.scopesRequired": "Выберите хотя бы одну область.",
    "integrations.apiKeys.writeBadge": "запись",
    "integrations.apiKeys.writeWarning":
      "Области записи могут изменять данные компании.",
    "integrations.apiKeys.selectedScopes": "Выбрано",
    "integrations.apiKeys.notGrantable": "Вам недоступно",
    "integrations.apiKeys.notGrantableHint":
      "Ключ наследует права вашего членства и не может их превысить.",
    "integrations.apiKeys.missingPermissions": "Не хватает разрешений",

    "integrations.apiKeys.secretTitle": "Ключ создан",
    "integrations.apiKeys.secretWarning":
      "Ключ показывается ТОЛЬКО СЕЙЧАС. После закрытия этого окна увидеть его больше нельзя — на сервере хранится лишь хеш.",
    "integrations.apiKeys.secretLabel": "Полная строка ключа",
    "integrations.apiKeys.secretCopyHint":
      "Скопируйте его сейчас и положите в хранилище секретов системы.",
    "integrations.apiKeys.secretLost":
      "Если ключ потерян, единственный путь — ротация: она создаёт новый ключ и убивает старый.",
    "integrations.apiKeys.secretAcknowledge": "Я сохранил ключ",
    "integrations.apiKeys.curlTitle": "Пример запроса",
    "integrations.apiKeys.curlHint":
      "В примере стоит заполнитель вместо настоящего ключа — секрет никогда не подставляется в образец.",

    "integrations.apiKeys.revoke": "Отозвать",
    "integrations.apiKeys.revokeTitle": "Отзыв ключа",
    "integrations.apiKeys.revokeMessage":
      "После отзыва любой запрос с этим ключом сразу отклоняется. Обратного перехода нет.",
    "integrations.apiKeys.revokeConfirmLabel": "Для подтверждения введите название ключа",
    "integrations.apiKeys.revokeConfirmMismatch": "Название не совпадает.",
    "integrations.apiKeys.rotate": "Ротация",
    "integrations.apiKeys.rotateTitle": "Ротация ключа",
    "integrations.apiKeys.rotateMessage":
      "Будет создан новый ключ с теми же областями, а старый умрёт НЕМЕДЛЕННО. Подготовьте систему к замене секрета до ротации.",
    "integrations.apiKeys.rotateConfirm": "Создать новый ключ",
  },

  en: {
    "integrations.apiKeys.title": "API keys",
    "integrations.apiKeys.subtitle":
      "Credentials for external systems on the /api/ext/v1/ boundary",
    "integrations.apiKeys.tableCaption": "List of the company's API keys",
    "integrations.apiKeys.empty": "No keys created yet",
    "integrations.apiKeys.emptyHint":
      "A key inherits the creator's membership rights and can never exceed them.",

    "integrations.apiKeys.name": "Name",
    "integrations.apiKeys.prefix": "Prefix",
    "integrations.apiKeys.scopes": "Scopes",
    "integrations.apiKeys.status": "Status",
    "integrations.apiKeys.lastUsed": "Last used",
    "integrations.apiKeys.expiresAt": "Expires",
    "integrations.apiKeys.createdBy": "Created by",
    "integrations.apiKeys.createdAt": "Created",
    "integrations.apiKeys.lastUsedIp": "Last IP",
    "integrations.apiKeys.noExpiry": "No expiry",
    "integrations.apiKeys.neverUsed": "Never used",
    "integrations.apiKeys.rotatedFrom": "Replaces an older key",
    "integrations.apiKeys.revokeReason": "Revocation reason",
    "integrations.apiKeys.scopeCount": "scopes",

    "integrations.apiKeys.create": "New key",
    "integrations.apiKeys.createTitle": "Create an API key",
    "integrations.apiKeys.nameHint": "A clear name: which system uses this key.",
    "integrations.apiKeys.expiresHint":
      "Optional. After this date the key stops being accepted.",
    "integrations.apiKeys.scopesTitle": "Scopes",
    "integrations.apiKeys.scopesHint":
      "Pick only what the system genuinely needs. Scopes can never widen — only narrow.",
    "integrations.apiKeys.scopesRequired": "Select at least one scope.",
    "integrations.apiKeys.writeBadge": "write",
    "integrations.apiKeys.writeWarning": "Write scopes can change company data.",
    "integrations.apiKeys.selectedScopes": "Selected",
    "integrations.apiKeys.notGrantable": "Not available to you",
    "integrations.apiKeys.notGrantableHint":
      "A key inherits your membership rights and can never exceed them.",
    "integrations.apiKeys.missingPermissions": "Missing permissions",

    "integrations.apiKeys.secretTitle": "Key created",
    "integrations.apiKeys.secretWarning":
      "This key is shown ONLY NOW. Once you close this dialog it can never be seen again — the server keeps only a hash.",
    "integrations.apiKeys.secretLabel": "Full key string",
    "integrations.apiKeys.secretCopyHint":
      "Copy it now and store it in your system's secret store.",
    "integrations.apiKeys.secretLost":
      "If the key is lost, the only way out is rotation — it creates a new key and kills the old one.",
    "integrations.apiKeys.secretAcknowledge": "I have saved the key",
    "integrations.apiKeys.curlTitle": "Example request",
    "integrations.apiKeys.curlHint":
      "The example uses a placeholder instead of a real key — the secret is never pasted into sample code.",

    "integrations.apiKeys.revoke": "Revoke",
    "integrations.apiKeys.revokeTitle": "Revoke key",
    "integrations.apiKeys.revokeMessage":
      "After revocation every request using this key is rejected immediately. There is no way back.",
    "integrations.apiKeys.revokeConfirmLabel": "Type the key name to confirm",
    "integrations.apiKeys.revokeConfirmMismatch": "The name does not match.",
    "integrations.apiKeys.rotate": "Rotate",
    "integrations.apiKeys.rotateTitle": "Rotate key",
    "integrations.apiKeys.rotateMessage":
      "A new key with the same scopes is created and the old key dies IMMEDIATELY. Prepare the system for the swap before rotating.",
    "integrations.apiKeys.rotateConfirm": "Create the new key",
  },
};

/** Ҳолати калид — `models_api_key.ApiKeyStatus`. */
export const apiKeyStatus: IntegrationsNamespace = {
  tg: {
    "integrations.apiKeyStatus.active": "Фаъол",
    "integrations.apiKeyStatus.revoked": "Бекоршуда",
    "integrations.apiKeyStatus.expired": "Мӯҳлат гузашт",
  },
  ru: {
    "integrations.apiKeyStatus.active": "Активен",
    "integrations.apiKeyStatus.revoked": "Отозван",
    "integrations.apiKeyStatus.expired": "Истёк",
  },
  en: {
    "integrations.apiKeyStatus.active": "Active",
    "integrations.apiKeyStatus.revoked": "Revoked",
    "integrations.apiKeyStatus.expired": "Expired",
  },
};
