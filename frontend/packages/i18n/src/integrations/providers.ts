// Матни PROVIDER-ҳо ва ПАЙВАНДҲО (Phase 12, §W2-E).
//
// Калидҳои `integrations.provider.<code>.name`/`.description` аз худи
// `providers.PROVIDER_REGISTRY` меоянд — ҳамон қарордоди `scope_registry` ва
// `event_catalog`: backend забони мизоҷро ҳеҷ гоҳ тахмин намекунад.
//
// *** МУҲИМТАРИН МАТНИ ИН ФАЙЛ — `connectionReason.no_active_backing` ***
// Ҳолати пайванд ҲИСОБ мешавад: `connected` танҳо он гоҳ, ки объекти пуштибон
// (калид ё endpoint) воқеан ФАЪОЛ бошад. «Пайваст шуд»-и дурӯғ манъ аст —
// матн бояд рӯирост гӯяд, ки ният ҳаст, вале асос нест, ва қадами баъдиро
// нишон диҳад.

import type { IntegrationsNamespace } from "./types";

export const providers: IntegrationsNamespace = {
  tg: {
    // --- каталог ---
    "integrations.provider.generic_webhook.name": "Webhook-и умумӣ",
    "integrations.provider.generic_webhook.description":
      "Рӯйдодҳои домен ба суроғаи шумо бо имзои HMAC, журнали таҳвил ва такрор.",
    "integrations.provider.rest_api_key.name": "REST API бо калид",
    "integrations.provider.rest_api_key.description":
      "Хониш ва навишти маълумот аз сарҳади берунӣ бо калиди доирадор.",

    // --- навъ ---
    "integrations.providerKind.outbound_webhook": "Маълумот аз мо мебарояд",
    "integrations.providerKind.inbound_api_key": "Маълумот аз мо гирифта мешавад",

    // --- қобилиятҳо ---
    "integrations.capability.event_push": "Фиристодани рӯйдод",
    "integrations.capability.signed_payload": "Имзои HMAC",
    "integrations.capability.delivery_log": "Журнали таҳвил",
    "integrations.capability.replay": "Такрори таҳвил",
    "integrations.capability.read_api": "Хондани маълумот",
    "integrations.capability.write_api": "Навиштани маълумот",
    "integrations.capability.scoped_access": "Маҳдудкунии доира",
    "integrations.capability.key_rotation": "Ротатсияи калид",

    // --- бахши пайвандҳо ---
    "integrations.connections.title": "Пайвандҳо",
    "integrations.connections.subtitle":
      "Дар ин фаза ду роҳи пайваст ҳаст ва ҳарду асоси кории воқеӣ доранд.",
    "integrations.connections.capabilities": "Имкониятҳо",
    "integrations.connections.connect": "Пайваст кардан",
    "integrations.connections.disconnect": "Қатъ кардан",
    "integrations.connections.reconnect": "Аз нав пайваст кардан",
    "integrations.connections.remove": "Нест кардан",
    "integrations.connections.notConnected": "Пайваст нашудааст",
    "integrations.connections.notConnectedHint":
      "Пас аз пайваст кардан ин ҷо ҳолати воқеии он нишон дода мешавад.",
    "integrations.connections.requested": "Нияти эълоншуда",
    "integrations.connections.connectedAt": "Санаи пайваст",
    "integrations.connections.lastSync": "Охирин ҳамоҳангсозӣ",
    "integrations.connections.demo": "Намоишӣ",
    "integrations.connections.disconnectTitle": "Қатъи пайванд",
    "integrations.connections.disconnectMessage":
      "Пайванд ба ҳолати «қатъшуда» мегузарад. Калидҳо ва webhook-ҳои мавҷуда ДАСТ НАМЕХӮРАНД — онҳоро алоҳида идора кунед.",
    "integrations.connections.removeTitle": "Нест кардани пайванд",
    "integrations.connections.removeMessage":
      "Сатри пайванд нест мешавад. Калидҳо ва webhook-ҳо ДАСТ НАМЕХӮРАНД.",

    // --- ҳолат ---
    "integrations.connectionStatus.connected": "Пайваст",
    "integrations.connectionStatus.disconnected": "Қатъшуда",
    "integrations.connectionStatus.error": "Хатогӣ",

    // --- сабаби ҳолати ҳисобшуда ---
    "integrations.connectionReason.no_active_backing":
      "Шумо пайвастро эълон кардед, вале ягон объекти фаъол нест — аввал калид ё webhook созед.",
    "integrations.connectionReason.unknown_provider":
      "Ин provider дигар дастгирӣ намешавад — пайвандро нест кунед.",
    "integrations.connectionReason.unknown":
      "Ҳолати пайванд бо нияти эълоншуда мувофиқ намеояд.",

    // --- хатоҳо ---
    "integrations.connections.duplicate": "Ин provider аллакай пайваст шудааст.",
    "integrations.connections.secretLikeKey":
      "Дар танзимот сирр нигоҳ дошта намешавад — калидҳои зерин рад шуданд.",
    "integrations.connections.secretLikeKeyHint":
      "Ҷои сирр калиди API ва сирри webhook аст, на танзимоти пайванд.",
    "integrations.connections.conflictMessage":
      "Ин пайвандро корбари дигар тағйир дод. Саҳифаро аз нав бор кунед.",
  },

  ru: {
    "integrations.provider.generic_webhook.name": "Универсальный webhook",
    "integrations.provider.generic_webhook.description":
      "События домена на ваш адрес с подписью HMAC, журналом доставок и повтором.",
    "integrations.provider.rest_api_key.name": "REST API по ключу",
    "integrations.provider.rest_api_key.description":
      "Чтение и запись данных на внешней границе по ключу с областями доступа.",

    "integrations.providerKind.outbound_webhook": "Данные уходят от нас",
    "integrations.providerKind.inbound_api_key": "Данные забирают у нас",

    "integrations.capability.event_push": "Отправка событий",
    "integrations.capability.signed_payload": "Подпись HMAC",
    "integrations.capability.delivery_log": "Журнал доставок",
    "integrations.capability.replay": "Повтор доставки",
    "integrations.capability.read_api": "Чтение данных",
    "integrations.capability.write_api": "Запись данных",
    "integrations.capability.scoped_access": "Ограничение областей",
    "integrations.capability.key_rotation": "Ротация ключа",

    "integrations.connections.title": "Подключения",
    "integrations.connections.subtitle":
      "В этой фазе два способа подключения, и оба имеют реальную рабочую основу.",
    "integrations.connections.capabilities": "Возможности",
    "integrations.connections.connect": "Подключить",
    "integrations.connections.disconnect": "Отключить",
    "integrations.connections.reconnect": "Подключить снова",
    "integrations.connections.remove": "Удалить",
    "integrations.connections.notConnected": "Не подключено",
    "integrations.connections.notConnectedHint":
      "После подключения здесь будет показано его реальное состояние.",
    "integrations.connections.requested": "Заявленное намерение",
    "integrations.connections.connectedAt": "Дата подключения",
    "integrations.connections.lastSync": "Последняя синхронизация",
    "integrations.connections.demo": "Демонстрационный",
    "integrations.connections.disconnectTitle": "Отключение",
    "integrations.connections.disconnectMessage":
      "Подключение перейдёт в состояние «отключено». Существующие ключи и webhook-и НЕ ТРОГАЮТСЯ — управляйте ими отдельно.",
    "integrations.connections.removeTitle": "Удаление подключения",
    "integrations.connections.removeMessage":
      "Запись подключения будет удалена. Ключи и webhook-и НЕ ТРОГАЮТСЯ.",

    "integrations.connectionStatus.connected": "Подключено",
    "integrations.connectionStatus.disconnected": "Отключено",
    "integrations.connectionStatus.error": "Ошибка",

    "integrations.connectionReason.no_active_backing":
      "Вы заявили подключение, но нет ни одного активного объекта — сначала создайте ключ или webhook.",
    "integrations.connectionReason.unknown_provider":
      "Этот provider больше не поддерживается — удалите подключение.",
    "integrations.connectionReason.unknown":
      "Состояние подключения не совпадает с заявленным намерением.",

    "integrations.connections.duplicate": "Этот provider уже подключён.",
    "integrations.connections.secretLikeKey":
      "В настройках нельзя хранить секреты — следующие ключи отклонены.",
    "integrations.connections.secretLikeKeyHint":
      "Место секрета — ключ API и секрет webhook, а не настройки подключения.",
    "integrations.connections.conflictMessage":
      "Это подключение изменил другой пользователь. Перезагрузите страницу.",
  },

  en: {
    "integrations.provider.generic_webhook.name": "Generic webhook",
    "integrations.provider.generic_webhook.description":
      "Domain events to your URL with an HMAC signature, a delivery log and replay.",
    "integrations.provider.rest_api_key.name": "REST API with a key",
    "integrations.provider.rest_api_key.description":
      "Read and write data on the external boundary using a scoped key.",

    "integrations.providerKind.outbound_webhook": "Data leaves us",
    "integrations.providerKind.inbound_api_key": "Data is pulled from us",

    "integrations.capability.event_push": "Event delivery",
    "integrations.capability.signed_payload": "HMAC signature",
    "integrations.capability.delivery_log": "Delivery log",
    "integrations.capability.replay": "Delivery replay",
    "integrations.capability.read_api": "Read data",
    "integrations.capability.write_api": "Write data",
    "integrations.capability.scoped_access": "Scoped access",
    "integrations.capability.key_rotation": "Key rotation",

    "integrations.connections.title": "Connections",
    "integrations.connections.subtitle":
      "This phase ships two ways to connect, and both have a real working backend.",
    "integrations.connections.capabilities": "Capabilities",
    "integrations.connections.connect": "Connect",
    "integrations.connections.disconnect": "Disconnect",
    "integrations.connections.reconnect": "Connect again",
    "integrations.connections.remove": "Remove",
    "integrations.connections.notConnected": "Not connected",
    "integrations.connections.notConnectedHint":
      "Once connected, its real state will be shown here.",
    "integrations.connections.requested": "Declared intent",
    "integrations.connections.connectedAt": "Connected at",
    "integrations.connections.lastSync": "Last sync",
    "integrations.connections.demo": "Demo",
    "integrations.connections.disconnectTitle": "Disconnect",
    "integrations.connections.disconnectMessage":
      "The connection moves to the «disconnected» state. Existing keys and webhooks are NOT touched — manage them separately.",
    "integrations.connections.removeTitle": "Remove connection",
    "integrations.connections.removeMessage":
      "The connection record will be removed. Keys and webhooks are NOT touched.",

    "integrations.connectionStatus.connected": "Connected",
    "integrations.connectionStatus.disconnected": "Disconnected",
    "integrations.connectionStatus.error": "Error",

    "integrations.connectionReason.no_active_backing":
      "You declared the connection, but there is no active object — create a key or a webhook first.",
    "integrations.connectionReason.unknown_provider":
      "This provider is no longer supported — remove the connection.",
    "integrations.connectionReason.unknown":
      "The connection state does not match the declared intent.",

    "integrations.connections.duplicate": "This provider is already connected.",
    "integrations.connections.secretLikeKey":
      "Settings must never hold secrets — the following keys were rejected.",
    "integrations.connections.secretLikeKeyHint":
      "Secrets belong in the API key and the webhook secret, not in connection settings.",
    "integrations.connections.conflictMessage":
      "Another user changed this connection. Reload the page.",
  },
};
