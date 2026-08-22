// Қарордоди МАРКАЗИ ОГОҲИНОМА (Phase 14) — ҳар рӯйхат ва ҳар роҳи мизоҷ бо
// манбаи ВОҚЕИИ Python муқоиса мешавад.
//
// Ҳамон дарси Phase 4.5: рӯйхатҳои TypeScript ДАСТӢ навишта шудаанд ва ин тест
// ягона ҷоест, ки онҳоро бо backend мебандад. Агар рӯйхат аз худи backend сохта
// мешуд, тест кодро бо ҳамон код муқоиса мекард ва ҳамеша сабз мемонд.

import { describe, expect, it } from "vitest";

import {
  MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
  MESSAGE_BULK_OUTCOMES,
  MESSAGE_BULK_SCOPE_FIELDS,
  MESSAGE_BULK_TYPE_PREFIX,
  NOTIFICATION_CHANNEL_CODES,
  NOTIFICATION_DELIVERY_REASONS,
  NOTIFICATION_ERROR_CODES,
  NOTIFICATION_QUIET_HOURS_EVENT_TYPE,
  NOTIFICATION_STATUSES,
  isChannelOfferable,
  notificationChannelLabelKey,
} from "@buildhub/types";

import {
  MESSAGE_BULK_EXECUTE_PATH,
  MESSAGE_BULK_PERMISSION,
  MESSAGE_BULK_PLAN_PATH,
  MessageBulkKeyRequiredError,
  NOTIFICATIONS_ROOT,
  NOTIFICATION_CHANNELS_ROOT,
  NOTIFICATION_PREFERENCES_ROOT,
  NOTIFICATION_READ_ALL_PATH,
  NOTIFICATION_UNREAD_COUNT_PATH,
  NOTIFICATION_UNSUBSCRIBE_PATH,
  confirmMarketingUnsubscribe,
  createNotificationsApi,
  marketingUnsubscribe,
  notificationDetailPath,
  notificationReadPath,
  readAllowedChoices,
} from "../index";
import type { NotificationsHttp } from "../http";
import { FALLBACK_CHANNELS } from "../capability";
import { ApiClientError } from "../../index";
import {
  backendFile,
  channelNameKeys,
  commonApiFile,
  declaredPaths,
  errorCodesAfter,
  interfaceKeys,
  modelSerializerFields,
  permissionsFile,
  pythonClassConstantMap,
  pythonClassConstants,
  pythonSingleLineRefs,
  routerPrefixes,
  serializerFields,
  textChoices,
  templateRegistryEntries,
  tsConstArray,
  typesFile,
  withoutPythonComments,
} from "./backendSource";

const channelsPy = backendFile("channels.py");
const modelsPy = backendFile("models.py");
// *** ЧАРО МАҲЗ ИН ФАЙЛ БЕ ЭЗОҲ ХОНДА МЕШАВАД ***
// `modelSerializerFields` рӯйхати `Meta.fields`-ро бо ВЕРГУЛ ҷудо мекунад, ва
// дар `NotificationPreferenceSerializer` байни майдонҳо блоки эзоҳи чандсатра
// меистад, ки худаш вергул дорад. Бе тозакунӣ порчаи «эзоҳ + майдони баъдӣ» ба
// як банд мечаспид ва `quiet_hours_start` ХОМӮШОНА гум мешуд — яъне тест маҳз
// он майдонеро намедид, ки Phase 14 барои он сохта шудааст.
const serializersPy = withoutPythonComments(backendFile("serializers.py"));
const urlsPy = backendFile("urls.py");
const gatePy = backendFile("services_gate.py");
const errorsPy = commonApiFile("errors.py");

const commonTs = typesFile("common.ts");
const notificationTs = typesFile("notification.ts");

// =============================================================================
// 1. Реестри каналҳо
// =============================================================================

describe("қарордоди канал", () => {
  it("кодҳо ва ТАРТИБИ онҳо айнан аз `channels.CHANNEL_CODES` меоянд", () => {
    // Тартиб маънодор аст: backend онро ошкоро собит эълон мекунад («аз
    // арзонтарин ва боэътимодтарин ба гаронтарин») ва UI ҳамин тартибро
    // нишон медиҳад. Муқоисаи маҷмӯӣ (`Set`) инро намедид.
    const fromPython = pythonSingleLineRefs(
      channelsPy,
      "CHANNEL_CODES",
      pythonClassConstantMap(channelsPy, "ChannelCode"),
    );
    expect([...NOTIFICATION_CHANNEL_CODES]).toEqual(fromPython);
    expect(tsConstArray(commonTs, "NOTIFICATION_CHANNEL_CODES")).toEqual(
      fromPython,
    );
  });

  it("`notificationChannelLabelKey` АЙНАН ҳамон `name_key`-ро месозад", () => {
    // Агар шакли калид фарқ кунад, `name_key`-и сервер ба ҳеҷ тарҷума
    // намерасад ва корбар ба ҷои «Почта» матни `notifications.channel.email.name`
    // -ро мебинад (§127).
    const fromPython = channelNameKeys(channelsPy).sort();
    const fromClient = NOTIFICATION_CHANNEL_CODES.map((code) =>
      notificationChannelLabelKey(code),
    ).sort();
    expect(fromClient).toEqual(fromPython);
  });

  it("реестри `ChannelDefinition` ҳамон майдонҳоро дорад, ки типи мизоҷ", () => {
    const python = Array.from(
      channelsPy
        .slice(
          channelsPy.indexOf("class ChannelDefinition"),
          channelsPy.indexOf("#: Тартиби"),
        )
        .matchAll(/^ {4}([a-z_]+):/gm),
    ).map((match) => match[1] ?? "");
    expect(interfaceKeys(notificationTs, "NotificationChannel").sort()).toEqual(
      python.sort(),
    );
  });
});

