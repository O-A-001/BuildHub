/*
 * Service Worker-и BUILDHUB FIELD (Phase 15).
 *
 * =============================================================================
 * ВАЗИФАИ ИН ФАЙЛ — ДУ ЧИЗ, НА БЕШТАР
 * =============================================================================
 *
 *   1. Shell-и офлайн: барнома бе шабака КУШОДА шавад ва экрани холии браузерро
 *      нишон надиҳад.
 *   2. Идораи навсозӣ: нусхаи нав интизор монад, то корбар иҷозат диҳад.
 *
 * Ҳама чизи дигар ошкоро БЕРУН аст. Сабабҳо дар поён.
 *
 * =============================================================================
 * *** ЧАРО ҶАВОБИ API ҲЕҶ ГОҲ КЭШ НАМЕШАВАД ***
 * =============================================================================
 *
 * Кэши Service Worker дар диски дастгоҳ мемонад, аз `logout()` зинда мемонад ва
 * ба ҳисоби корбари ДИГАР низ дастрас аст (як телефон дар бригада аксаран
 * дасти якчанд нафар мегардад). Ҷавоби `/api/` маълумоти шахсӣ ва тиҷоратӣ
 * дорад: номи корманд, маош, суроға, нархи қарордод.
 *
 * Гузоштани онҳо ба кэш маънои ИХРОҶИ PII-ро дорад — маълумот аз доираи сессия
 * берун меравад ва ҳеҷ `logout` онро пок намекунад. Аз ин рӯ дар ин файл
 * қоидаи «манъи пешфарз» кор мекунад: чизе кэш мешавад, ки ОШКОРО иҷозат
 * дорад, ва ҳар чизи дигар — аз ҷумла ҳар суроғаи ношинос — рост ба шабака
 * меравад.
 *
 * Ин қоида ДУ маротиба татбиқ мешавад (`bhflCacheMode` ҳангоми қабули дархост
 * ва боз як бор дар `putInCache`). Такрор қасдан аст: рӯзе касе роҳи нави
 * навиштан ба кэш илова мекунад ва посбони дуюм ҳамон рӯз кор хоҳад кард.
 *
 * =============================================================================
 * *** ЧАРО SW ДАРХОСТИ ОФЛАЙНМОНДАРО ТАКРОР КАРДА НАМЕТАВОНАД ***
 * =============================================================================
 *
 * Ин маҳдудияти меъмории сессия аст ва он ошкоро сабт мешавад, то мавҷи баъдӣ
 * вақтро ба роҳи баста сарф накунад.
 *
 * Токени `access` ТАНҲО дар хотираи модули JS-и САҲИФА мемонад (қоидаи амниятӣ:
 * он ҳеҷ гоҳ ба localStorage навишта намешавад, вагарна XSS онро медуздид).
 * Service Worker раванди ҶУДОСТ ва ба хотираи саҳифа дастрасӣ НАДОРАД. Яъне
 * дархости такроршавандаро ӯ бе `Authorization` мефиристод ва 401 мегирифт.
 *
 * Роҳи «бигзор SW худаш refresh кунад» низ баста аст: cookie-и HttpOnly ба ӯ
 * мерасад, вале он гоҳ ду соҳиби мустақили сессия пайдо мешуданд — SW токени
 * навро мегирифт, саҳифа аз он бехабар мемонд, ва `token_refresh_reuse`-и
 * backend сессияро БЕКОР мекард.
 *
 * Хулоса: навбати офлайни амалҳо бояд дар САҲИФА бошад (`IndexedDB` + такрор
 * бо токени зиндаи ҳамон tab). Ин кори мавҷи баъдӣ аст, на кори ин файл.
 *
 * =============================================================================
 * *** ЧАРО ҲАМА ҶО `self.` НАВИШТА ШУДААСТ ***
 * =============================================================================
 *
 * `self.caches`, `self.fetch`, `self.location` — ҳамаи глобалҳо тавассути `self`
 * даъват мешаванд. Дар Service Worker-и ҳақиқӣ ин комилан муқаррарист, вале дар
 * ин ҷо он ҳадафи дуюм дорад: файл ҳамин тавр дар ТЕСТ бо `self`-и сохта иҷро
 * мешавад ва рафтори ВОҚЕИИ он санҷида мешавад — на нусхаи мувозии он дар TS.
 * Нусхаи мувозӣ рӯзе аз ин файл ҷудо мешуд ва тест ҳамоно сабз мемонд.
 */

"use strict";

/** Версия. Тағйири он кэши кӯҳнаро дар `activate` мепартояд. */
var BHFL_VERSION = "v1";
var BHFL_CACHE = "bhfl-shell-" + BHFL_VERSION;

/** Доираи барнома — ҳамон қимати `FIELD_PWA_SCOPE`. */
var BHFL_SCOPE = "/field/";

