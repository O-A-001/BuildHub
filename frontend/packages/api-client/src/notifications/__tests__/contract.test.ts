// Қарордоди МАРКАЗИ ОГОҲИНОМА (Phase 14) — ҳар рӯйхат ва ҳар роҳи мизоҷ бо
// манбаи ВОҚЕИИ Python муқоиса мешавад.
//
// Ҳамон дарси Phase 4.5: рӯйхатҳои TypeScript ДАСТӢ навишта шудаанд ва ин тест
// ягона ҷоест, ки онҳоро бо backend мебандад. Агар рӯйхат аз худи backend сохта
// мешуд, тест кодро бо ҳамон код муқоиса мекард ва ҳамеша сабз мемонд.

import { describe, expect, it } from "vitest";

import {
  NOTIFICATION_CHANNEL_CODES,
  NOTIFICATION_DELIVERY_REASONS,
  NOTIFICATION_ERROR_CODES,
  NOTIFICATION_QUIET_HOURS_EVENT_TYPE,
  NOTIFICATION_STATUSES,
  isChannelOfferable,
  notificationChannelLabelKey,
} from "@buildhub/types";

import {
  NOTIFICATIONS_ROOT,
  NOTIFICATION_CHANNELS_ROOT,
  NOTIFICATION_PREFERENCES_ROOT,
  createNotificationsApi,
  notificationDetailPath,
  notificationReadPath,
} from "../index";
import { FALLBACK_CHANNELS, probeParams, readProbe, readProbeError } from "../capability";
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
      pythonClassConstantMap(channelsPy, "ChannelCode")
    );
    expect([...NOTIFICATION_CHANNEL_CODES]).toEqual(fromPython);
    expect(tsConstArray(commonTs, "NOTIFICATION_CHANNEL_CODES")).toEqual(fromPython);
  });

  it("`notificationChannelLabelKey` АЙНАН ҳамон `name_key`-ро месозад", () => {
    // Агар шакли калид фарқ кунад, `name_key`-и сервер ба ҳеҷ тарҷума
    // намерасад ва корбар ба ҷои «Почта» матни `notifications.channel.email.name`
    // -ро мебинад (§127).
    const fromPython = channelNameKeys(channelsPy).sort();
    const fromClient = NOTIFICATION_CHANNEL_CODES.map((code) =>
      notificationChannelLabelKey(code)
    ).sort();
    expect(fromClient).toEqual(fromPython);
  });

  it("реестри `ChannelDefinition` ҳамон майдонҳоро дорад, ки типи мизоҷ", () => {
    const python = Array.from(
      channelsPy
        .slice(channelsPy.indexOf("class ChannelDefinition"), channelsPy.indexOf("#: Тартиби"))
        .matchAll(/^ {4}([a-z_]+):/gm)
    ).map((match) => match[1] ?? "");
    expect(interfaceKeys(notificationTs, "NotificationChannel").sort()).toEqual(python.sort());
  });
});

// =============================================================================
// 2. Реестри fallback — fail-closed
// =============================================================================