// =============================================================================
// 2. Реестри fallback — fail-closed
// =============================================================================

describe("реестри fallback", () => {
  it("email ва SMS ҲЕҶ ГОҲ ҳамчун корӣ пешниҳод намешаванд", () => {
    // Ин маҳз ҳамон ваъдаи дурӯғест, ки мавҷи W1 мебандад: то тасдиқи СЕРВЕР
    // ҳеҷ канали берунӣ «кор мекунад» гуфта намешавад.
    const offerable = FALLBACK_CHANNELS.filter((channel) =>
      isChannelOfferable(channel),
    );
    expect(offerable.map((channel) => channel.code)).toEqual(["in_app"]);
  });

  it("ҳар се канали реестр дар fallback низ ҳаст — ҳеҷ канал гум намешавад", () => {
    expect(FALLBACK_CHANNELS.map((channel) => channel.code)).toEqual([
      ...NOTIFICATION_CHANNEL_CODES,
    ]);
  });
});

// =============================================================================
// 3. Роҳҳо
// =============================================================================

describe("роҳҳои сарҳад", () => {
  it("решаи рӯйхат ҳамон префикси `router.register` аст", () => {
    expect(routerPrefixes(urlsPy)).toContain("notifications");
    expect(NOTIFICATIONS_ROOT).toBe("/notifications/");
  });

  it("роҳи танзимот айнан ҳамон `path()`-и `urls.py` аст", () => {
    expect(declaredPaths(urlsPy)).toContain("notification-preferences/");
    expect(NOTIFICATION_PREFERENCES_ROOT).toBe("/notification-preferences/");
  });

  it("ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`)", () => {
    const paths = [
      NOTIFICATIONS_ROOT,
      NOTIFICATION_PREFERENCES_ROOT,
      NOTIFICATION_CHANNELS_ROOT,
      NOTIFICATION_READ_ALL_PATH,
      NOTIFICATION_UNREAD_COUNT_PATH,
      NOTIFICATION_UNSUBSCRIBE_PATH,
      notificationDetailPath("id-1"),
      notificationReadPath("id-1"),
    ];
    expect(paths.filter((path) => !path.endsWith("/"))).toEqual([]);
  });

  it("амали `read` дар худи `views.py` эълон шудааст", () => {
    const viewsPy = backendFile("views.py");
    expect(withoutPythonComments(viewsPy)).toContain(
      '@action(detail=True, methods=["post"])',
    );
    expect(notificationReadPath("n-1")).toBe("/notifications/n-1/read/");
  });

  it("роҳи реестри канал айнан ҳамон аст, ки мизоҷ интизор аст", () => {
    const declared = declaredPaths(urlsPy).filter((path) =>
      path.includes("channels"),
    );
    expect(declared).toContain("notifications/channels/");
    expect(NOTIFICATION_CHANNELS_ROOT).toBe("/notifications/channels/");
    // Fallback ҳамоно БАСТА мемонад: он танҳо ҳангоми нокомии шабака кор
    // мекунад ва набояд ҳеҷ каналро «корӣ» эълон кунад.
    expect(
      FALLBACK_CHANNELS.every(
        (channel) => channel.code === "in_app" || channel.is_demo,
      ),
    ).toBe(true);
  });

  /*
    *** ЧАРО ИН ТЕСТ БАРЪАКС ШУД ***
    Нусхаи пешина «сарҳадҳои `unread-count/` ва `read-all/` дар ин апп ВУҶУД
    НАДОРАНД»-ро тасдиқ мекард ва бо `declaredPaths(urls.py)` месанҷид. Санҷиш
    ҳамеша сабз буд ва даъво ҲАМЕША нодуруст: ҳарду `@action(detail=False)`-и
    худи viewset мебошанд ва router онҳоро месозад — `urls.py` онҳоро
    қасдан НАМЕНАВИСАД (эзоҳи худи он файл инро ошкоро мегӯяд). Аз ҳамон
    даъвои нодуруст ҳалқаи 27-дархостаи мизоҷ ва матни дурӯғи UI мерӯиданд.
  */
  it("`unread-count/` ва `read-all/` ҳамчун `@action` дар `views.py` эълон шудаанд", () => {
    const views = withoutPythonComments(backendFile("views.py"));
    expect(views).toContain(
      '@action(detail=False, methods=["get"], url_path="unread-count")',
    );
    expect(views).toContain(
      '@action(detail=False, methods=["post"], url_path="read-all")',
    );
    expect(NOTIFICATION_UNREAD_COUNT_PATH).toBe("/notifications/unread-count/");
    expect(NOTIFICATION_READ_ALL_PATH).toBe("/notifications/read-all/");
  });

  it("роҳи ОММАВИИ бекоркунӣ дар `urls.py` эълон шудааст", () => {
    // Сарҳади ягонаи БЕ auth-и ин домен. Бе он мактуби маркетингӣ дастури
    // иҷронашаванда мебурд — ниг. `templates.UNSUBSCRIBE_FOOTER`.
    expect(declaredPaths(urlsPy)).toContain("notifications/unsubscribe/");
    expect(NOTIFICATION_UNSUBSCRIBE_PATH).toBe("/notifications/unsubscribe/");
  });
});

