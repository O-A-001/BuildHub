// Мизоҷи ЭЪЛОНИ ОММАВӢ ба харидорон (Phase 16).
//
// Ду сарҳади backend аллакай тайёранд ва то ин файл ҳеҷ мизоҷ онҳоро даъват
// намекард — яъне тамоми дарвозаи розигӣ, ду ҳадди fan-out ва пешнамоиши
// ҳатмии `services_bulk` дар МАҲСУЛОТ вуҷуд надоштанд ва маркетолог ҳамоно
// рӯйхатро ба CSV содир мекард. Ҳимояи навишташуда, вале васл нашуда, аз
// набудани ҳимоя БАДТАР аст.
//
// *** ЧАРО ДУ МЕТОДИ ҶУДО, НА ЯКЕ БО БАЙРАҚИ `dryRun` ***
// `plan()` ҳеҷ сатр наменависад ва `execute()` ТАНҲО `plan_id` мегирад. Ҳамон
// қарори backend дар қабати мизоҷ такрор мешавад: имзои `execute` рӯйхати
// гирандаро умуман қабул карда наметавонад, бинобар ин фиристодани бе
// пешнамоиш аз рӯи ТИП имконнопазир аст. Як метод бо `dryRun = false`-и
// пешфарз ҳамон таваққуфро як рӯз хомӯшона гум мекард.

import type {
  MessageBulkChoices,
  MessageBulkPlan,
  MessageBulkPlanRequest,
  MessageBulkResult,
} from "@buildhub/types";
import { messageBulkScopePayload } from "@buildhub/types";
import { ApiClientError } from "../index";
import type { NotificationsHttp } from "./http";

/**
 * `POST /api/v1/messages/bulk/plan/`.
 *
 * *** ЧАРО ПРЕФИКСИ `messages/`, НА `notifications/` ***
 * `urls.py` инро ошкоро ҳуҷҷат мекунад: `notifications/` захираи КОРБАР аст
 * (ҳамаи роҳҳои он бо `recipient=request.user` баста шудаанд), партия бошад
 * объекти дигар аст — амали маркетолог бар рӯи ҳазор гиранда бо иҷозати ҶУДО.
 */
export const MESSAGE_BULK_PLAN_PATH = "/messages/bulk/plan/";

/** `POST /api/v1/messages/bulk/execute/`. */
export const MESSAGE_BULK_EXECUTE_PATH = "/messages/bulk/execute/";

/**
 * Иҷозати ҳарду сарҳад — `views_bulk.BULK_PERMISSION`.
 *
 * Сатҳи он `high` аст ва он коди ҶУДО аз `message.send` мебошад: як клик
 * тамоми базаи харидоронро ламс мекунад.
 */
export const MESSAGE_BULK_PERMISSION = "message.send_bulk";

/**
 * Хатои МАҲАЛЛӢ: `execute` бе `Idempotency-Key` даъват шуд.
 *
 * *** ЧАРО МИЗОҶ ХУДАШ МЕПАРТОЯД, НА СЕРВЕР ***
 * Сарҳад `@idempotent(..., required=True)` дорад ва бе калид `400
 * idempotency_key_missing` медиҳад — яъне сервер ҳимояи ниҳоист. Вале ин
 * камбудии КОДИ мизоҷ аст, на воридоти корбар, ва он бояд дар худи ҷои
 * даъват намоён шавад, на ҳамчун хатои валидатсияи сервер дар болои саҳифа.
 */
export class MessageBulkKeyRequiredError extends Error {
  constructor() {
    super(
      "`Idempotency-Key` барои иҷрои партия ҲАТМИСТ: такрори ҳамон калид маҳз " +
        "ҳамон ҷавобро бармегардонад ва партия ду бор намеравад.",
    );
    this.name = "MessageBulkKeyRequiredError";
  }
}

/**
 * `details.allowed`-и хатои `_validated_choice_list` — ё `null`.
 *
 * ФУНКСИЯИ СОФ. Ҳар шарти он ҷудо санҷида мешавад: ҷавоби нодурустшакл набояд
 * ба массиви қалбакӣ табдил ёбад, вагарна UI матритсаи ХАЁЛИРО месохт — маҳз
 * ҳамон тахмине, ки ин ҷо манъ аст.
 */
export function readAllowedChoices(
  error: unknown,
  field: string,
): string[] | null {
  if (!(error instanceof ApiClientError)) return null;
  const { details } = error;
  if (details === null || details === undefined || Array.isArray(details))
    return null;
  const record = details as Record<string, unknown>;
  if (record.field !== field) return null;
  const allowed = record.allowed;
  if (!Array.isArray(allowed)) return null;
  const values = allowed.filter(
    (item): item is string => typeof item === "string" && item !== "",
  );
  return values.length > 0 ? values : null;
}

/** Дархости кашф — доира + рӯйхати ХОЛӢ, ки сервер онро ошкоро рад мекунад. */
type ProbeBody = MessageBulkPlanRequest & Record<string, unknown>;

