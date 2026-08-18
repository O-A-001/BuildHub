// Номи 25 навъи ҳуҷҷат — `documents.kinds.<code>.label` (Phase 13).
//
// *** САРЧАШМАИ РӮЙХАТ ***
// Кодҳо АЙНАН аз `backend/apps/documents/registry.py::_KINDS` гирифта шудаанд ва
// дар `@buildhub/types` ҳамчун `DOCUMENT_KIND_CODES` низ ҳастанд. Тести
// қарордоди `api-client` ҳар дуро бо худи Python муқоиса мекунад, ва тести
// parity-и ҳамин пакет месанҷад, ки ҳар код дар ҳар се забон ном дорад.
//
// *** ЧАРО НОМҲО «ЗАМИМА»-И УМУМӢ НЕСТАНД ***
// Ҳашт навъ дар backend майдони `title` надоранд ва матни намоишии онҳо
// `caption`/`issuer`/`document_number` мебошад. Агар ҳамаи онҳо дар феҳрист
// «Замима» ном мегирифтанд, сатрҳо аз ҳам фарқ намекарданд ва филтри навъ
// бемаъно мешуд. Аз ин рӯ ҳар код номи ХУДРО мегирад — маҳз он номе, ки
// корбари ҳамон модул истифода мебарад.
//
// *** ЧАРО `construction_document` НОМИ ОДДӢ ДОРАД ***
// Он ЯК навъ аз 25-то мебошад, на «маркази ҳуҷҷати сохтмон». Маркази нав
// саҳифаи он домениро ИВАЗ НАМЕКУНАД: сатр ба `/construction/documents/{id}`
// мебарад ва ҳеҷ калиди `construction.documents.*` ин ҷо такрор намешавад.

import type { DocumentsNamespace } from "./types";