// =============================================================================
// 4. Майдонҳои serializer
// =============================================================================

describe("майдонҳои ҷавоб", () => {
  it("`Notification` ҳамон майдонҳоро дорад, ки `NotificationSerializer`", () => {
    expect(interfaceKeys(notificationTs, "Notification").sort()).toEqual(
      modelSerializerFields(serializersPy, "NotificationSerializer").sort(),
    );
  });

  it("`NotificationPreference` ҳамон майдонҳоро дорад, ки serializer-и он", () => {
    // `quiet_hours_*` то Phase 14 дар serializer УМУМАН набуданд — маҳз ин
    // тест ҳамон холигоҳро бесадо намегузорад.
    expect(
      interfaceKeys(notificationTs, "NotificationPreference").sort(),
    ).toEqual(
      modelSerializerFields(
        serializersPy,
        "NotificationPreferenceSerializer",
      ).sort(),
    );
  });

  it("бадани upsert ҳамон майдонҳои `PreferenceUpsertSerializer`-ро дорад", () => {
    expect(
      interfaceKeys(notificationTs, "NotificationPreferenceUpsertBody").sort(),
    ).toEqual(
      serializerFields(serializersPy, "PreferenceUpsertSerializer").sort(),
    );
  });

  it("ҳолатҳои огоҳинома аз `Notification.Status` меоянд", () => {
    expect([...NOTIFICATION_STATUSES].sort()).toEqual(
      textChoices(modelsPy, "Notification.Status").sort(),
    );
  });
});

// =============================================================================
// 5. Дарвозаи таҳвил ва кодҳои хато
// =============================================================================

describe("дарвоза ва хатоҳо", () => {
  it("сабабҳои дарвоза аз `DeliveryReason` меоянд (бе сатри холии `ALLOWED`)", () => {
    const fromPython = pythonClassConstants(gatePy, "DeliveryReason").filter(
      (value) => value !== "",
    );
    expect([...NOTIFICATION_DELIVERY_REASONS].sort()).toEqual(
      fromPython.sort(),
    );
  });

  it("`event_type`-и соатҳои хомӯшӣ айнан ҳамон сатри backend аст", () => {
    const match = /QUIET_HOURS_EVENT_TYPE:\s*Final\s*=\s*"([^"]*)"/.exec(
      gatePy,
    );
    expect(match?.[1]).toBe(NOTIFICATION_QUIET_HOURS_EVENT_TYPE);
  });

  it("кодҳои хато айнан блоки Phase 14-и `ErrorCode` мебошанд", () => {
    const fromPython = errorCodesAfter(
      errorsPy,
      "# --- Phase 14: маркази иртибот ---",
    );
    expect([...NOTIFICATION_ERROR_CODES].sort()).toEqual(fromPython.sort());
    expect(tsConstArray(commonTs, "NOTIFICATION_ERROR_CODES").sort()).toEqual(
      fromPython.sort(),
    );
  });

  it("ҳарду иҷозати домен дар реестри backend ҳастанд", () => {
    const constants = permissionsFile("constants.py");
    expect(constants).toContain('"notification.view"');
    expect(constants).toContain('"notification.manage_preferences"');
  });
});

// =============================================================================
// 6. Филтри СЕРВЕРӢ — қарордод, на тахмин
// =============================================================================
//
// *** ЧАРО ИН БАХШ АЗ НАВ НАВИШТА ШУД ***
//
// Ин ҷо санҷиши ҚОБИЛИЯТ буд ва аввалин тести он мегуфт: «дар `views.py` ҳанӯз
// `filterset_fields` НЕСТ — рӯзи васл шудани филтр ин тест сурх мешавад ва
// ҳамон рӯз санҷиш бардошта мешавад».
//
// Он рӯз фаро расид, вале тест сурх НАШУД: сарҳад филтрро бо
// `filterset_class = NotificationFilterSet` васл кард, на бо `filterset_fields`.
// Тест айнан ҳамон ду сатрро мепурсид, ҳарду ҳанӯз набуданд, ва он сабз монд —
// яъне триггери худаш ҳеҷ гоҳ насӯхт.
//
// Натиҷа: санҷиш дар маҳсулот монд ва дар ҲАР кушодани саҳифаи огоҳиномаҳо як
// дархости зиёдатӣ мезад, ки ҳамеша `400` бармегашт ва дар console-и браузер
// ҳамчун хато менишаст (чени §20).
//
// Дарс: тест бояд ҲОЛАТИ ДИЛХОҲРО тасдиқ кунад, на набудани ЯК роҳи мушаххаси
// татбиқро. Аз ин рӯ ҳоло худи ҚОБИЛИЯТИ филтр талаб карда мешавад — бо ҳар
// механизме, ки DRF медиҳад.