export function createMessageBulkApi(http: NotificationsHttp) {
  const plan = (body: MessageBulkPlanRequest): Promise<MessageBulkPlan> => {
    const payload: Record<string, unknown> = {
      template_code: body.template_code,
      ...messageBulkScopePayload({
        project: body.project ?? undefined,
        building: body.building ?? undefined,
        unit: body.unit ?? undefined,
      }),
    };
    // `undefined` ва рӯйхати ХОЛӢ ду маънои ҶУДО доранд (ниг.
    // `MessageBulkPlanRequest.roles`), бинобар ин майдон танҳо он гоҳ илова
    // мешавад, ки даъваткунанда онро ОШКОРО додааст — ҳатто агар холӣ бошад.
    if (body.roles !== undefined) payload.roles = [...body.roles];
    if (body.link_statuses !== undefined)
      payload.link_statuses = [...body.link_statuses];
    return http.post<MessageBulkPlan>(MESSAGE_BULK_PLAN_PATH, payload);
  };

  return {
    /**
     * Пешнамоиши ҲАТМӢ — ҳеҷ сатр навишта намешавад, ҳеҷ паём намеравад.
     *
     * Такрори он бехатар аст ва `Idempotency-Key` ин ҷо ҚАСДАН НЕСТ: ҳар
     * даъват бояд рӯйхати НАВРО бихонад, вагарна харидори байни ду пешнамоиш
     * пайдошуда ҳеҷ гоҳ ба партия намеафтод.
     */
    plan,

    /**
     * Иҷрои ВОҚЕӢ — танҳо аз рӯи `plan_id`.
     *
     * `idempotencyKey` аргументи ҲАТМИСТ ва пешфарз НАДОРАД: калиди худсохти
     * дохилӣ дар ҳар даъват НАВ мешуд ва маҳз ҳамон такроре мегузашт, ки
     * сарлавҳа бояд бандад (клики дукарата, retry-и шабака, reload-и саҳифа).
     * Соҳиби калид ҳамон ҷоест, ки медонад «ин ҳамон амал аст ё амали нав».
     */
    execute: (
      planId: string,
      idempotencyKey: string,
    ): Promise<MessageBulkResult> => {
      if (typeof idempotencyKey !== "string" || idempotencyKey.trim() === "") {
        return Promise.reject(new MessageBulkKeyRequiredError());
      }
      return http.post<MessageBulkResult>(
        MESSAGE_BULK_EXECUTE_PATH,
        { plan_id: planId },
        idempotencyKey,
      );
    },

    /**
     * Қиматҳои иҷозатдодашудаи `roles`/`link_statuses` — аз ХУДИ СЕРВЕР.
     *
     * *** ЧАРО КАШФ, НА РӮЙХАТИ ДАСТИИ FRONTEND ***
     * Ин ду филтр ба `apps.portal.models_property` тааллуқ доранд ва ҳеҷ
     * сарҳади каталог надоранд. Нусхаи дастӣ дар мизоҷ рӯзи илова шудани
     * нақши нав хомӯшона кӯҳна мешуд ва корбар «қимати номаълум»-и худи
     * худро мегирифт. `_validated_choice_list` бошад рӯйхати ПУРРАи
     * иҷозатдодашударо дар `details.allowed` ОШКОРО менависад.
     *
     * *** ЧАРО ИН БЕХАТАР АСТ ***
     * `/plan/` ҳеҷ сатр наменависад, ва валидатсияи филтр дар
     * `customer_recipients` ПЕШ аз ҳар пурсиши базавӣ меравад — яъне ду
     * дархости кашф ҳатто пурсиши гарони аудиторияро оғоз намекунанд.
     *
     * *** ЧАРО ДУ ДАРХОСТ, НА ЯКЕ ***
     * Backend `roles`-ро ПЕШ аз `link_statuses` месанҷад ва дар аввалин хато
     * бармегардад. Дархости дуюм нақшҳои АЛЛАКАЙ кашфшударо мефиристад (то аз
     * дарвозаи якум бигзарад) ва рӯйхати холии `link_statuses`-ро — то маҳз
     * ҳамон филтр хато диҳад.
     *
     * ҲЕҶ ГОҲ НАМЕПАРТОЯД: агар сервер ҷавоби дигар диҳад (403, 404-и доира,
     * ҳадди fan-out), натиҷа рӯйхати ХОЛӢ мемонад ва саҳифа матритсаро умуман
     * намесозад — пешфарзи backend бетағйир кор мекунад.
     */
    discoverChoices: async (
      scope: Pick<
        MessageBulkPlanRequest,
        "template_code" | "project" | "building" | "unit"
      >,
    ): Promise<MessageBulkChoices> => {
      const base: ProbeBody = { ...scope };
      const roles = await plan({ ...base, roles: [] }).then(
        // Ҷавоби МУВАФФАҚ ин ҷо ғайричашмдошт аст: `roles: []` бояд рад шавад.
        // Агар рӯзе backend онро қабул кунад, кашф хомӯшона «мо намедонем»
        // мемонад — ва ин дурусттар аз тахмин кардани рӯйхат аст.
        () => null,
        (error: unknown) => readAllowedChoices(error, "roles"),
      );
      const linkStatuses = await plan({
        ...base,
        // Нақшҳои кашфшуда аз дарвозаи якум мегузаранд; агар кашф нашуда
        // бошанд, майдон умуман фиристода намешавад (пешфарзи backend).
        ...(roles === null ? {} : { roles }),
        link_statuses: [],
      }).then(
        () => null,
        (error: unknown) => readAllowedChoices(error, "link_statuses"),
      );
      return { roles: roles ?? [], link_statuses: linkStatuses ?? [] };
    },
  };
}

export type MessageBulkApi = ReturnType<typeof createMessageBulkApi>;
