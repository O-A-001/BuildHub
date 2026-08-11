// Матни «Рафти сохтмон» (Phase 9.6).
//
// *** ЧАРО ҲЕҶ САНАИ ДАҚИҚИ АНҶОМ ***
// Backend ҳадди аксар МОҲ медиҳад (`forecast_month`, шакли `YYYY-MM`) ва
// танҳо агар ширкат онро ошкоро кушода бошад. Матни зер ҳамеша мегӯяд, ки ин
// ТАХМИН аст, на ваъда — вагарна харидор моҳи нишондодашударо ҳамчун
// ӯҳдадории шартномавӣ мефаҳмид ва ҳар таъхир баҳси ҳуқуқӣ мешуд.
//
// *** ҲОЛАТИ НАШР ДАР ЭКРАН НЕСТ ***
// Барои муштарӣ танҳо нашри `published` вуҷуд дорад — `draft`/`unpublished` ба
// queryset намеоянд. Аз ин рӯ дар ин namespace ҲЕҶ матни `status.*` нест:
// матне, ки ҳеҷ гоҳ намоиш дода намешавад, як роҳи иловагии ошкор шудани
// ҳолати дохилӣ мебуд.
//
// *** «ФОИЗ» БА КАДОМ ЧИЗ ***
// Ду рақами ҷудогона меояд: фоизи ЛОИҲА ва фоизи БИНО. Барчаспҳо ошкоро
// фарқ мекунанд, вагарна харидор рақами лоиҳаро ба квартираи худ мансуб
// медонист.

import type { CustomerPortalNamespace } from "./types";