describe("филтри серверӣ", () => {
  it("`NotificationViewSet` филтрро ВОҚЕАН васл мекунад", () => {
    const viewsPy = withoutPythonComments(backendFile("views.py"));
    const body = viewsPy.slice(
      viewsPy.indexOf("class NotificationViewSet"),
      viewsPy.indexOf("class WsTicketView"),
    );
    expect(body).toContain("DjangoFilterBackend");
    // Ҳар ду роҳи DRF қабул аст — маҳз ҳамин чизест, ки тести пешин надошт.
    expect(/filterset_class|filterset_fields/.test(body)).toBe(true);
  });

  it("`NotificationFilterSet` маҳз `status` ва `type`-ро медиҳад", () => {
    const filtersPy = withoutPythonComments(backendFile("filters.py"));
    const body = filtersPy.slice(
      filtersPy.indexOf("class NotificationFilterSet"),
    );
    expect(body).toContain("status = filters.ChoiceFilter");
    expect(body).toContain("type = filters.CharFilter");
  });

  it("ҳеҷ дархости САНҶИШӢ дигар вуҷуд надорад", async () => {
    // Регрессияи мустақим ба ҳамон 400-и console: рӯйхат бояд ЯК дархост
    // бошад, ва он бояд маҳз филтри корбарро бибарад.
    const { calls, api } = stubHttp();
    await api.list({ status: "unread" });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.path).toBe("/notifications/");
    expect((calls[0]!.params as { status?: string }).status).toBe("unread");
  });
});

// =============================================================================
// 7. Рафтори худи API
// =============================================================================

interface Call {
  path: string;
  params?: unknown;
  body?: unknown;
}

function stubHttp(overrides: Partial<Record<string, unknown>> = {}) {
  const calls: Call[] = [];
  const http = {
    get: async <T>(path: string, params?: unknown): Promise<T> => {
      calls.push({ path, params });
      const value = overrides[path];
      if (value instanceof Error) throw value;
      return (value ?? {}) as T;
    },
    getList: async <T>(path: string, params?: unknown) => {
      calls.push({ path, params });
      const value = overrides[path];
      if (value instanceof Error) throw value;
      return (value ?? {
        count: 0,
        next: null,
        previous: null,
        results: [],
      }) as {
        count: number;
        next: string | null;
        previous: string | null;
        results: T[];
      };
    },
    post: async <T>(path: string, body?: unknown): Promise<T> => {
      calls.push({ path, body });
      const value = overrides[path];
      if (value instanceof Error) throw value;
      return (value ?? {}) as T;
    },
    patch: async <T>(path: string, body: unknown): Promise<T> => {
      calls.push({ path, body });
      return (overrides[path] ?? {}) as T;
    },
    del: async (path: string, body?: unknown): Promise<void> => {
      calls.push({ path, body });
    },
  };
  return { calls, api: createNotificationsApi(http) };
}

