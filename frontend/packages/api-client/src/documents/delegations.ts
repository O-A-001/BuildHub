// Делегатсияи тасдиқ — `apps/documents/views_inbox.py::ApprovalDelegationViewSet`.
//
// *** ЧАРО ДУ РОҲИ БЕКОРКУНӢ ***
// `DELETE /delegations/{id}/` ва `POST /delegations/{id}/revoke/` ҳарду сатрро
// бекор мекунанд ва ҳеҷ кадоме онро ҳазф намекунад. Фарқ дар ду чиз аст:
//   * `revoke/` САБАБ мегирад (ба аудит меравад) ва сатри навшударо
//     бармегардонад — маҳз он барои UI лозим аст;
//   * `DELETE` танҳо `204` медиҳад ва барои мизоҷи оддии REST мемонад.
// UI ҳамеша `revoke` -ро истифода мебарад: пас аз `204` он маҷбур мешуд
// рӯйхатро аз нав хонад, то ҳолати `is_active=false`-ро бубинад.

import type {
  ApprovalDelegation,
  ApprovalDelegationCreateBody,
  ApprovalDelegationListFilters,
  ApprovalDelegationRevokeBody,
  ApprovalDelegationUpdateBody,
  Paginated,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { DOCUMENTS_DELEGATIONS_ROOT, type DocumentsHttp } from "./http";

export function createDocumentsDelegationsApi(http: DocumentsHttp) {
  const detail = (id: UUID): string => `${DOCUMENTS_DELEGATIONS_ROOT}${id}/`;

  return {
    /**
     * `GET /documents/delegations/` — `approval.delegate_manage`.
     *
     * Корбари бе `approval.delegate_for_others` ТАНҲО сатрҳои ХУДРО мебинад
     * (ҳам ҳамчун делегатор, ҳам ҳамчун делегат). Ин филтр дар BACKEND аст ва
     * UI онро такрор НАМЕКУНАД: рӯйхати делегатсияҳои тамоми ширкат маънои
     * «кӣ дар кадом ҳафта ба рухсатӣ меравад»-ро дорад ва ин маълумоти кадрист.
     */
    list: (params?: ApprovalDelegationListFilters) =>
      http.getList<ApprovalDelegation>(DOCUMENTS_DELEGATIONS_ROOT, params as QueryParams),

    get: (id: UUID) => http.get<ApprovalDelegation>(detail(id)),

    /**
     * `POST /documents/delegations/` — 201.
     *
     * `idempotencyKey` ИХТИЁРИСТ (`@idempotent(..., required=False)`), вале
     * UI онро ҳамеша мефиристад: такрори шабакавӣ ду делегатсияи якхеларо
     * месохт ва корбар танҳо якеро мебинад — дуюмаш то охири тиреза зинда
     * мемонад.
     *
     * Хатоҳои интизорӣ: `422 approval_delegation_invalid`
     * (`details.reason` = `self`/`dates`/`duration`/`scope`/`inactive`) ва
     * `422 approval_delegation_cycle` (`details.chain`).
     */
    create: (body: ApprovalDelegationCreateBody, idempotencyKey?: string) =>
      http.post<ApprovalDelegation>(DOCUMENTS_DELEGATIONS_ROOT, body, idempotencyKey),

    /**
     * `PATCH /documents/delegations/{id}/` — тиреза ва доира.
     *
     * `expected_version` дар БАДАН ҲАТМИСТ (`ApprovalDelegationUpdateSerializer`)
     * ва тип онро маҷбур мекунад: ягон роҳи typed-и даъвати ин метод бе версия
     * вуҷуд надорад. Version-и кӯҳна `409 stale_version` медиҳад.
     *
     * `delegator`/`delegate` дар бадан НЕСТАНД — ивази онҳо делегатсияи ДИГАР
     * аст ва бояд аудити худро дошта бошад.
     */
    update: (id: UUID, body: ApprovalDelegationUpdateBody) =>
      http.patch<ApprovalDelegation>(detail(id), body),

    /**
     * `POST /documents/delegations/{id}/revoke/` — бекоркунӣ бо сабаб.
     *
     * `expected_version` ИХТИЁРИСТ: такрори бекоркунӣ idempotent аст ва сатри
     * аллакай бекоршуда ҳамон тавр бармегардад, бе 409.
     */
    revoke: (id: UUID, body: ApprovalDelegationRevokeBody = {}, idempotencyKey?: string) =>
      http.post<ApprovalDelegation>(`${detail(id)}revoke/`, body, idempotencyKey),

    /**
     * `DELETE /documents/delegations/{id}/` — ҳамон бекоркунӣ, вале `204`.
     *
     * Бадан фиристода мешавад, зеро seam-и домен онро дастгирӣ мекунад ва
     * қарордоди ЯГОНАИ лоиҳа (`expected_version` дар `request.data`) нигоҳ
     * дошта мешавад. Backend онро ҳоло намехонад — ва маҳз аз ин рӯ бадан
     * ихтиёрист.
     */
    remove: (id: UUID, body?: ApprovalDelegationRevokeBody) => http.del(detail(id), body),
  };
}

export type DocumentsDelegationsApi = ReturnType<typeof createDocumentsDelegationsApi>;