export const kinds: DocumentsNamespace = {
  tg: {
    // --- сохтмон ---
    "documents.kinds.construction_document.label": "Ҳуҷҷати сохтмон",
    "documents.kinds.daily_report_attachment.label": "Замимаи ҳисоботи рӯзона",
    "documents.kinds.construction_task_attachment.label": "Замимаи вазифаи сохтмон",
    "documents.kinds.defect_evidence.label": "Далели нуқс",
    "documents.kinds.inspection_evidence.label": "Далели санҷиш",
    "documents.kinds.quality_certificate.label": "Сертификати сифат",
    "documents.kinds.progress_evidence.label": "Далели пешрафт",
    // --- инвентари объект ---
    "documents.kinds.project_document.label": "Ҳуҷҷати лоиҳа",
    "documents.kinds.building_document.label": "Ҳуҷҷати бино",
    "documents.kinds.unit_document.label": "Ҳуҷҷати объект",
    "documents.kinds.project_public_document.label": "Ҳуҷҷати оммавии лоиҳа",
    "documents.kinds.building_public_document.label": "Ҳуҷҷати оммавии бино",
    // --- портали муштарӣ ---
    "documents.kinds.customer_contract_document.label": "Ҳуҷҷати шартномаи муштарӣ",
    "documents.kinds.handover_document.label": "Ҳуҷҷати супоридани калид",
    "documents.kinds.payment_proof.label": "Далели пардохти муштарӣ",
    "documents.kinds.customer_request_attachment.label": "Замимаи муроҷиати муштарӣ",
    "documents.kinds.warranty_request_evidence.label": "Далели дархости кафолат",
    // --- таъминот ---
    "documents.kinds.supplier_document.label": "Ҳуҷҷати таъминотчӣ",
    "documents.kinds.supplier_contract.label": "Шартномаи таъминотчӣ",
    // --- молия ---
    "documents.kinds.invoice_attachment.label": "Замимаи ҳисобнома",
    "documents.kinds.project_contract.label": "Шартномаи лоиҳа",
    // --- таҷҳизот ---
    "documents.kinds.equipment_document.label": "Ҳуҷҷати таҷҳизот",
    "documents.kinds.equipment_downtime_attachment.label": "Замимаи корношоямии таҷҳизот",
    "documents.kinds.goods_receipt_attachment.label": "Замимаи қабули мол",
    // --- кадрҳо ---
    "documents.kinds.worker_document.label": "Ҳуҷҷати корманд",
    "documents.kinds.worker_certification.label": "Сертификати тахассуси корманд",
    // --- CRM ---
    "documents.kinds.crm_attachment.label": "Замимаи CRM",
  },

  ru: {
    "documents.kinds.construction_document.label": "Строительный документ",
    "documents.kinds.daily_report_attachment.label": "Вложение ежедневного отчёта",
    "documents.kinds.construction_task_attachment.label": "Вложение строительной задачи",
    "documents.kinds.defect_evidence.label": "Подтверждение дефекта",
    "documents.kinds.inspection_evidence.label": "Подтверждение проверки",
    "documents.kinds.quality_certificate.label": "Сертификат качества",
    "documents.kinds.progress_evidence.label": "Подтверждение прогресса",
    "documents.kinds.project_document.label": "Документ проекта",
    "documents.kinds.building_document.label": "Документ здания",
    "documents.kinds.unit_document.label": "Документ объекта",
    "documents.kinds.project_public_document.label": "Публичный документ проекта",
    "documents.kinds.building_public_document.label": "Публичный документ здания",
    "documents.kinds.customer_contract_document.label": "Документ договора клиента",
    "documents.kinds.handover_document.label": "Документ передачи ключей",
    "documents.kinds.payment_proof.label": "Подтверждение оплаты клиента",
    "documents.kinds.customer_request_attachment.label": "Вложение обращения клиента",
    "documents.kinds.warranty_request_evidence.label": "Подтверждение гарантийной заявки",
    "documents.kinds.supplier_document.label": "Документ поставщика",
    "documents.kinds.supplier_contract.label": "Договор поставщика",
    "documents.kinds.invoice_attachment.label": "Вложение счёта",
    "documents.kinds.project_contract.label": "Договор проекта",
    "documents.kinds.equipment_document.label": "Документ оборудования",
    "documents.kinds.equipment_downtime_attachment.label": "Вложение простоя оборудования",
    "documents.kinds.goods_receipt_attachment.label": "Вложение приёмки товара",
    "documents.kinds.worker_document.label": "Документ сотрудника",
    "documents.kinds.worker_certification.label": "Сертификат квалификации сотрудника",
    "documents.kinds.crm_attachment.label": "Вложение CRM",
  },

  en: {
    "documents.kinds.construction_document.label": "Construction document",
    "documents.kinds.daily_report_attachment.label": "Daily report attachment",
    "documents.kinds.construction_task_attachment.label": "Construction task attachment",
    "documents.kinds.defect_evidence.label": "Defect evidence",
    "documents.kinds.inspection_evidence.label": "Inspection evidence",
    "documents.kinds.quality_certificate.label": "Quality certificate",
    "documents.kinds.progress_evidence.label": "Progress evidence",
    "documents.kinds.project_document.label": "Project document",
    "documents.kinds.building_document.label": "Building document",
    "documents.kinds.unit_document.label": "Unit document",
    "documents.kinds.project_public_document.label": "Public project document",
    "documents.kinds.building_public_document.label": "Public building document",
    "documents.kinds.customer_contract_document.label": "Customer contract document",
    "documents.kinds.handover_document.label": "Handover document",
    "documents.kinds.payment_proof.label": "Customer payment proof",
    "documents.kinds.customer_request_attachment.label": "Customer request attachment",
    "documents.kinds.warranty_request_evidence.label": "Warranty request evidence",
    "documents.kinds.supplier_document.label": "Supplier document",
    "documents.kinds.supplier_contract.label": "Supplier contract",
    "documents.kinds.invoice_attachment.label": "Invoice attachment",
    "documents.kinds.project_contract.label": "Project contract",
    "documents.kinds.equipment_document.label": "Equipment document",
    "documents.kinds.equipment_downtime_attachment.label": "Equipment downtime attachment",
    "documents.kinds.goods_receipt_attachment.label": "Goods receipt attachment",
    "documents.kinds.worker_document.label": "Worker document",
    "documents.kinds.worker_certification.label": "Worker certification",
    "documents.kinds.crm_attachment.label": "CRM attachment",
  },
};