describe("рафтори API", () => {
  it("шумораи нохонда аз сарҳади ХУДИ он бо ЯК дархост меояд", async () => {
    /*
      Нусхаи пешина ду дархост мезад (санҷиши қобилият + рӯйхати
      `page_size=1`) ва дар ҳолати «филтр кор намекунад» умуман `null`
      бармегардонд — зангӯла барои корбари воқеӣ ХОЛӢ мемонд.
    */
    const { calls, api } = stubHttp({
      "/notifications/unread-count/": { count: 7 },
    });
    expect(await api.unreadCount()).toBe(7);
    expect(calls.map((call) => call.path)).toEqual([
      "/notifications/unread-count/",
    ]);
  });

  it("нокомии сарҳади шумориш `null` медиҳад, на хатои партофта", async () => {
    // Зангӯла ҳеҷ гоҳ саҳифаро намешиканад: рақами номаълум = рақами
    // НАНИШОНДОДАШУДА, на `0`-и дурӯғ.
    const { api } = stubHttp({
      "/notifications/unread-count/": new Error("500"),
    });
    expect(await api.unreadCount()).toBeNull();
  });

  it("«ҳамаро хондан» ЯК `POST` мезанад ва рақами сервериро медиҳад", async () => {
    const { calls, api } = stubHttp({
      "/notifications/read-all/": { updated: 27 },
    });
    expect(await api.readAll()).toEqual({ updated: 27 });
    expect(calls.map((call) => call.path)).toEqual([
      "/notifications/read-all/",
    ]);
  });

  it("«ҳамаро хондан» ҳадди худро эҳтиром мекунад ва боқимондаро ОШКОР мегӯяд", async () => {
    const { calls, api } = stubHttp();
    const result = await api.markAllRead(["a", "b", "c"], 2);
    expect(result).toEqual({ marked: 2, skipped: 1 });
    expect(calls.map((call) => call.path)).toEqual([
      "/notifications/a/read/",
      "/notifications/b/read/",
    ]);
  });

  it("хатои ЯК сатр ҳалқаро намешиканад", async () => {
    const { api } = stubHttp({ "/notifications/b/read/": new Error("404") });
    expect(await api.markAllRead(["a", "b", "c"])).toEqual({
      marked: 2,
      skipped: 0,
    });
  });

  it("реестри канал ҳангоми 404 ба fallback меафтад ва ҲЕҶ ГОҲ намепартояд", async () => {
    const { api } = stubHttp({ "/notifications/channels/": new Error("404") });
    const registry = await api.channels();
    expect(registry.resolved).toBe(false);
    expect(registry.channels).toEqual(FALLBACK_CHANNELS);
  });

  it("ҷавоби дурусти сервер `resolved: true` медиҳад", async () => {
    const { api } = stubHttp({
      "/notifications/channels/": [
        {
          code: "email",
          name_key: "notifications.channel.email.name",
          is_available: true,
          is_demo: false,
          provider_hint: "django.core.mail.backends.smtp.EmailBackend",
        },
      ],
    });
    const registry = await api.channels();
    expect(registry.resolved).toBe(true);
    expect(registry.channels[0]?.is_available).toBe(true);
  });

  it("танзимот аз майдони `results`-и ҷавоби ҲАМВОР хонда мешавад", async () => {
    const { api } = stubHttp({
      "/notification-preferences/": {
        results: [{ id: "p-1", event_type: "*" }],
      },
    });
    expect(await api.preferences.list()).toHaveLength(1);
  });
});

// =============================================================================
// 8. Эълони ОММАВӢ (Phase 16)
// =============================================================================
//
// Ҳамон сабаби бахшҳои боло: рӯйхатҳои TypeScript ДАСТӢ навишта шудаанд ва ин
// тест ягона ҷоест, ки онҳоро бо `views_bulk.py`/`services_bulk.py` мебандад.
// Сарҳадҳо НАВ буданд ва ҳеҷ мизоҷ онҳоро даъват намекард — ҳимояи навишташуда,
// вале васл нашуда, аз набудани ҳимоя бадтар аст.

const viewsBulkPy = withoutPythonComments(backendFile("views_bulk.py"));
const servicesBulkPy = backendFile("services_bulk.py");
const templatesPy = backendFile("templates.py");
const bulkTs = typesFile("bulk.ts");

describe("эълони оммавӣ · роҳҳо ва иҷозат", () => {
  it("ҳарду роҳ АЙНАН ҳамон `path()`-и `urls.py` мебошанд", () => {
    const declared = declaredPaths(urlsPy);
    expect(declared).toContain("messages/bulk/plan/");
    expect(declared).toContain("messages/bulk/execute/");
    expect(MESSAGE_BULK_PLAN_PATH).toBe("/messages/bulk/plan/");
    expect(MESSAGE_BULK_EXECUTE_PATH).toBe("/messages/bulk/execute/");
  });

  it("префикси `messages/` аст, на `notifications/` — ду захираи ҶУДО", () => {
    // `notifications/` бо `recipient=request.user` баста шудааст; партия амали
    // маркетолог бар рӯи ҳазор гиранда бо иҷозати ҶУДОст.
    expect(MESSAGE_BULK_PLAN_PATH.startsWith(NOTIFICATIONS_ROOT)).toBe(false);
    expect(MESSAGE_BULK_EXECUTE_PATH.startsWith(NOTIFICATIONS_ROOT)).toBe(
      false,
    );
  });

  it("коди иҷозат ҳамон `BULK_PERMISSION`-и view ва реестри Phase 2 аст", () => {
    const match = /BULK_PERMISSION:\s*Final\s*=\s*"([^"]*)"/.exec(viewsBulkPy);
    expect(match?.[1]).toBe(MESSAGE_BULK_PERMISSION);
    // Код бояд дар реестри марказӣ низ бошад, вагарна `HasPermission` онро ба
    // ҳеҷ нақш намедиҳад ва саҳифа ба 403-и абадӣ мерасид.
    expect(permissionsFile("constants.py")).toContain(
      `"${MESSAGE_BULK_PERMISSION}"`,
    );
  });

  it("ҳарду роҳ бо слэш тамом мешаванд (Django `APPEND_SLASH`)", () => {
    const paths = [MESSAGE_BULK_PLAN_PATH, MESSAGE_BULK_EXECUTE_PATH];
    expect(paths.filter((path) => !path.endsWith("/"))).toEqual([]);
  });
});

