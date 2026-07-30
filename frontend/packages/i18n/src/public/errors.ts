// Ҳолатҳои хатои қабати системавии сайти оммавӣ: сайт дастнорас
// (unpublished/хомӯш/tenant ёфт нашуд), 404-и локализатсияшуда ва хатои умумӣ.
//
// Ин матнҳо ба корбари БЕРУНА нишон дода мешаванд, бинобар ин ҳеҷ ҷузъиёти
// техникӣ (код, request_id, номи tenant) дар онҳо нест.

import type { PublicNamespace } from "./types";

export const errors: PublicNamespace = {
  tg: {
    "public.errors.unavailable.title": "Сайт ҳоло дастнорас аст",
    "public.errors.unavailable.text":
      "Ин сайт ҳанӯз нашр нашудааст ё муваққатан хомӯш карда шудааст. Лутфан баъдтар боз кӯшиш кунед.",
    "public.errors.notFound.title": "Саҳифа ёфт нашуд",
    "public.errors.notFound.text": "Чунин саҳифа вуҷуд надорад ё дигар дастрас нест.",
    "public.errors.notFound.backHome": "Ба саҳифаи асосӣ",
    "public.errors.error.title": "Хатое рух дод",
    "public.errors.error.text": "Ҳангоми боркунии саҳифа хато рух дод. Лутфан аз нав кӯшиш кунед.",
    "public.errors.error.retry": "Аз нав кӯшиш кардан",
  },

  ru: {
    "public.errors.unavailable.title": "Сайт сейчас недоступен",
    "public.errors.unavailable.text":
      "Этот сайт ещё не опубликован или временно отключён. Пожалуйста, зайдите позже.",
    "public.errors.notFound.title": "Страница не найдена",
    "public.errors.notFound.text": "Такой страницы не существует или она больше недоступна.",
    "public.errors.notFound.backHome": "На главную",
    "public.errors.error.title": "Произошла ошибка",
    "public.errors.error.text": "При загрузке страницы произошла ошибка. Попробуйте ещё раз.",
    "public.errors.error.retry": "Повторить",
  },

  en: {
    "public.errors.unavailable.title": "This site is currently unavailable",
    "public.errors.unavailable.text":
      "This site has not been published yet or is temporarily disabled. Please check back later.",
    "public.errors.notFound.title": "Page not found",
    "public.errors.notFound.text": "This page does not exist or is no longer available.",
    "public.errors.notFound.backHome": "Back to home",
    "public.errors.error.title": "Something went wrong",
    "public.errors.error.text": "An error occurred while loading the page. Please try again.",
    "public.errors.error.retry": "Try again",
  },
};
