// Матни `ConstructionAuditSummary` — блоки «кӣ ва кай сохт/тағйир дод».
//
// Ин блок дар ҳар корти Phase 5 такрор мешавад ва майдонҳои умумии модел
// (`created_at`, `created_by`, `updated_at`, `updated_by`, `row_version`,
// `archived_at`) -ро нишон медиҳад.
//
// `row_version` ҳамчун «версия» дода мешавад: рақами хом ба корбар маъно
// надорад, вале ҳангоми хатои 409 маҳз ҳамин рақамро ба дастгирӣ мегӯяд.

import type { ConstructionNamespace } from "./types";

export const audit: ConstructionNamespace = {
  tg: {
    "construction.audit.title": "Маълумоти хизматӣ",
    "construction.audit.created": "Сохта шуд",
    "construction.audit.updated": "Тағйир дода шуд",
    "construction.audit.version": "Версияи сатр",
    "construction.audit.archived": "Бойгонӣ",
    "construction.audit.archivedYes": "Ба бойгонӣ бурда шудааст",
    "construction.audit.systemActor": "Система",
  },

  ru: {
    "construction.audit.title": "Служебная информация",
    "construction.audit.created": "Создано",
    "construction.audit.updated": "Изменено",
    "construction.audit.version": "Версия записи",
    "construction.audit.archived": "Архив",
    "construction.audit.archivedYes": "Отправлено в архив",
    "construction.audit.systemActor": "Система",
  },

  en: {
    "construction.audit.title": "Record details",
    "construction.audit.created": "Created",
    "construction.audit.updated": "Updated",
    "construction.audit.version": "Row version",
    "construction.audit.archived": "Archive",
    "construction.audit.archivedYes": "Moved to the archive",
    "construction.audit.systemActor": "System",
  },
};