describe("эълони оммавӣ · майдонҳо", () => {
  it("бадани `/plan/` ҳамон майдонҳои `MessageBulkPlanRequestSerializer`-ро дорад", () => {
    expect(interfaceKeys(bulkTs, "MessageBulkPlanRequest").sort()).toEqual(
      serializerFields(
        serializersPy,
        "MessageBulkPlanRequestSerializer",
      ).sort(),
    );
  });

  it("ҷавоби `/plan/` ҳамон майдонҳои `MessageBulkPlanSerializer`-ро дорад", () => {
    expect(interfaceKeys(bulkTs, "MessageBulkPlan").sort()).toEqual(
      serializerFields(serializersPy, "MessageBulkPlanSerializer").sort(),
    );
  });

  it("сатри намуна ҳамон майдонҳои `MessageBulkDecisionSerializer`-ро дорад", () => {
    expect(interfaceKeys(bulkTs, "MessageBulkDecision").sort()).toEqual(
      serializerFields(serializersPy, "MessageBulkDecisionSerializer").sort(),
    );
  });

  it("бадани `/execute/` ТАНҲО `plan_id` аст", () => {
    expect(
      serializerFields(serializersPy, "MessageBulkExecuteRequestSerializer"),
    ).toEqual(["plan_id"]);
    expect(interfaceKeys(bulkTs, "MessageBulkExecuteRequest")).toEqual([
      "plan_id",
    ]);
  });

  it("ҷавоби `/execute/` ҳамон майдонҳои `MessageBulkResultSerializer`-ро дорад", () => {
    expect(interfaceKeys(bulkTs, "MessageBulkResult").sort()).toEqual(
      serializerFields(serializersPy, "MessageBulkResultSerializer").sort(),
    );
  });

  it("`targets` (PII) дар ҷавоби план НЕСТ — на дар Python, на дар тип", () => {
    // `_plan_payload` онро ошкоро мебарорад ва serializer майдони эълоннашударо
    // намегузаронад. Агар рӯзе яке аз ин ду ҳимоя барояд, ин тест сурх мешавад.
    expect(viewsBulkPy).toContain('payload.pop("targets", None)');
    expect(interfaceKeys(bulkTs, "MessageBulkPlan")).not.toContain("targets");
  });
});

describe("эълони оммавӣ · рӯйхатҳо", () => {
  it("кодҳои натиҷа айнан аз `services_bulk.Outcome` меоянд", () => {
    const fromPython = pythonClassConstants(servicesBulkPy, "Outcome");
    expect([...MESSAGE_BULK_OUTCOMES].sort()).toEqual(fromPython.sort());
    expect(tsConstArray(bulkTs, "MESSAGE_BULK_OUTCOMES").sort()).toEqual(
      fromPython.sort(),
    );
  });

  it("майдонҳои доира айнан калидҳои `views_bulk._SCOPE_MODELS` мебошанд", () => {
    const block = viewsBulkPy.slice(
      viewsBulkPy.indexOf("_SCOPE_MODELS"),
      viewsBulkPy.indexOf("def _resolve_scope"),
    );
    const fromPython = Array.from(block.matchAll(/^\s{4}"([a-z_]+)":/gm)).map(
      (match) => match[1] ?? "",
    );
    expect([...MESSAGE_BULK_SCOPE_FIELDS]).toEqual(fromPython);
  });

  it("коди қолаб айнан `MessageTemplate.PORTAL_ANNOUNCEMENT` ва он МАРКЕТИНГӢ аст", () => {
    const match = /PORTAL_ANNOUNCEMENT:\s*Final\s*=\s*"([^"]*)"/.exec(
      templatesPy,
    );
    expect(match?.[1]).toBe(MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE);

    // `plan_announcement` қолаби ғайримаркетингиро рад мекунад — агар категория
    // иваз шавад, саҳифа ҳар бор 400 мегирифт.
    //
    // *** ЧАРО ТАҲЛИЛГАРИ ҶУДО, НА `indexOf` ***
    // Гейти пешин сатри `… : TemplateDefinition(`-ро меҷуст. Backend ба
    // ёридиҳандаи `_template(` гузашт (`templates.py:307`) ва он `indexOf`
    // ҳамеша `-1` мегардонд: `slice(-1)` як ҳарф медод ва `slice(0, -1)` сатри
    // ХОЛӢ — тест ХОЛӢ бо ХОЛӢ муқоиса мекард ва ҳеҷ гоҳ сурх намешуд.
    // `templateRegistryEntries` КАЛИДИ сабтро мехонад, на шакли даъватро.
    const announcement = templateRegistryEntries(templatesPy).get(
      "MessageTemplate.PORTAL_ANNOUNCEMENT",
    );
    expect(announcement).toBeDefined();
    expect(announcement).toContain("category=TemplateCategory.MARKETING");
  });

  it("ҳар сабти `TEMPLATE_REGISTRY` коди эълоншуда ва ҳар се забон дорад", () => {
    // Худсанҷии ТАҲЛИЛГАР: агар `templateRegistryEntries` боз кӯр шавад, вай
    // сифр сабт мебинад ва ин тест фавран сурх мешавад — на хомӯшона сабз.
    const entries = templateRegistryEntries(templatesPy);
    const expectedKeys = [
      ...Object.keys(pythonClassConstantMap(templatesPy, "EmailTemplate")).map(
        (name) => `EmailTemplate.${name}`,
      ),
      ...Object.keys(
        pythonClassConstantMap(templatesPy, "MessageTemplate"),
      ).map((name) => `MessageTemplate.${name}`),
    ];
    expect(expectedKeys.length).toBeGreaterThan(0);
    expect([...entries.keys()].sort()).toEqual([...expectedKeys].sort());

    // Ҳар сабт ҳар се забон дорад ва категорияи он аз `TemplateCategory` аст.
    const categories = pythonClassConstants(templatesPy, "TemplateCategory");
    const missing: string[] = [];
    for (const [key, body] of entries) {
      for (const locale of ["tg=", "ru=", "en="]) {
        if (!body.includes(locale)) missing.push(`${key} → ${locale}`);
      }
      const category = /category=TemplateCategory\.([A-Z_0-9]+)/.exec(body);
      // Пешфарзи `_template` `TRANSACTIONAL` аст — набудани сатр иҷозат дорад.
      if (category !== null) {
        expect(categories).toContain((category[1] ?? "").toLowerCase());
      }
    }
    expect(missing).toEqual([]);
  });

  it("префикси навъи огоҳинома ҳамон `BULK_TYPE_PREFIX` аст", () => {
    const match = /BULK_TYPE_PREFIX:\s*Final\s*=\s*"([^"]*)"/.exec(
      servicesBulkPy,
    );
    expect(match?.[1]).toBe(MESSAGE_BULK_TYPE_PREFIX);
  });
});