/** Экране, ки ҳангоми офлайн ба ҷои ҳар навигатсия дода мешавад. */
var BHFL_FALLBACK = "/field/today";

/** Паёми гузариш ба нусхаи нав — ҳамон қимати `FIELD_SW_SKIP_WAITING`. */
var BHFL_SKIP_WAITING = "BHFL_SKIP_WAITING";

/**
 * Он чи ҳангоми насб пешакӣ гирифта мешавад.
 *
 * Ин рӯйхат ҚАСДАН кӯтоҳ аст: танҳо як саҳифаи HTML ва иконаҳо. Қисмҳои JS-и
 * Next номи HASH-дор доранд ва дар ин ҷо номбар шуда наметавонанд — онҳо
 * ҳангоми аввалин кушодани барнома табиатан ба кэш меафтанд (`cache-first`).
 */
var BHFL_PRECACHE = [
  BHFL_FALLBACK,
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

/** Роҳҳое, ки ҲЕҶ ГОҲ ба кэш намераванд — маълумоти шахсӣ ва тиҷоратӣ. */
function bhflIsPrivatePath(pathname) {
  return (
    pathname.indexOf("/api/") === 0 ||
    pathname.indexOf("/ws/") === 0 ||
    // `/media/` роҳи backend-и МАҲАЛЛӢ аст (`LocalFileStorage`), `/storage/`
    // роҳи nginx ба MinIO — маҳз ҳамон, ки ин стек истифода мебарад
    // (`infrastructure/nginx/nginx.conf`). То Phase 18 танҳо якумӣ навишта шуда
    // буд, яъне посбони ОШКОР ба ҷои холӣ нигаронида шуда буд ва ҳимоя танҳо
    // аз ҳисоби пешфарзи `network-only` кор мекард.
    pathname.indexOf("/media/") === 0 ||
    pathname.indexOf("/storage/") === 0 ||
    pathname.indexOf("/admin/") === 0 ||
    // `/_next/data/` ҷавоби RSC/маълумоти саҳифа аст — он низ метавонад
    // маълумоти корбарро дар бар гирад.
    pathname.indexOf("/_next/data/") === 0 ||
    pathname.indexOf("/_next/image") === 0
  );
}

/**
 * Асосҳои ТАҒЙИРНОПАЗИР.
 *
 * `/_next/static/` номи hash-дор дорад: мазмуни он ҳеҷ гоҳ иваз намешавад ва
 * `cache-first` барои он бехатар аст. Маҳз ҳамин ҷо тезии кушодани барнома дар
 * шабакаи заиф ба даст меояд.
 */
function bhflIsStaticAsset(pathname) {
  return (
    pathname.indexOf("/_next/static/") === 0 ||
    pathname.indexOf("/icons/") === 0 ||
    pathname === "/manifest.json" ||
    pathname === "/favicon.ico"
  );
}

/** Оё ин роҳ ба барномаи майдонӣ тааллуқ дорад? */
function bhflIsFieldPath(pathname) {
  return pathname === "/field" || pathname.indexOf(BHFL_SCOPE) === 0;
}

/**
 * Қарори ЯГОНА: бо ин дархост чӣ кор кунем?
 *
 *   "network-only"  — SW умуман дахолат намекунад ва ҳеҷ чиз кэш намешавад;
 *   "cache-first"   — аввал кэш, баъд шабака (танҳо асосҳои тағйирнопазир);
 *   "network-first" — аввал шабака, кэш танҳо ҳамчун захира (HTML-и shell).
 *
 * Пешфарз "network-only" аст — ҳар суроғаи НОШИНОС бехатартарин роҳро мегирад.
 */
function bhflCacheMode(request) {
  // Танҳо GET: `POST`/`PATCH` амали НАВИШТАНанд ва такрори онҳо аз кэш маънои
  // такрори амали тиҷоратиро медошт.
  if (request.method !== "GET") return "network-only";

  var url;
  try {
    url = new self.URL(request.url);
  } catch (error) {
    return "network-only";
  }

  // Танҳо ҳамон origin. Ҷавоби cross-origin `opaque` аст: код на статуси онро
  // мебинад ва на мазмунашро — кэш кардани он «кэши хатои абадӣ» месохт.
  if (url.origin !== self.location.origin) return "network-only";

  // ПОСБОНИ АСОСИИ PII — пеш аз ҳама санҷишҳои дигар.
  if (bhflIsPrivatePath(url.pathname)) return "network-only";

  if (bhflIsStaticAsset(url.pathname)) return "cache-first";

  // Навигатсия ТАНҲО дар доираи барномаи майдонӣ. Саҳифаи dashboard, ҳатто
  // агар корбар ба он гузарад, ба кэш намеравад — маҳз ҳамин bundle-и вазнинро
  // берун мемонад.
  if (request.mode === "navigate" && bhflIsFieldPath(url.pathname)) return "network-first";

  return "network-only";
}

/**
 * Навиштан ба кэш — ЯГОНА ҷои навишт дар тамоми файл.
 *
 * Посбони ДУЮМ маҳз ин ҷост: ҳатто агар рӯзе даъваткунанда хато кунад, ҷавоби
 * `/api/` ба диск намерасад.
 */
function bhflPutInCache(request, response) {
  if (bhflCacheMode(request) === "network-only") return Promise.resolve();
  if (!response || !response.ok || response.status !== 200) return Promise.resolve();
  // `basic` = ҳамон origin ва мазмун хондашаванда. `opaque`/`cors`/`error`
  // намегузаранд.
  if (response.type !== "basic") return Promise.resolve();

  var copy = response.clone();
  return self.caches
    .open(BHFL_CACHE)
    .then(function (cache) {
      return cache.put(request, copy);
    })
    .catch(function () {
      // Кэши пур ё манъшуда набояд худи ҷавобро вайрон кунад.
    });
}

function bhflOfflineResponse() {
  return new self.Response("", {
    status: 503,
    statusText: "Offline",
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

function bhflCacheFirst(request) {
  return self.caches.match(request).then(function (cached) {
    if (cached) return cached;
    return self
      .fetch(request)
      .then(function (response) {
        return bhflPutInCache(request, response).then(function () {
          return response;
        });
      })
      .catch(function () {
        return bhflOfflineResponse();
      });
  });
}

function bhflNetworkFirst(request) {
  return self
    .fetch(request)
    .then(function (response) {
      return bhflPutInCache(request, response).then(function () {
        return response;
      });
    })
    .catch(function () {
      // Шабака нест — нусхаи ҳамон саҳифа, вагарна shell-и умумӣ.
      return self.caches.match(request).then(function (cached) {
        if (cached) return cached;
        return self.caches.match(BHFL_FALLBACK).then(function (fallback) {
          return fallback || bhflOfflineResponse();
        });
      });
    });
}

self.addEventListener("install", function (event) {
  // `skipWaiting()` ин ҷо ҚАСДАН НЕСТ. Нусхаи нав интизор мемонад, то корбар
  // худаш иҷозат диҳад (навори «Нав кардан» дар shell). Гузариши худкор
  // саҳифаро дар мобайни кор аз нав бор мекард — дар майдон ин маънои гум
  // шудани маълумоти нонигоҳдоштаро дошт.
  event.waitUntil(
    self.caches.open(BHFL_CACHE).then(function (cache) {
      // Ҳар файл ҶУДО гирифта мешавад: `cache.addAll` ҳангоми афтидани ЯК
      // суроға тамоми насбро бекор мекунад ва барнома бе кэш мемонад.
      return Promise.all(
        BHFL_PRECACHE.map(function (path) {
          return cache.add(new self.Request(path, { cache: "reload" })).catch(function () {
            return undefined;
          });
        })
      );
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    self.caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            // Танҳо кэши ХУДИ мо — дар ҳамон origin метавонанд кэшҳои дигар
            // бошанд ва партофтани онҳо кори мо нест.
            if (key.indexOf("bhfl-") === 0 && key !== BHFL_CACHE) {
              return self.caches.delete(key);
            }
            return undefined;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("fetch", function (event) {
  var mode = bhflCacheMode(event.request);

  // МУҲИМ: бе `respondWith` браузер дархостро ХУДАШ иҷро мекунад — маҳз он чи
  // барои `/api/` лозим аст. Ҳеҷ гуна `fetch`-и мо, ҳеҷ гуна кэш.
  if (mode === "network-only") return;

  if (mode === "cache-first") {
    event.respondWith(bhflCacheFirst(event.request));
    return;
  }

  event.respondWith(bhflNetworkFirst(event.request));
});

self.addEventListener("message", function (event) {
  var data = event.data;
  if (data && data.type === BHFL_SKIP_WAITING) self.skipWaiting();
});

// --- барои тест ---------------------------------------------------------------
// Функсияҳои қарор ошкоро содир мешаванд, то тест маҳз ҲАМИН файлро иҷро кунад
// ва рафтори воқеиро бисанҷад. Нусхаи мувозии қоидаҳо дар TypeScript рӯзе аз ин
// файл ҷудо мешуд — ва тест ҳамоно сабз мемонд.
self.bhflCacheMode = bhflCacheMode;
self.bhflIsPrivatePath = bhflIsPrivatePath;
self.bhflIsStaticAsset = bhflIsStaticAsset;
self.bhflPutInCache = bhflPutInCache;
self.BHFL_CACHE = BHFL_CACHE;
self.BHFL_PRECACHE = BHFL_PRECACHE;