export const progress: CustomerPortalNamespace = {
  tg: {
    "customerPortal.progress.title": "Рафти сохтмон",
    "customerPortal.progress.subtitle": "Навсозиҳое, ки ширкат нашр кардааст.",
    "customerPortal.progress.empty":
      "Ҳоло ягон навсозӣ нашр нашудааст. Аввалин навсозӣ ҳамин ҷо пайдо мешавад.",
    "customerPortal.progress.error": "Навсозиҳои сохтмонро гирифта нашуд.",
    "customerPortal.progress.open": "Батафсил",
    "customerPortal.progress.latest": "Навсозии охирин",
    "customerPortal.progress.hint":
      "Ҳар навсозиро ширкат пеш аз нашр тасдиқ мекунад.",

    "customerPortal.progress.detail.title": "Навсозии сохтмон",
    "customerPortal.progress.detail.error": "Ин навсозиро кушода нашуд.",

    "customerPortal.progress.field.period": "Давра",
    "customerPortal.progress.field.stage": "Марҳила",
    "customerPortal.progress.field.asOf": "Ҳолат ба санаи",
    "customerPortal.progress.field.publishedAt": "Санаи нашр",
    "customerPortal.progress.field.project": "Лоиҳа",
    "customerPortal.progress.field.building": "Бино",
    "customerPortal.progress.field.percent": "Иҷрои лоиҳа",
    "customerPortal.progress.field.buildingPercent": "Иҷрои бинои шумо",
    "customerPortal.progress.field.forecastMonth": "Моҳи тахминии анҷом",
    "customerPortal.progress.forecast.hint":
      "Ин тахмин аст ва сана нест — мӯҳлати дақиқ дар шартнома навишта мешавад.",

    "customerPortal.progress.milestones.title": "Марраҳои расида",
    "customerPortal.progress.milestones.empty": "Ҳоло ягон марра қайд нашудааст.",

    "customerPortal.progress.photos.title": "Аксҳо",
    "customerPortal.progress.photos.empty": "Дар ин навсозӣ акс нест.",
    "customerPortal.progress.photos.alt": "Акси рафти сохтмон",

    "customerPortal.progress.property.title": "Рафти сохтмони ин объект",
    "customerPortal.progress.property.empty":
      "Барои ин объект ҳоло навсозӣ нашр нашудааст.",
    "customerPortal.progress.property.error":
      "Рафти сохтмони ин объектро гирифта нашуд.",
  },

  ru: {
    "customerPortal.progress.title": "Ход строительства",
    "customerPortal.progress.subtitle": "Обновления, опубликованные компанией.",
    "customerPortal.progress.empty":
      "Пока обновлений нет. Первое обновление появится здесь.",
    "customerPortal.progress.error": "Не удалось получить обновления стройки.",
    "customerPortal.progress.open": "Подробнее",
    "customerPortal.progress.latest": "Последнее обновление",
    "customerPortal.progress.hint":
      "Каждое обновление компания подтверждает перед публикацией.",

    "customerPortal.progress.detail.title": "Обновление стройки",
    "customerPortal.progress.detail.error": "Не удалось открыть это обновление.",

    "customerPortal.progress.field.period": "Период",
    "customerPortal.progress.field.stage": "Этап",
    "customerPortal.progress.field.asOf": "Данные на дату",
    "customerPortal.progress.field.publishedAt": "Дата публикации",
    "customerPortal.progress.field.project": "Проект",
    "customerPortal.progress.field.building": "Дом",
    "customerPortal.progress.field.percent": "Готовность проекта",
    "customerPortal.progress.field.buildingPercent": "Готовность вашего дома",
    "customerPortal.progress.field.forecastMonth": "Ожидаемый месяц завершения",
    "customerPortal.progress.forecast.hint":
      "Это ожидание, а не дата — точный срок указан в договоре.",

    "customerPortal.progress.milestones.title": "Пройденные этапы",
    "customerPortal.progress.milestones.empty": "Пока ни один этап не отмечен.",

    "customerPortal.progress.photos.title": "Фотографии",
    "customerPortal.progress.photos.empty": "В этом обновлении нет фотографий.",
    "customerPortal.progress.photos.alt": "Фото хода строительства",

    "customerPortal.progress.property.title": "Ход строительства по этому объекту",
    "customerPortal.progress.property.empty":
      "По этому объекту обновлений пока нет.",
    "customerPortal.progress.property.error":
      "Не удалось получить ход строительства по объекту.",
  },

  en: {
    "customerPortal.progress.title": "Construction progress",
    "customerPortal.progress.subtitle": "Updates published by the company.",
    "customerPortal.progress.empty":
      "No update has been published yet. The first one will appear here.",
    "customerPortal.progress.error": "Could not load the construction updates.",
    "customerPortal.progress.open": "Details",
    "customerPortal.progress.latest": "Latest update",
    "customerPortal.progress.hint":
      "Every update is approved by the company before it is published.",

    "customerPortal.progress.detail.title": "Construction update",
    "customerPortal.progress.detail.error": "Could not open this update.",

    "customerPortal.progress.field.period": "Period",
    "customerPortal.progress.field.stage": "Stage",
    "customerPortal.progress.field.asOf": "Data as of",
    "customerPortal.progress.field.publishedAt": "Published on",
    "customerPortal.progress.field.project": "Project",
    "customerPortal.progress.field.building": "Building",
    "customerPortal.progress.field.percent": "Project completion",
    "customerPortal.progress.field.buildingPercent": "Your building completion",
    "customerPortal.progress.field.forecastMonth": "Expected month of completion",
    "customerPortal.progress.forecast.hint":
      "This is an expectation, not a date — the exact deadline is in your contract.",

    "customerPortal.progress.milestones.title": "Milestones reached",
    "customerPortal.progress.milestones.empty": "No milestone has been marked yet.",

    "customerPortal.progress.photos.title": "Photos",
    "customerPortal.progress.photos.empty": "This update has no photos.",
    "customerPortal.progress.photos.alt": "Construction progress photo",

    "customerPortal.progress.property.title": "Construction progress for this unit",
    "customerPortal.progress.property.empty":
      "No update has been published for this unit yet.",
    "customerPortal.progress.property.error":
      "Could not load the construction progress for this unit.",
  },
};