describe("эълони оммавӣ · рафтори мизоҷ", () => {
  const scope = {
    template_code: MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
    project: "prj-1",
  };

  function bulkHttp(post: NotificationsHttp["post"]) {
    return createNotificationsApi({
      get: async <T>(): Promise<T> => ({}) as T,
      getList: async <T>() => ({
        count: 0,
        next: null,
        previous: null,
        results: [] as T[],
      }),
      post,
      patch: async <T>(): Promise<T> => ({}) as T,
      del: async (): Promise<void> => undefined,
    });
  }

  it("майдони холии доира УМУМАН фиристода намешавад", async () => {
    // `project: ""` ба `UUIDField` мерасид ва хатои тамоман дигар медод
    // («идентификатори нодуруст» ба ҷои «доираро нишон надодед»).
    const { calls, api } = stubHttp();
    await api.bulk.plan({ ...scope, unit: "" });
    expect(calls[0]?.body).toEqual({
      template_code: MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE,
      project: "prj-1",
    });
  });

  it("`roles: []` ва набудани `roles` ду дархости ГУНОГУН месозанд", async () => {
    // Ин фарқ механизми кашфро имконпазир мекунад: рӯйхати холӣ ошкоро рад
    // мешавад ва `details.allowed`-ро меорад; набудани майдон пешфарзи
    // backend-ро мемонад.
    const { calls, api } = stubHttp();
    await api.bulk.plan(scope);
    await api.bulk.plan({ ...scope, roles: [] });
    expect(calls[0]?.body).not.toHaveProperty("roles");
    expect(calls[1]?.body).toHaveProperty("roles", []);
  });

  it("`execute` бе `Idempotency-Key` ҲЕҶ дархост намефиристад", async () => {
    // Сарҳад `@idempotent(..., required=True)` дорад; вале ин камбудии КОДИ
    // мизоҷ аст ва он бояд дар ҷои даъват намоён шавад, на ҳамчун 400-и сервер.
    const { calls, api } = stubHttp();
    await expect(api.bulk.execute("plan-1", "  ")).rejects.toBeInstanceOf(
      MessageBulkKeyRequiredError,
    );
    expect(calls).toEqual([]);
  });

  it("`execute` калидро ба худи даъвати HTTP медиҳад", async () => {
    const keys: Array<string | undefined> = [];
    const api = bulkHttp(
      async <T>(_path: string, _body?: unknown, key?: string): Promise<T> => {
        keys.push(key);
        return {} as T;
      },
    );
    await api.bulk.execute("plan-1", "key-1");
    expect(keys).toEqual(["key-1"]);
  });

  it("`readAllowedChoices` танҳо шакли ДАҚИҚи хатои серверро мехонад", () => {
    const raise = (details: unknown): ApiClientError =>
      new ApiClientError(400, {
        code: "validation_error",
        message: "x",
        details: details as ApiClientError["details"],
        request_id: "req-1",
      });
    expect(
      readAllowedChoices(
        raise({ field: "roles", allowed: ["buyer", "co_buyer"] }),
        "roles",
      ),
    ).toEqual(["buyer", "co_buyer"]);
    // Майдони ДИГАР, шакли рӯйхатӣ, массиви холӣ ва хатои ғайри-API — ҳама
    // `null`. Ҳар яке аз онҳо метавонист ба матритсаи ХАЁЛӢ табдил ёбад.
    expect(
      readAllowedChoices(
        raise({ field: "link_statuses", allowed: ["a"] }),
        "roles",
      ),
    ).toBeNull();
    expect(
      readAllowedChoices(
        raise([{ field: "roles", code: "x", message: "y" }]),
        "roles",
      ),
    ).toBeNull();
    expect(
      readAllowedChoices(raise({ field: "roles", allowed: [] }), "roles"),
    ).toBeNull();
    expect(readAllowedChoices(new TypeError("network"), "roles")).toBeNull();
  });

  it("кашф рӯйхатро аз ХАТОИ сервер мегирад", async () => {
    const raised: unknown[] = [
      new ApiClientError(400, {
        code: "validation_error",
        message: "x",
        details: { field: "roles", allowed: ["buyer", "co_buyer"] },
        request_id: "r1",
      }),
      new ApiClientError(400, {
        code: "validation_error",
        message: "x",
        details: { field: "link_statuses", allowed: ["active", "signed"] },
        request_id: "r2",
      }),
    ];
    const bodies: unknown[] = [];
    const api = bulkHttp(
      async <T>(_path: string, requestBody?: unknown): Promise<T> => {
        bodies.push(requestBody);
        throw raised.shift();
      },
    );
    expect(await api.bulk.discoverChoices(scope)).toEqual({
      roles: ["buyer", "co_buyer"],
      link_statuses: ["active", "signed"],
    });
    // Дархости ДУЮМ нақшҳои кашфшударо мебарад — вагарна он боз ба ҳамон
    // дарвозаи `roles` мерасид ва `link_statuses`-ро ҳеҷ гоҳ намесанҷид.
    expect(bodies[1]).toMatchObject({
      roles: ["buyer", "co_buyer"],
      link_statuses: [],
    });
  });

  it("агар сервер рӯйхатро надиҳад, кашф ХОЛӢ мемонад — ҳеҷ тахмин", async () => {
    const api = bulkHttp(async <T>(): Promise<T> => {
      throw new ApiClientError(403, {
        code: "permission_denied",
        message: "x",
        details: null,
        request_id: "r1",
      });
    });
    expect(await api.bulk.discoverChoices(scope)).toEqual({
      roles: [],
      link_statuses: [],
    });
  });
});