describe("реестри fallback", () => {
  it("email ва SMS ҲЕҶ ГОҲ ҳамчун корӣ пешниҳод намешаванд", () => {
    // Ин маҳз ҳамон ваъдаи дурӯғест, ки мавҷи W1 мебандад: то тасдиқи СЕРВЕР
    // ҳеҷ канали берунӣ «кор мекунад» гуфта намешавад.
    const offerable = FALLBACK_CHANNELS.filter((channel) => isChannelOfferable(channel));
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
      notificationDetailPath("id-1"),
      notificationReadPath("id-1"),
    ];
    expect(paths.filter((path) => !path.endsWith("/"))).toEqual([]);
  });

  it("амали `read` дар худи `views.py` эълон шудааст", () => {
    const viewsPy = backendFile("views.py");
    expect(withoutPythonComments(viewsPy)).toContain('@action(detail=True, methods=["post"])');
    expect(notificationReadPath("n-1")).toBe("/notifications/n-1/read/");
  });

  // *** ҚАРЗИ ОШКОР — ин тест ҳолати ҶОРИРО сабт мекунад ***
  //
  // `channels.py` реестри пурра дорад, вале ҳеҷ `path()` ба он намебарад.
  // Тест бо ду шоха навишта шудааст, то рӯзи васл шудани сарҳад он ХОМӮШОНА
  // сабз намонад: агар роҳ пайдо шавад, он бояд АЙНАН ҳамон бошад, ки мизоҷ
  // интизор аст. Ҳамин тавр қарз худаш худро мебандад.
  it("роҳи реестри канал ё вуҷуд надорад, ё айнан ҳамон аст, ки мизоҷ интизор аст", () => {
    const declared = declaredPaths(urlsPy).filter((path) => path.includes("channels"));
    if (declared.length === 0) {
      // Ҳолати ҶОРӢ: сарҳад нест ва мизоҷ ба fallback-и БАСТА меафтад.
      expect(FALLBACK_CHANNELS.every((channel) => channel.code === "in_app" || channel.is_demo)).toBe(
        true
      );
      return;
    }
    expect(declared).toContain("notifications/channels/");
    expect(NOTIFICATION_CHANNELS_ROOT).toBe("/notifications/channels/");
  });

  // Ҳамон ду сарҳад, ки портал дорад ва ин домен НАДОРАД. Тест онҳоро сабт
  // мекунад, то касе `unreadCount()`-ро «як дархост» гумон накунад.
  it("сарҳадҳои `unread-count/` ва `read-all/` дар ин апп ВУҶУД НАДОРАНД", () => {
    const declared = declaredPaths(urlsPy);
    expect(declared.filter((path) => path.includes("unread-count"))).toEqual([]);
    expect(declared.filter((path) => path.includes("read-all"))).toEqual([]);
  });
});

// =============================================================================
// 4. Майдонҳои serializer
// =============================================================================

describe("майдонҳои ҷавоб", () => {
  it("`Notification` ҳамон майдонҳоро дорад, ки `NotificationSerializer`", () => {
    expect(interfaceKeys(notificationTs, "Notification").sort()).toEqual(
      modelSerializerFields(serializersPy, "NotificationSerializer").sort()
    );
  });

  it("`NotificationPreference` ҳамон майдонҳоро дорад, ки serializer-и он", () => {
    // `quiet_hours_*` то Phase 14 дар serializer УМУМАН набуданд — маҳз ин
    // тест ҳамон холигоҳро бесадо намегузорад.
    expect(interfaceKeys(notificationTs, "NotificationPreference").sort()).toEqual(
      modelSerializerFields(serializersPy, "NotificationPreferenceSerializer").sort()
    );
  });

  it("бадани upsert ҳамон майдонҳои `PreferenceUpsertSerializer`-ро дорад", () => {
    expect(interfaceKeys(notificationTs, "NotificationPreferenceUpsertBody").sort()).toEqual(
      serializerFields(serializersPy, "PreferenceUpsertSerializer").sort()
    );
  });

  it("ҳолатҳои огоҳинома аз `Notification.Status` меоянд", () => {
    expect([...NOTIFICATION_STATUSES].sort()).toEqual(
      textChoices(modelsPy, "Notification.Status").sort()
    );
  });
});

// =============================================================================
// 5. Дарвозаи таҳвил ва кодҳои хато
// =============================================================================

describe("дарвоза ва хатоҳо", () => {
  it("сабабҳои дарвоза аз `DeliveryReason` меоянд (бе сатри холии `ALLOWED`)", () => {
    const fromPython = pythonClassConstants(gatePy, "DeliveryReason").filter(
      (value) => value !== ""
    );
    expect([...NOTIFICATION_DELIVERY_REASONS].sort()).toEqual(fromPython.sort());
  });

  it("`event_type`-и соатҳои хомӯшӣ айнан ҳамон сатри backend аст", () => {
    const match = /QUIET_HOURS_EVENT_TYPE:\s*Final\s*=\s*"([^"]*)"/.exec(gatePy);
    expect(match?.[1]).toBe(NOTIFICATION_QUIET_HOURS_EVENT_TYPE);
  });

  it("кодҳои хато айнан блоки Phase 14-и `ErrorCode` мебошанд", () => {
    const fromPython = errorCodesAfter(errorsPy, "# --- Phase 14: маркази иртибот ---");
    expect([...NOTIFICATION_ERROR_CODES].sort()).toEqual(fromPython.sort());
    expect(tsConstArray(commonTs, "NOTIFICATION_ERROR_CODES").sort()).toEqual(fromPython.sort());
  });

  it("ҳарду иҷозати домен дар реестри backend ҳастанд", () => {
    const constants = permissionsFile("constants.py");
    expect(constants).toContain('"notification.view"');
    expect(constants).toContain('"notification.manage_preferences"');
  });
});

