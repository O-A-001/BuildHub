// Матнҳои системавии саҳифаҳои shell (home/about/contact).
//
// Ин ТАНҲО сарлавҳаҳо ва матнҳои ёрирасони қабат мебошанд; мазмуни воқеӣ
// (ном, tagline, тавсиф, контактҳо, суроға) аз bootstrap-и tenant меояд.

import type { PublicNamespace } from "./types";

export const pages: PublicNamespace = {
  tg: {
    "public.pages.home.statsTitle": "Мо дар рақамҳо",
    "public.pages.about.title": "Дар бораи ширкат",
    "public.pages.about.contactsTitle": "Робита бо мо",
    "public.pages.contact.title": "Тамос бо мо",
    "public.pages.contact.intro": "Бо ҳар яке аз роҳҳои зерин метавонед бо мо дар тамос шавед.",
    "public.pages.contact.empty":
      "Маълумоти тамос ҳанӯз нашр нашудааст. Лутфан баъдтар боз назар кунед.",
  },

  ru: {
    "public.pages.home.statsTitle": "Мы в цифрах",
    "public.pages.about.title": "О компании",
    "public.pages.about.contactsTitle": "Связаться с нами",
    "public.pages.contact.title": "Свяжитесь с нами",
    "public.pages.contact.intro": "Вы можете связаться с нами любым из способов ниже.",
    "public.pages.contact.empty":
      "Контактная информация ещё не опубликована. Пожалуйста, загляните позже.",
  },

  en: {
    "public.pages.home.statsTitle": "Our numbers",
    "public.pages.about.title": "About the company",
    "public.pages.about.contactsTitle": "Get in touch",
    "public.pages.contact.title": "Contact us",
    "public.pages.contact.intro": "You can reach us through any of the channels below.",
    "public.pages.contact.empty":
      "Contact details have not been published yet. Please check back later.",
  },
};
