// Табдили ҷавобҳои ВОҚЕИИ serializer ба шаклҳои қабати муштарак.
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД — ДАРСИ PHASE 4.5 ***
// Компонентҳои муштарак (`ConstructionTimeline`, `ConstructionApprovalPanel`)
// шакли НОРМАЛИЗОНИДАШУДА мегиранд. Ҳуҷҷат бошад ду фарқи ОШКОРО дорад:
//
//   1. `serializers_document.ConstructionStatusHistorySerializer`
//      `changed_by_name`-ро УМУМАН НАДОРАД (бар хилофи `TaskHistorySerializer`
//      ва `DefectHistorySerializer`). Агар сатр «мустақиман» ба лента дода
//      мешуд, TypeScript шикоят мекард — ё бадтар, бо `as` хомӯш мешуд ва дар
//      экран `undefined` пайдо мешуд.
//   2. `ConstructionDocumentApprovalSerializer` `approver`-и ID медиҳад ва
//      НОМИ корбарро не.
//
// Ҳарду ҷой ошкоро бо сатри ХОЛӢ пур мешаванд ва UI сатри холиро ҳамчун
// «система/номаълум» нишон медиҳад — ҳеҷ ҷо `undefined` ба render намерасад.
//
// МАНБАИ ҲАҚИҚАТ: `backend/apps/construction/serializers_document.py`.

import type {
  ConstructionDocumentApproval,
  ConstructionDocumentHistoryEntry,
} from "@buildhub/types";
import type { ConstructionApprovalRecord, ConstructionHistoryRow } from "../shared";

/**
 * Сатри таърихи ҳуҷҷат -> сатри лентаи муштарак.
 *
 * `changed_by_name` сатри ХОЛӢ мешавад: `ConstructionTimeline` худаш онро ба
 * `construction.timeline.actorSystem` табдил медиҳад. Гузоштани `changed_by`
 * (UUID) ба ҷои ном рад шуд — корбар дар лента сатри UUID медид ва фикр
 * мекард, ки ин номи система аст.
 */
export function documentHistoryRow(
  entry: ConstructionDocumentHistoryEntry
): ConstructionHistoryRow {
  return {
    id: entry.id,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id,
    from_status: entry.from_status,
    to_status: entry.to_status,
    reason: entry.reason,
    changed_by: entry.changed_by,
    changed_by_name: "",
    occurred_at: entry.occurred_at,
    metadata: entry.metadata,
  };
}

/**
 * Қарори тасдиқи ҳуҷҷат -> сатри панели муштарак.
 *
 * `detail` рақами НАВБАТ мешавад (`sequence`): маҳз он ба корбар мегӯяд, ки
 * ин имзо чандум аст дар занҷир. Дар домени пешрафт ҳамон ҷой фоизро дорад —
 * барои ҳамин майдон номи бетараф `detail` дорад.
 */
export function documentApprovalRecord(
  row: ConstructionDocumentApproval
): ConstructionApprovalRecord {
  return {
    id: row.id,
    decision: row.decision,
    note: row.comment,
    decidedByName: "",
    decidedById: row.approver,
    decidedAt: row.decided_at,
    detail: String(row.sequence),
  };
}