// =============================================================================
// 6. Санҷиши қобилияти филтр
// =============================================================================

describe("санҷиши қобилият", () => {
  it("дар `views.py` ҳанӯз `filterset_fields` НЕСТ — санҷиш маҳз барои ҳамин ҳаст", () => {
    // Рӯзи васл шудани филтр ин тест сурх мешавад ва ҳамон рӯз санҷиш ва
    // ҳамаи баннерҳои «филтр дар сервер нест» бардошта мешаванд.
    const viewsPy = withoutPythonComments(backendFile("views.py"));
    const body = viewsPy.slice(
      viewsPy.indexOf("class NotificationViewSet"),
      viewsPy.indexOf("class WsTicketView")
    );
    expect(body).not.toContain("filterset_fields");
    expect(body).not.toContain("search_fields");
  });

  it("қимати санҷишӣ ба ҳеҷ ҳолати ВОҚЕӢ рост намеояд", () => {
    expect([...NOTIFICATION_STATUSES]).not.toContain(probeParams().status);
  });

  it("`count: 0` = филтр хонда мешавад; `count > 0` = надида гирифта мешавад", () => {
    expect(readProbe({ count: 0 })).toBe("supported");
    expect(readProbe({ count: 7 })).toBe("unsupported");
  });

  it("хатои 400/422 низ «дастгирӣ мешавад» аст, ҳар хатои дигар — «номаълум»", () => {
    const raise = (status: number): ApiClientError =>
      new ApiClientError(status, {
        code: "validation_error",
        message: "x",
        details: null,
        request_id: "req-1",
      });
    expect(readProbeError(raise(400))).toBe("supported");
    expect(readProbeError(raise(422))).toBe("supported");
    expect(readProbeError(raise(403))).toBe("unknown");
    expect(readProbeError(new TypeError("network"))).toBe("unknown");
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
      return (value ?? { count: 0, next: null, previous: null, results: [] }) as {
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
  it("шумораи нохонда БЕ тасдиқи филтр `null` мемонад", async () => {
    // Сарҳад филтрро надида мегирад -> `count` шумораи ҲАМАИ сатрҳост, на
    // нохондаҳо. Зангӯла бояд рақами дурӯғ нанависад.
    const { api } = stubHttp({
      "/notifications/": { count: 12, next: null, previous: null, results: [] },
    });
    expect(await api.unreadCount()).toBeNull();
  });

  it("бо филтри тасдиқшуда рақам аз `count`-и СЕРВЕР меояд", async () => {
    const calls: Call[] = [];
    let first = true;
    const api = createNotificationsApi({
      get: async <T>(): Promise<T> => ({}) as T,
      getList: async <T>(path: string, params?: unknown) => {
        calls.push({ path, params });
        // Дархости ЯКУМ санҷишист (`count: 0` = филтр кор мекунад),
        // дуюмаш худи шумориш.
        const count = first ? 0 : 4;
        first = false;
        return { count, next: null, previous: null, results: [] as T[] };
      },
      post: async <T>(): Promise<T> => ({}) as T,
      patch: async <T>(): Promise<T> => ({}) as T,
      del: async (): Promise<void> => undefined,
    });
    expect(await api.unreadCount()).toBe(4);
    expect(calls).toHaveLength(2);
    expect((calls[1]?.params as { status?: string }).status).toBe("unread");
  });

  it("санҷиш ЯК бор иҷро мешавад ва баъд кэш карда мешавад", async () => {
    let probes = 0;
    const api = createNotificationsApi({
      get: async <T>(): Promise<T> => ({}) as T,
      getList: async <T>() => {
        probes += 1;
        return { count: 0, next: null, previous: null, results: [] as T[] };
      },
      post: async <T>(): Promise<T> => ({}) as T,
      patch: async <T>(): Promise<T> => ({}) as T,
      del: async (): Promise<void> => undefined,
    });
    await Promise.all([api.filterCapability(), api.filterCapability(), api.filterCapability()]);
    expect(probes).toBe(1);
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
    expect(await api.markAllRead(["a", "b", "c"])).toEqual({ marked: 2, skipped: 0 });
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
      "/notification-preferences/": { results: [{ id: "p-1", event_type: "*" }] },
    });
    expect(await api.preferences.list()).toHaveLength(1);
  });
});