// =============================================================================
// 8. Сарҳади ОММАВИИ бекоркунӣ (Phase 19)
// =============================================================================
//
// *** ЧАРО ИН ДУ ФУНКСИЯ `ApiClient`-РО ИСТИФОДА НАМЕБАРАНД ***
// Саҳифаи бекоркунӣ аз мактуб кушода мешавад ва браузер метавонад ҳисоби
// корманди ДИГАРРО дошта бошад. Ҳар методи `ApiClient` токен ва
// `X-Company-ID`-ро мебарад ва дар 401 занҷири `refresh`-ро оғоз мекунад —
// яъне кушодани истиноди бегона метавонист сессияи корбарро бикушад.

describe("бекоркунии обуна · сарҳади оммавӣ", () => {
  function stubFetch(response: { ok: boolean; body: unknown }) {
    const calls: { url: string; init?: RequestInit }[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return {
        ok: response.ok,
        json: async () => response.body,
      } as Response;
    }) as typeof globalThis.fetch;
    return { calls, restore: () => (globalThis.fetch = original) };
  }

  it("тасдиқ `GET` мезанад ва токенро дар query мебарад", async () => {
    const { calls, restore } = stubFetch({
      ok: true,
      body: { valid: true, unsubscribed: false },
    });
    try {
      expect(await confirmMarketingUnsubscribe("tok en")).toEqual({
        valid: true,
        unsubscribed: false,
      });
      expect(calls).toHaveLength(1);
      expect(calls[0]?.url).toContain(
        "/notifications/unsubscribe/?token=tok%20en",
      );
      expect(calls[0]?.init?.method ?? "GET").toBe("GET");
    } finally {
      restore();
    }
  });

  it("амали воқеӣ `POST` аст ва токен дар БАДАН меравад", async () => {
    const { calls, restore } = stubFetch({
      ok: true,
      body: { valid: true, unsubscribed: true },
    });
    try {
      expect(await marketingUnsubscribe("abc")).toEqual({
        valid: true,
        unsubscribed: true,
      });
      expect(calls[0]?.init?.method).toBe("POST");
      expect(calls[0]?.init?.body).toBe(JSON.stringify({ token: "abc" }));
    } finally {
      restore();
    }
  });

  it("ҷавоби ғайри-JSON ҳамчун «токен кор намекунад» хонда мешавад", async () => {
    // Саҳифаи хатои nginx ё proxy набояд саҳифаро бо истиснои хом бишиканад.
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      ({
        ok: false,
        json: async () => {
          throw new Error("not json");
        },
      }) as unknown as Response) as typeof globalThis.fetch;
    try {
      expect(await confirmMarketingUnsubscribe("zzz")).toEqual({
        valid: false,
        unsubscribed: false,
      });
    } finally {
      globalThis.fetch = original;
    }
  });
});
