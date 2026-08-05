// Матни пойдевор (Phase 6.1): танзимоти таъминот ва сиёсатҳои тасдиқ.

import type { ProcurementNamespace } from "./types";

export const foundation: ProcurementNamespace = {
  tg: {
    // --- танзимот ---
    "procurement.settings.title": "Танзимоти таъминот",
    "procurement.settings.subtitle": "Танзимоти умумии ширкат барои харид ва анбор",
    "procurement.settings.defaultCurrency": "Асъори пешфарз",
    "procurement.settings.overReceiptTolerance": "Таҳаммули изофаи қабул (%)",
    "procurement.settings.allowNegativeStock": "Захираи манфӣ иҷозат",
    "procurement.settings.selfApprovalAllowed": "Худтасдиқ иҷозат",
    "procurement.settings.saveHint": "Тағйирот ба ҳуҷҷатҳои нав таъсир мерасонад.",

    // --- сиёсатҳои тасдиқ ---
    "procurement.approvalPolicies.title": "Сиёсатҳои тасдиқ",
    "procurement.approvalPolicies.subtitle": "Занҷири тасдиқ аз рӯи навъи ҳуҷҷат ва маблағ",
    "procurement.approvalPolicies.createTitle": "Сиёсати нав",
    "procurement.approvalPolicies.editTitle": "Таҳрири сиёсат",
    "procurement.approvalPolicies.emptyTitle": "Ҳоло сиёсат нест",
    "procurement.approvalPolicies.emptyHint":
      "Барои навъи ҳуҷҷат ва диапазони маблағ сиёсат созед.",
    "procurement.approvalPolicies.documentType": "Навъи ҳуҷҷат",
    "procurement.approvalPolicies.minAmount": "Маблағ аз",
    "procurement.approvalPolicies.maxAmount": "Маблағ то",
    "procurement.approvalPolicies.maxAmountHint": "Холӣ = то беохир.",
    "procurement.approvalPolicies.isActive": "Фаъол",
    "procurement.approvalPolicies.steps": "Қадамҳои занҷир",
    "procurement.approvalPolicies.step.sequence": "Тартиб",
    "procurement.approvalPolicies.step.approverRole": "Нақши тасдиқкунанда",
    "procurement.approvalPolicies.step.approverUser": "Корбари тасдиқкунанда",
    "procurement.approvalPolicies.step.isParallel": "Параллелӣ",
    "procurement.approvalPolicies.stepsReplaceHint":
      "Ҳангоми навсозӣ занҷир ПУРРА иваз мешавад — рӯйхати нави қадамҳоро пур кунед.",
  },

  ru: {
    // --- настройки ---
    "procurement.settings.title": "Настройки снабжения",
    "procurement.settings.subtitle": "Общие настройки компании для закупок и склада",
    "procurement.settings.defaultCurrency": "Валюта по умолчанию",
    "procurement.settings.overReceiptTolerance": "Допуск избыточной приёмки (%)",
    "procurement.settings.allowNegativeStock": "Разрешить отрицательный запас",
    "procurement.settings.selfApprovalAllowed": "Разрешить самоутверждение",
    "procurement.settings.saveHint": "Изменения влияют на новые документы.",

    // --- политики согласования ---
    "procurement.approvalPolicies.title": "Политики согласования",
    "procurement.approvalPolicies.subtitle": "Цепочка согласования по типу документа и сумме",
    "procurement.approvalPolicies.createTitle": "Новая политика",
    "procurement.approvalPolicies.editTitle": "Изменение политики",
    "procurement.approvalPolicies.emptyTitle": "Политик пока нет",
    "procurement.approvalPolicies.emptyHint":
      "Создайте политику для типа документа и диапазона сумм.",
    "procurement.approvalPolicies.documentType": "Тип документа",
    "procurement.approvalPolicies.minAmount": "Сумма от",
    "procurement.approvalPolicies.maxAmount": "Сумма до",
    "procurement.approvalPolicies.maxAmountHint": "Пусто = без ограничения.",
    "procurement.approvalPolicies.isActive": "Активна",
    "procurement.approvalPolicies.steps": "Шаги цепочки",
    "procurement.approvalPolicies.step.sequence": "Порядок",
    "procurement.approvalPolicies.step.approverRole": "Роль согласующего",
    "procurement.approvalPolicies.step.approverUser": "Согласующий пользователь",
    "procurement.approvalPolicies.step.isParallel": "Параллельный",
    "procurement.approvalPolicies.stepsReplaceHint":
      "При обновлении цепочка заменяется ЦЕЛИКОМ — заполните новый список шагов.",
  },

  en: {
    // --- settings ---
    "procurement.settings.title": "Procurement settings",
    "procurement.settings.subtitle": "Company-wide settings for purchasing and warehousing",
    "procurement.settings.defaultCurrency": "Default currency",
    "procurement.settings.overReceiptTolerance": "Over-receipt tolerance (%)",
    "procurement.settings.allowNegativeStock": "Allow negative stock",
    "procurement.settings.selfApprovalAllowed": "Allow self-approval",
    "procurement.settings.saveHint": "Changes affect new documents.",

    // --- approval policies ---
    "procurement.approvalPolicies.title": "Approval policies",
    "procurement.approvalPolicies.subtitle": "Approval chain by document type and amount",
    "procurement.approvalPolicies.createTitle": "New policy",
    "procurement.approvalPolicies.editTitle": "Edit policy",
    "procurement.approvalPolicies.emptyTitle": "No policies yet",
    "procurement.approvalPolicies.emptyHint":
      "Create a policy for a document type and an amount range.",
    "procurement.approvalPolicies.documentType": "Document type",
    "procurement.approvalPolicies.minAmount": "Amount from",
    "procurement.approvalPolicies.maxAmount": "Amount to",
    "procurement.approvalPolicies.maxAmountHint": "Empty = unbounded.",
    "procurement.approvalPolicies.isActive": "Active",
    "procurement.approvalPolicies.steps": "Chain steps",
    "procurement.approvalPolicies.step.sequence": "Sequence",
    "procurement.approvalPolicies.step.approverRole": "Approver role",
    "procurement.approvalPolicies.step.approverUser": "Approver user",
    "procurement.approvalPolicies.step.isParallel": "Parallel",
    "procurement.approvalPolicies.stepsReplaceHint":
      "On update the chain is replaced WHOLESALE — provide the full new list of steps.",
  },
};
