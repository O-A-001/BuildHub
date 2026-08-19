// Рамзҳои ҲАМАИ enum-ҳои таъминот дар шакли ҲАМВОР:
// `procurement.<гурӯҳ>.<код>` — ҳамон нақшаи `construction/status.ts`.
//
// САРЧАШМА: `apps/procurement/models_*.py` (TextChoices). Рӯйхати гурӯҳҳо
// дар `__tests__/parity.test.ts` (`ENUM_GROUPS`) такрор ва санҷида мешавад.

import type { ProcurementNamespace } from "./types";

export const status: ProcurementNamespace = {
  tg: {
    // --- Supplier.Status ---
    "procurement.supplierStatus.draft": "Лоиҳа",
    "procurement.supplierStatus.pending_review": "Дар баррасӣ",
    "procurement.supplierStatus.approved": "Тасдиқшуда",
    "procurement.supplierStatus.suspended": "Боздошташуда",
    "procurement.supplierStatus.blocked": "Блокшуда",
    "procurement.supplierStatus.archived": "Бойгонӣ",

    // --- Supplier.RiskStatus ---
    "procurement.riskStatus.normal": "Муқаррарӣ",
    "procurement.riskStatus.watch": "Зери назорат",
    "procurement.riskStatus.high": "Хатари баланд",

    // --- SupplierAddress.Kind ---
    "procurement.addressKind.legal": "Ҳуқуқӣ",
    "procurement.addressKind.physical": "Воқеӣ",
    "procurement.addressKind.warehouse": "Анбор",

    // --- SupplierDocument.Kind ---
    "procurement.supplierDocumentKind.registration": "Сабти давлатӣ",
    "procurement.supplierDocumentKind.tax": "Андозӣ",
    "procurement.supplierDocumentKind.quality": "Сифат",
    "procurement.supplierDocumentKind.contract": "Шартнома",
    "procurement.supplierDocumentKind.license": "Иҷозатнома",
    "procurement.supplierDocumentKind.other": "Дигар",

    // --- SupplierContract.Status ---
    "procurement.contractStatus.draft": "Лоиҳа",
    "procurement.contractStatus.active": "Амалкунанда",
    "procurement.contractStatus.expired": "Мӯҳлаташ гузашта",
    "procurement.contractStatus.terminated": "Қатъшуда",

    // --- RequirementPriority ---
    "procurement.priority.low": "Паст",
    "procurement.priority.normal": "Муқаррарӣ",
    "procurement.priority.high": "Баланд",
    "procurement.priority.urgent": "Фаврӣ",

    // --- MaterialRequirement.Source ---
    "procurement.requirementSource.manual": "Дастӣ",
    "procurement.requirementSource.construction_task": "Вазифаи сохтмон",
    "procurement.requirementSource.low_stock": "Захираи кам",

    // --- MaterialRequirement.Status ---
    "procurement.requirementStatus.open": "Кушода",
    "procurement.requirementStatus.in_request": "Дар дархост",
    "procurement.requirementStatus.sourced": "Таъмин шуда",
    "procurement.requirementStatus.cancelled": "Бекоршуда",

    // --- PurchaseRequest.Status ---
    "procurement.requestStatus.draft": "Лоиҳа",
    "procurement.requestStatus.submitted": "Пешниҳодшуда",
    "procurement.requestStatus.in_review": "Дар баррасӣ",
    "procurement.requestStatus.approved": "Тасдиқшуда",
    "procurement.requestStatus.partially_sourced": "Қисман таъмин",
    "procurement.requestStatus.fully_sourced": "Пурра таъмин",
    "procurement.requestStatus.rejected": "Радшуда",
    "procurement.requestStatus.cancelled": "Бекоршуда",
    "procurement.requestStatus.closed": "Пӯшида",

    // --- RequestForQuotation.Status ---
    "procurement.rfqStatus.draft": "Лоиҳа",
    "procurement.rfqStatus.issued": "Фиристодашуда",
    "procurement.rfqStatus.responses_pending": "Интизори ҷавобҳо",
    "procurement.rfqStatus.responses_received": "Ҷавобҳо расиданд",
    "procurement.rfqStatus.evaluating": "Дар арзёбӣ",
    "procurement.rfqStatus.awarded": "Ғолиб интихобшуда",
    "procurement.rfqStatus.closed": "Пӯшида",
    "procurement.rfqStatus.cancelled": "Бекоршуда",

    // --- SupplierQuotation.Status ---
    "procurement.quotationStatus.draft": "Лоиҳа",
    "procurement.quotationStatus.submitted": "Пешниҳодшуда",
    "procurement.quotationStatus.selected": "Интихобшуда",
    "procurement.quotationStatus.rejected": "Радшуда",
    "procurement.quotationStatus.expired": "Мӯҳлаташ гузашта",

    // --- PurchaseOrder.Status ---
    "procurement.orderStatus.draft": "Лоиҳа",
    "procurement.orderStatus.submitted": "Пешниҳодшуда",
    "procurement.orderStatus.approved": "Тасдиқшуда",
    "procurement.orderStatus.issued": "Фиристодашуда",
    "procurement.orderStatus.partially_delivered": "Қисман расонида",
    "procurement.orderStatus.delivered": "Расонидашуда",
    "procurement.orderStatus.closed": "Пӯшида",
    "procurement.orderStatus.cancelled": "Бекоршуда",

    // --- ApprovalDocumentType ---
    "procurement.documentType.PR": "Дархости харид",
    "procurement.documentType.RFQ": "Дархости нархнома",
    "procurement.documentType.PO": "Фармоиши харид",
    "procurement.documentType.GRN": "Қабули мол",
    "procurement.documentType.ISS": "Додани мавод",
    "procurement.documentType.TRF": "Интиқоли захира",
    "procurement.documentType.ADJ": "Ислоҳи захира",
    "procurement.documentType.SUPPLIER": "Таъминкунанда",
    // Навъҳои Phase 7 (молия) ва Phase 9 (портали муштарӣ). Моделҳояшон дар
    // `apps/finance`/`apps/portal` мемонанд, вале реестри навъи ҳуҷҷат ЯГОНА
    // аст — бинобар ин экрани сиёсати тасдиқи таъминот ҳамаи 22-ро дар як
    // select нишон медиҳад ва ҳар яке бояд ярлык дошта бошад.
    "procurement.documentType.BUD": "Буҷети лоиҳа",
    "procurement.documentType.EST": "Смета (ҳисоби ҳаҷм)",
    "procurement.documentType.CON": "Шартномаи лоиҳа",
    "procurement.documentType.INV": "Ҳисобномаи таъминкунанда",
    "procurement.documentType.PAY": "Пардохт",
    "procurement.documentType.CO": "Фармоиши тағйирот",
    "procurement.documentType.CUS": "Муштарӣ",
    "procurement.documentType.CSC": "Шартномаи фурӯш",
    "procurement.documentType.INS": "Ҷадвали қистҳо",
    "procurement.documentType.CPAY": "Пардохти муштарӣ",
    "procurement.documentType.RCP": "Расиди муштарӣ",
    "procurement.documentType.REQ": "Дархости муштарӣ",
    "procurement.documentType.HND": "Санади супоридани квартира",
    "procurement.documentType.WRQ": "Дархости кафолат",

    // --- ApprovalDecision.Decision ---
    "procurement.decision.approved": "Тасдиқ",
    "procurement.decision.rejected": "Рад",
    "procurement.decision.returned": "Баргардонида",
  },

  ru: {
    // --- Supplier.Status ---
    "procurement.supplierStatus.draft": "Черновик",
    "procurement.supplierStatus.pending_review": "На рассмотрении",
    "procurement.supplierStatus.approved": "Утверждён",
    "procurement.supplierStatus.suspended": "Приостановлен",
    "procurement.supplierStatus.blocked": "Заблокирован",
    "procurement.supplierStatus.archived": "В архиве",

    // --- Supplier.RiskStatus ---
    "procurement.riskStatus.normal": "Обычный",
    "procurement.riskStatus.watch": "Под наблюдением",
    "procurement.riskStatus.high": "Высокий риск",

    // --- SupplierAddress.Kind ---
    "procurement.addressKind.legal": "Юридический",
    "procurement.addressKind.physical": "Фактический",
    "procurement.addressKind.warehouse": "Склад",

    // --- SupplierDocument.Kind ---
    "procurement.supplierDocumentKind.registration": "Регистрация",
    "procurement.supplierDocumentKind.tax": "Налоговый",
    "procurement.supplierDocumentKind.quality": "Качество",
    "procurement.supplierDocumentKind.contract": "Договор",
    "procurement.supplierDocumentKind.license": "Лицензия",
    "procurement.supplierDocumentKind.other": "Прочее",

    // --- SupplierContract.Status ---
    "procurement.contractStatus.draft": "Черновик",
    "procurement.contractStatus.active": "Действует",
    "procurement.contractStatus.expired": "Истёк",
    "procurement.contractStatus.terminated": "Расторгнут",

    // --- RequirementPriority ---
    "procurement.priority.low": "Низкий",
    "procurement.priority.normal": "Обычный",
    "procurement.priority.high": "Высокий",
    "procurement.priority.urgent": "Срочный",

    // --- MaterialRequirement.Source ---
    "procurement.requirementSource.manual": "Вручную",
    "procurement.requirementSource.construction_task": "Строительная задача",
    "procurement.requirementSource.low_stock": "Низкий запас",

    // --- MaterialRequirement.Status ---
    "procurement.requirementStatus.open": "Открыта",
    "procurement.requirementStatus.in_request": "В заявке",
    "procurement.requirementStatus.sourced": "Обеспечена",
    "procurement.requirementStatus.cancelled": "Отменена",

    // --- PurchaseRequest.Status ---
    "procurement.requestStatus.draft": "Черновик",
    "procurement.requestStatus.submitted": "Подана",
    "procurement.requestStatus.in_review": "На рассмотрении",
    "procurement.requestStatus.approved": "Утверждена",
    "procurement.requestStatus.partially_sourced": "Частично обеспечена",
    "procurement.requestStatus.fully_sourced": "Полностью обеспечена",
    "procurement.requestStatus.rejected": "Отклонена",
    "procurement.requestStatus.cancelled": "Отменена",
    "procurement.requestStatus.closed": "Закрыта",

    // --- RequestForQuotation.Status ---
    "procurement.rfqStatus.draft": "Черновик",
    "procurement.rfqStatus.issued": "Разослан",
    "procurement.rfqStatus.responses_pending": "Ожидание ответов",
    "procurement.rfqStatus.responses_received": "Ответы получены",
    "procurement.rfqStatus.evaluating": "Оценка",
    "procurement.rfqStatus.awarded": "Победитель выбран",
    "procurement.rfqStatus.closed": "Закрыт",
    "procurement.rfqStatus.cancelled": "Отменён",

    // --- SupplierQuotation.Status ---
    "procurement.quotationStatus.draft": "Черновик",
    "procurement.quotationStatus.submitted": "Подано",
    "procurement.quotationStatus.selected": "Выбрано",
    "procurement.quotationStatus.rejected": "Отклонено",
    "procurement.quotationStatus.expired": "Истекло",

    // --- PurchaseOrder.Status ---
    "procurement.orderStatus.draft": "Черновик",
    "procurement.orderStatus.submitted": "Подан",
    "procurement.orderStatus.approved": "Утверждён",
    "procurement.orderStatus.issued": "Отправлен поставщику",
    "procurement.orderStatus.partially_delivered": "Частично доставлен",
    "procurement.orderStatus.delivered": "Доставлен",
    "procurement.orderStatus.closed": "Закрыт",
    "procurement.orderStatus.cancelled": "Отменён",

    // --- ApprovalDocumentType ---
    "procurement.documentType.PR": "Заявка на закупку",
    "procurement.documentType.RFQ": "Запрос котировок",
    "procurement.documentType.PO": "Заказ на закупку",
    "procurement.documentType.GRN": "Приёмка товара",
    "procurement.documentType.ISS": "Выдача материалов",
    "procurement.documentType.TRF": "Перемещение запаса",
    "procurement.documentType.ADJ": "Корректировка запаса",
    "procurement.documentType.SUPPLIER": "Поставщик",
    "procurement.documentType.BUD": "Бюджет проекта",
    "procurement.documentType.EST": "Смета (ВОР)",
    "procurement.documentType.CON": "Договор по проекту",
    "procurement.documentType.INV": "Счёт поставщика",
    "procurement.documentType.PAY": "Платёж",
    "procurement.documentType.CO": "Заказ на изменение",
    "procurement.documentType.CUS": "Клиент",
    "procurement.documentType.CSC": "Договор продажи",
    "procurement.documentType.INS": "График рассрочки",
    "procurement.documentType.CPAY": "Платёж клиента",
    "procurement.documentType.RCP": "Квитанция клиента",
    "procurement.documentType.REQ": "Обращение клиента",
    "procurement.documentType.HND": "Акт передачи квартиры",
    "procurement.documentType.WRQ": "Гарантийная заявка",

    // --- ApprovalDecision.Decision ---
    "procurement.decision.approved": "Утверждено",
    "procurement.decision.rejected": "Отклонено",
    "procurement.decision.returned": "Возвращено",
  },

  en: {
    // --- Supplier.Status ---
    "procurement.supplierStatus.draft": "Draft",
    "procurement.supplierStatus.pending_review": "Pending review",
    "procurement.supplierStatus.approved": "Approved",
    "procurement.supplierStatus.suspended": "Suspended",
    "procurement.supplierStatus.blocked": "Blocked",
    "procurement.supplierStatus.archived": "Archived",

    // --- Supplier.RiskStatus ---
    "procurement.riskStatus.normal": "Normal",
    "procurement.riskStatus.watch": "Watch list",
    "procurement.riskStatus.high": "High risk",

    // --- SupplierAddress.Kind ---
    "procurement.addressKind.legal": "Legal",
    "procurement.addressKind.physical": "Physical",
    "procurement.addressKind.warehouse": "Warehouse",

    // --- SupplierDocument.Kind ---
    "procurement.supplierDocumentKind.registration": "Registration",
    "procurement.supplierDocumentKind.tax": "Tax",
    "procurement.supplierDocumentKind.quality": "Quality",
    "procurement.supplierDocumentKind.contract": "Contract",
    "procurement.supplierDocumentKind.license": "License",
    "procurement.supplierDocumentKind.other": "Other",

    // --- SupplierContract.Status ---
    "procurement.contractStatus.draft": "Draft",
    "procurement.contractStatus.active": "Active",
    "procurement.contractStatus.expired": "Expired",
    "procurement.contractStatus.terminated": "Terminated",

    // --- RequirementPriority ---
    "procurement.priority.low": "Low",
    "procurement.priority.normal": "Normal",
    "procurement.priority.high": "High",
    "procurement.priority.urgent": "Urgent",

    // --- MaterialRequirement.Source ---
    "procurement.requirementSource.manual": "Manual",
    "procurement.requirementSource.construction_task": "Construction task",
    "procurement.requirementSource.low_stock": "Low stock",

    // --- MaterialRequirement.Status ---
    "procurement.requirementStatus.open": "Open",
    "procurement.requirementStatus.in_request": "In request",
    "procurement.requirementStatus.sourced": "Sourced",
    "procurement.requirementStatus.cancelled": "Cancelled",

    // --- PurchaseRequest.Status ---
    "procurement.requestStatus.draft": "Draft",
    "procurement.requestStatus.submitted": "Submitted",
    "procurement.requestStatus.in_review": "In review",
    "procurement.requestStatus.approved": "Approved",
    "procurement.requestStatus.partially_sourced": "Partially sourced",
    "procurement.requestStatus.fully_sourced": "Fully sourced",
    "procurement.requestStatus.rejected": "Rejected",
    "procurement.requestStatus.cancelled": "Cancelled",
    "procurement.requestStatus.closed": "Closed",

    // --- RequestForQuotation.Status ---
    "procurement.rfqStatus.draft": "Draft",
    "procurement.rfqStatus.issued": "Issued",
    "procurement.rfqStatus.responses_pending": "Responses pending",
    "procurement.rfqStatus.responses_received": "Responses received",
    "procurement.rfqStatus.evaluating": "Evaluating",
    "procurement.rfqStatus.awarded": "Awarded",
    "procurement.rfqStatus.closed": "Closed",
    "procurement.rfqStatus.cancelled": "Cancelled",

    // --- SupplierQuotation.Status ---
    "procurement.quotationStatus.draft": "Draft",
    "procurement.quotationStatus.submitted": "Submitted",
    "procurement.quotationStatus.selected": "Selected",
    "procurement.quotationStatus.rejected": "Rejected",
    "procurement.quotationStatus.expired": "Expired",

    // --- PurchaseOrder.Status ---
    "procurement.orderStatus.draft": "Draft",
    "procurement.orderStatus.submitted": "Submitted",
    "procurement.orderStatus.approved": "Approved",
    "procurement.orderStatus.issued": "Issued",
    "procurement.orderStatus.partially_delivered": "Partially delivered",
    "procurement.orderStatus.delivered": "Delivered",
    "procurement.orderStatus.closed": "Closed",
    "procurement.orderStatus.cancelled": "Cancelled",

    // --- ApprovalDocumentType ---
    "procurement.documentType.PR": "Purchase request",
    "procurement.documentType.RFQ": "Request for quotation",
    "procurement.documentType.PO": "Purchase order",
    "procurement.documentType.GRN": "Goods receipt",
    "procurement.documentType.ISS": "Material issue",
    "procurement.documentType.TRF": "Stock transfer",
    "procurement.documentType.ADJ": "Stock adjustment",
    "procurement.documentType.SUPPLIER": "Supplier",
    "procurement.documentType.BUD": "Project budget",
    "procurement.documentType.EST": "Estimate / BOQ",
    "procurement.documentType.CON": "Project contract",
    "procurement.documentType.INV": "Vendor invoice",
    "procurement.documentType.PAY": "Payment",
    "procurement.documentType.CO": "Change order",
    "procurement.documentType.CUS": "Customer",
    "procurement.documentType.CSC": "Sale contract",
    "procurement.documentType.INS": "Installment plan",
    "procurement.documentType.CPAY": "Customer payment",
    "procurement.documentType.RCP": "Customer receipt",
    "procurement.documentType.REQ": "Customer request",
    "procurement.documentType.HND": "Handover act",
    "procurement.documentType.WRQ": "Warranty request",

    // --- ApprovalDecision.Decision ---
    "procurement.decision.approved": "Approved",
    "procurement.decision.rejected": "Rejected",
    "procurement.decision.returned": "Returned",
  },
};
