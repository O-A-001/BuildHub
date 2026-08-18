// Матни МУШТАРАКи BuildHub Field — `field.common.*` ва `field.nav.*`.
//
// *** МАТН БАРОИ ЭКРАНИ 360px НАВИШТА ШУДААСТ ***
// Банди навигатсияи поёнӣ панҷ ҳамсоя дорад ва ҳар ном бояд дар паҳнои ~64px
// ҷой шавад. Аз ин рӯ номҳо ЯК калимаанд: «Имрӯз», на «Кори имрӯзаи ман».
// Ҳар матни дарозтар дар банд бурида мешуд ва корбар се банди «Ҳо…»-и якхеларо
// медид. Ин маҳдудияти воқеии экран аст, на сабки навишт.
//
// Тарҷумаи мошинӣ дар ин файл МАНЪ аст: матни майдонӣ бояд ҳамон тавре бошад,
// ки прораб дар воқеъ мегӯяд.

import type { FieldNamespace } from "./types";

export const common: FieldNamespace = {
  tg: {
    "field.common.appName": "BuildHub Field",
    "field.common.loading": "Бор мешавад…",
    "field.common.empty": "Ҳанӯз чизе нест",
    "field.common.emptyHint": "Вақте маълумот пайдо шуд, ҳамин ҷо нишон дода мешавад.",
    "field.common.noResults": "Чизе ёфт нашуд",
    "field.common.noResultsHint": "Филтрро тағйир диҳед.",
    "field.common.error": "Хатогӣ рух дод",
    "field.common.errorHint": "Такрор кунед ё каме дертар нигаред.",
    "field.common.forbidden": "Дастрасӣ нест",
    "field.common.forbiddenHint": "Барои ин бахш иҷозати алоҳида лозим аст.",
    "field.common.notFound": "Ёфт нашуд",
    "field.common.notFoundHint": "Эҳтимол сабт нест карда шудааст.",
    "field.common.unknown": "Номаълум",
    "field.common.requiredPermission": "Иҷозати лозимӣ",
    "field.common.requestId": "Рамзи дархост",
    "field.common.action.retry": "Такрор",
    "field.common.action.refresh": "Навсозӣ",
    "field.common.action.open": "Кушодан",
    "field.common.action.close": "Пӯшидан",
    "field.common.action.back": "Бозгашт",

    // --- навигатсияи поёнӣ ---
    "field.nav.label": "Навигатсияи асосӣ",
    "field.nav.today": "Имрӯз",
    "field.nav.tasks": "Вазифаҳо",
    "field.nav.attendance": "Ҳозирӣ",
    "field.nav.notifications": "Огоҳинома",
    "field.nav.more": "Бештар",

    // --- навбати офлайн ---
    //
    // Матн ҳеҷ гоҳ намегӯяд «сабт шуд»: то фиристодан ба сервер ҳеҷ чиз сабт
    // нашудааст. «Дар навбат» ҳақиқатро мегӯяд ва корбар медонад, ки чашм ба
    // роҳи пайваст бошад.
    "field.common.outbox.title": "Навбати фиристодан",
    "field.common.outbox.pending": "Дар навбат",
    "field.common.outbox.syncing": "Фиристода мешавад",
    "field.common.outbox.synced": "Фиристода шуд",
    "field.common.outbox.failed": "Нашуд",
    "field.common.outbox.conflict": "Ихтилофи версия",
    "field.common.outbox.conflictHint":
      "Сатрро дар ин муддат каси дигар тағйир дод. Кушоед, бинед ва баъд қарор гиред.",
    "field.common.outbox.retry": "Аз нав фиристодан",
    "field.common.outbox.discard": "Даст кашидан",
    "field.common.outbox.clear": "Тоза кардани рӯйхат",
    "field.common.outbox.blocked": "Ин амал бе пайваст иҷро намешавад",
    "field.common.outbox.blockedHint":
      "Гузариши ҳолат тасдиқи серверро талаб мекунад. Вақте интернет пайдо шуд, такрор кунед.",
    "field.common.outbox.full": "Навбат пур аст — аввал сабтҳои кӯҳнаро фиристед ё тоза кунед.",
    "field.common.outbox.empty": "Ҳама чиз фиристода шудааст",

    // --- акс ва камера ---
    "field.common.media.add": "Акс гирифтан",
    "field.common.media.remove": "Ҳазф",
    "field.common.media.uploading": "Бор мешавад",
    "field.common.media.queued": "Омода",
    "field.common.media.done": "Бор шуд",
    "field.common.media.converted": "Ба JPEG табдил ёфт",
    "field.common.media.uploadFailed": "Боркунӣ нашуд — такрор кунед.",
    "field.common.media.offline":
      "Бе пайваст акс фиристода намешавад. Аксро дар галерея нигоҳ доред ва баъди пайваст илова кунед.",
    "field.common.media.tooLarge": "Файл аз 25 МБ калон аст.",
    "field.common.media.unsupported": "Танҳо расми JPEG, PNG ё WebP қабул мешавад.",
    "field.common.media.heic":
      "Ин акс дар формати HEIC аст ва браузер онро кушода натавонист. Дар танзимоти камера «Мувофиқтарин»-ро интихоб кунед ва аксро аз нав гиред.",
    "field.common.media.readFailed": "Файл хонда нашуд.",
  },

  ru: {
    "field.common.appName": "BuildHub Field",
    "field.common.loading": "Загрузка…",
    "field.common.empty": "Пока пусто",
    "field.common.emptyHint": "Как только появятся данные, они будут здесь.",
    "field.common.noResults": "Ничего не найдено",
    "field.common.noResultsHint": "Измените фильтр.",
    "field.common.error": "Произошла ошибка",
    "field.common.errorHint": "Повторите или загляните позже.",
    "field.common.forbidden": "Нет доступа",
    "field.common.forbiddenHint": "Для этого раздела нужно отдельное разрешение.",
    "field.common.notFound": "Не найдено",
    "field.common.notFoundHint": "Вероятно, запись удалена.",
    "field.common.unknown": "Неизвестно",
    "field.common.requiredPermission": "Нужное разрешение",
    "field.common.requestId": "Код запроса",
    "field.common.action.retry": "Повторить",
    "field.common.action.refresh": "Обновить",
    "field.common.action.open": "Открыть",
    "field.common.action.close": "Закрыть",
    "field.common.action.back": "Назад",

    "field.nav.label": "Основная навигация",
    "field.nav.today": "Сегодня",
    "field.nav.tasks": "Задачи",
    "field.nav.attendance": "Явка",
    "field.nav.notifications": "Уведомления",
    "field.nav.more": "Ещё",

    "field.common.outbox.title": "Очередь отправки",
    "field.common.outbox.pending": "В очереди",
    "field.common.outbox.syncing": "Отправляется",
    "field.common.outbox.synced": "Отправлено",
    "field.common.outbox.failed": "Не прошло",
    "field.common.outbox.conflict": "Конфликт версий",
    "field.common.outbox.conflictHint":
      "За это время запись изменил кто-то другой. Откройте, посмотрите и решите сами.",
    "field.common.outbox.retry": "Отправить снова",
    "field.common.outbox.discard": "Отказаться",
    "field.common.outbox.clear": "Очистить список",
    "field.common.outbox.blocked": "Это действие без связи не выполняется",
    "field.common.outbox.blockedHint":
      "Смена статуса требует подтверждения сервера. Повторите, когда появится интернет.",
    "field.common.outbox.full":
      "Очередь заполнена — сначала отправьте или уберите старые записи.",
    "field.common.outbox.empty": "Всё отправлено",

    "field.common.media.add": "Сделать фото",
    "field.common.media.remove": "Удалить",
    "field.common.media.uploading": "Загружается",
    "field.common.media.queued": "Готово к отправке",
    "field.common.media.done": "Загружено",
    "field.common.media.converted": "Преобразовано в JPEG",
    "field.common.media.uploadFailed": "Загрузка не прошла — повторите.",
    "field.common.media.offline":
      "Без связи фото не отправляется. Сохраните снимок в галерее и добавьте его после подключения.",
    "field.common.media.tooLarge": "Файл больше 25 МБ.",
    "field.common.media.unsupported": "Принимаются только изображения JPEG, PNG или WebP.",
    "field.common.media.heic":
      "Снимок в формате HEIC, и браузер не смог его открыть. В настройках камеры выберите «Наиболее совместимый» и снимите заново.",
    "field.common.media.readFailed": "Файл не прочитан.",
  },

  en: {
    "field.common.appName": "BuildHub Field",
    "field.common.loading": "Loading…",
    "field.common.empty": "Nothing here yet",
    "field.common.emptyHint": "As soon as there is data, it will show up here.",
    "field.common.noResults": "Nothing found",
    "field.common.noResultsHint": "Change the filter.",
    "field.common.error": "Something went wrong",
    "field.common.errorHint": "Retry, or check back a little later.",
    "field.common.forbidden": "No access",
    "field.common.forbiddenHint": "This section needs a separate permission.",
    "field.common.notFound": "Not found",
    "field.common.notFoundHint": "The record was probably deleted.",
    "field.common.unknown": "Unknown",
    "field.common.requiredPermission": "Required permission",
    "field.common.requestId": "Request id",
    "field.common.action.retry": "Retry",
    "field.common.action.refresh": "Refresh",
    "field.common.action.open": "Open",
    "field.common.action.close": "Close",
    "field.common.action.back": "Back",

    "field.nav.label": "Main navigation",
    "field.nav.today": "Today",
    "field.nav.tasks": "Tasks",
    "field.nav.attendance": "Attendance",
    "field.nav.notifications": "Alerts",
    "field.nav.more": "More",

    "field.common.outbox.title": "Send queue",
    "field.common.outbox.pending": "Waiting to send",
    "field.common.outbox.syncing": "Sending",
    "field.common.outbox.synced": "Sent",
    "field.common.outbox.failed": "Did not go through",
    "field.common.outbox.conflict": "Version conflict",
    "field.common.outbox.conflictHint":
      "Someone else changed the record meanwhile. Open it, look, and decide yourself.",
    "field.common.outbox.retry": "Send again",
    "field.common.outbox.discard": "Drop it",
    "field.common.outbox.clear": "Clear the list",
    "field.common.outbox.blocked": "This action needs a connection",
    "field.common.outbox.blockedHint":
      "A status change needs the server to confirm it. Retry once you are back online.",
    "field.common.outbox.full": "The queue is full — send or clear the older entries first.",
    "field.common.outbox.empty": "Everything has been sent",

    "field.common.media.add": "Take a photo",
    "field.common.media.remove": "Remove",
    "field.common.media.uploading": "Uploading",
    "field.common.media.queued": "Ready",
    "field.common.media.done": "Uploaded",
    "field.common.media.converted": "Converted to JPEG",
    "field.common.media.uploadFailed": "The upload failed — retry.",
    "field.common.media.offline":
      "Photos cannot be sent without a connection. Keep the shot in your gallery and add it once you are online.",
    "field.common.media.tooLarge": "The file is larger than 25 MB.",
    "field.common.media.unsupported": "Only JPEG, PNG or WebP images are accepted.",
    "field.common.media.heic":
      "This shot is in HEIC and the browser could not open it. Set your camera format to Most Compatible and take it again.",
    "field.common.media.readFailed": "The file could not be read.",
  },
};
