// Феҳристи хавфҳо (Phase 10): категория, ҳолат, сатҳ, эҳтимол ва таъсир.
//
// *** МАТРИТСАИ ХАВФ (5×5) ***
// `RiskMatrix` дар UI grid-и CSS аст, на SVG: ҳар ҳуҷайра тугмаи воқеӣ бо
// рақами МАТНӢ ва `aria-label`-и пурра мебошад. Матни он аз ҳамин ҷо сохта
// мешавад: `executive.risks.likelihood` + нишонаи эҳтимол,
// `executive.risks.impact` + нишонаи таъсир ва `executive.risks.matrixUnit`
// баъди шумора. Ҳеҷ ҷумлаи тайёр бо placeholder нест — тартиби калимаҳо дар
// ҳар се забон табиӣ мемонад.

import type { ExecutiveNamespace } from "./types";

export const risk: ExecutiveNamespace = {
  tg: {
    // --- бахш ---
    "executive.risks.title": "Феҳристи хавфҳо",
    "executive.risks.subtitle": "Хавфҳои ошкоршуда, чораҳо ва масъулон",
    "executive.risks.matrixTitle": "Матритсаи хавф",
    "executive.risks.matrixHint": "Ҳуҷайраро пахш кунед, то хавфҳои он гурӯҳ намоён шаванд.",
    "executive.risks.matrixUnit": "хавф",
    "executive.risks.matrixListTitle": "Рӯйхати ҳуҷайраҳо",
    "executive.risks.likelihood": "Эҳтимол",
    "executive.risks.impact": "Таъсир",
    "executive.risks.level": "Сатҳи хавф",
    "executive.risks.category": "Категория",
    "executive.risks.owner": "Масъул",
    "executive.risks.mitigation": "Чораи коҳиш",
    "executive.risks.dueDate": "Мӯҳлат",
    "executive.risks.identifiedAt": "Санаи ошкор",
    "executive.risks.reviewedAt": "Санаи баррасӣ",
    "executive.risks.project": "Лоиҳа",
    "executive.risks.empty": "Хавфи сабтшуда нест",

    // --- enum: категория ---
    "executive.riskCategory.schedule": "Ҷадвал",
    "executive.riskCategory.budget": "Буҷа",
    "executive.riskCategory.quality": "Сифат",
    "executive.riskCategory.safety": "Бехатарӣ",
    "executive.riskCategory.legal": "Ҳуқуқӣ",
    "executive.riskCategory.market": "Бозор",
    "executive.riskCategory.supply": "Таъминот",
    "executive.riskCategory.workforce": "Қувваи корӣ",
    "executive.riskCategory.financial": "Молиявӣ",
    "executive.riskCategory.environmental": "Экологӣ",
    "executive.riskCategory.reputational": "Обрӯӣ",
    "executive.riskCategory.other": "Дигар",

    // --- enum: ҳолат ---
    "executive.riskStatus.open": "Кушода",
    "executive.riskStatus.mitigating": "Дар ҳоли коҳиш",
    "executive.riskStatus.monitoring": "Дар назорат",
    "executive.riskStatus.escalated": "Ба сатҳи боло бардошта",
    "executive.riskStatus.accepted": "Қабулшуда",
    "executive.riskStatus.closed": "Баста",

    // --- enum: сатҳ ---
    "executive.riskLevel.low": "Паст",
    "executive.riskLevel.medium": "Миёна",
    "executive.riskLevel.high": "Баланд",
    "executive.riskLevel.critical": "Бӯҳронӣ",

    // --- enum: эҳтимол (5 зина) ---
    "executive.riskLikelihood.rare": "Хеле кам",
    "executive.riskLikelihood.unlikely": "Эҳтимоли кам",
    "executive.riskLikelihood.possible": "Мумкин",
    "executive.riskLikelihood.likely": "Эҳтимоли зиёд",
    "executive.riskLikelihood.almost_certain": "Тақрибан ҳатмӣ",

    // --- enum: таъсир (5 зина) ---
    "executive.riskImpact.negligible": "Ночиз",
    "executive.riskImpact.minor": "Хурд",
    "executive.riskImpact.moderate": "Миёна",
    "executive.riskImpact.major": "Ҷиддӣ",
    "executive.riskImpact.severe": "Вазнин",
  },

  ru: {
    "executive.risks.title": "Реестр рисков",
    "executive.risks.subtitle": "Выявленные риски, меры и ответственные",
    "executive.risks.matrixTitle": "Матрица рисков",
    "executive.risks.matrixHint": "Нажмите ячейку, чтобы увидеть риски этой группы.",
    "executive.risks.matrixUnit": "рисков",
    "executive.risks.matrixListTitle": "Список ячеек",
    "executive.risks.likelihood": "Вероятность",
    "executive.risks.impact": "Влияние",
    "executive.risks.level": "Уровень риска",
    "executive.risks.category": "Категория",
    "executive.risks.owner": "Ответственный",
    "executive.risks.mitigation": "Меры снижения",
    "executive.risks.dueDate": "Срок",
    "executive.risks.identifiedAt": "Дата выявления",
    "executive.risks.reviewedAt": "Дата пересмотра",
    "executive.risks.project": "Проект",
    "executive.risks.empty": "Зарегистрированных рисков нет",

    "executive.riskCategory.schedule": "Сроки",
    "executive.riskCategory.budget": "Бюджет",
    "executive.riskCategory.quality": "Качество",
    "executive.riskCategory.safety": "Безопасность",
    "executive.riskCategory.legal": "Юридический",
    "executive.riskCategory.market": "Рынок",
    "executive.riskCategory.supply": "Снабжение",
    "executive.riskCategory.workforce": "Персонал",
    "executive.riskCategory.financial": "Финансовый",
    "executive.riskCategory.environmental": "Экологический",
    "executive.riskCategory.reputational": "Репутационный",
    "executive.riskCategory.other": "Другое",

    "executive.riskStatus.open": "Открыт",
    "executive.riskStatus.mitigating": "Снижается",
    "executive.riskStatus.monitoring": "На контроле",
    "executive.riskStatus.escalated": "Эскалирован",
    "executive.riskStatus.accepted": "Принят",
    "executive.riskStatus.closed": "Закрыт",

    "executive.riskLevel.low": "Низкий",
    "executive.riskLevel.medium": "Средний",
    "executive.riskLevel.high": "Высокий",
    "executive.riskLevel.critical": "Критический",

    "executive.riskLikelihood.rare": "Крайне редко",
    "executive.riskLikelihood.unlikely": "Маловероятно",
    "executive.riskLikelihood.possible": "Возможно",
    "executive.riskLikelihood.likely": "Вероятно",
    "executive.riskLikelihood.almost_certain": "Почти наверняка",

    "executive.riskImpact.negligible": "Незначительное",
    "executive.riskImpact.minor": "Малое",
    "executive.riskImpact.moderate": "Умеренное",
    "executive.riskImpact.major": "Серьёзное",
    "executive.riskImpact.severe": "Тяжёлое",
  },

  en: {
    "executive.risks.title": "Risk register",
    "executive.risks.subtitle": "Identified risks, mitigations and owners",
    "executive.risks.matrixTitle": "Risk matrix",
    "executive.risks.matrixHint": "Select a cell to see the risks in that group.",
    "executive.risks.matrixUnit": "risks",
    "executive.risks.matrixListTitle": "Cell list",
    "executive.risks.likelihood": "Likelihood",
    "executive.risks.impact": "Impact",
    "executive.risks.level": "Risk level",
    "executive.risks.category": "Category",
    "executive.risks.owner": "Owner",
    "executive.risks.mitigation": "Mitigation",
    "executive.risks.dueDate": "Due date",
    "executive.risks.identifiedAt": "Identified at",
    "executive.risks.reviewedAt": "Reviewed at",
    "executive.risks.project": "Project",
    "executive.risks.empty": "No risks registered",

    "executive.riskCategory.schedule": "Schedule",
    "executive.riskCategory.budget": "Budget",
    "executive.riskCategory.quality": "Quality",
    "executive.riskCategory.safety": "Safety",
    "executive.riskCategory.legal": "Legal",
    "executive.riskCategory.market": "Market",
    "executive.riskCategory.supply": "Supply",
    "executive.riskCategory.workforce": "Workforce",
    "executive.riskCategory.financial": "Financial",
    "executive.riskCategory.environmental": "Environmental",
    "executive.riskCategory.reputational": "Reputational",
    "executive.riskCategory.other": "Other",

    "executive.riskStatus.open": "Open",
    "executive.riskStatus.mitigating": "Mitigating",
    "executive.riskStatus.monitoring": "Monitoring",
    "executive.riskStatus.escalated": "Escalated",
    "executive.riskStatus.accepted": "Accepted",
    "executive.riskStatus.closed": "Closed",

    "executive.riskLevel.low": "Low",
    "executive.riskLevel.medium": "Medium",
    "executive.riskLevel.high": "High",
    "executive.riskLevel.critical": "Critical",

    "executive.riskLikelihood.rare": "Rare",
    "executive.riskLikelihood.unlikely": "Unlikely",
    "executive.riskLikelihood.possible": "Possible",
    "executive.riskLikelihood.likely": "Likely",
    "executive.riskLikelihood.almost_certain": "Almost certain",

    "executive.riskImpact.negligible": "Negligible",
    "executive.riskImpact.minor": "Minor",
    "executive.riskImpact.moderate": "Moderate",
    "executive.riskImpact.major": "Major",
    "executive.riskImpact.severe": "Severe",
  },
};
