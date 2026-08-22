// ҲАМАИ enum-ҳои модули сохтмон (Phase 5) дар ЯК ҷо.
//
// *** ШАКЛИ КАЛИД: `construction.<гурӯҳ>.<рамз>` — ҲАМВОР ***
// Маҳз ҳамин шаклро компонентҳои муштарак талаб мекунанд:
// `ConstructionStatusBadge` калидро ҳамчун «namespace + нуқта + code» месозад
// ва намунаи пешфарзаш `construction.status` аст; `ConstructionPriorityBadge` —
// `construction.priority`; `ConstructionEvidenceGallery` —
// `construction.evidenceKind` ва `construction.fileStatus`;
// `ConstructionLocationPicker` — `construction.locationKind`;
// `ConstructionAssigneePicker` — `construction.role`; `ConstructionTimeline` —
// `construction.entity`. Сатҳи иловагии `status.` (`construction.status.
// taskStatus.x`) ин компонентҳоро вайрон мекард — маҳз ҳамон камбудии
// Phase 4.5, ки дар он ду тараф номи майдонро худашон ихтироъ карданд.
//
// *** ЧАРО ЯК ФАЙЛ БАРОИ ҲАМАИ ENUM-ҲО ***
// Ҳамон рамз («ҳолат», «шиддат», «навъ») дар чанд экран пайдо мешавад:
// `severity` дар ҷадвали нуқсҳо ва дар ҳисоботи рӯзона, `status` дар корт ва
// дар филтр. Агар ҳар домен матни худро менавишт, ду экран ҳамон рамзро ду хел
// ном мебурданд. Ин ҷо як манбаъ аст ва ҳама аз ҳамин ҷо мехонанд.
//
// *** ГУРӮҲИ УМУМӢ ВА ГУРӮҲИ ДОМЕНӢ ***
// `construction.status.*` иттиҳоди ҳамаи ҳолатҳост — он пешфарз аст. Агар як
// рамз дар домен маънои дақиқтар дошта бошад (`in_progress` дар вазифа ва дар
// нуқс), домен `namespace="construction.taskStatus"` медиҳад ва матни хосро
// мегирад. Ҳарду роҳ кор мекунад ва ҳеҷ гоҳ рамзи хом намемонад.
//
// *** МАНБАИ РАМЗҲО — BACKEND, НА ТАХМИН ***
// Ҳар гурӯҳ бо роҳи файли Python нишон дода шудааст. Рамзҳо АЙНАН ҳамонанд, ки
// `models.TextChoices` бармегардонад — на «намуди зебошуда»-и онҳо.
//
// ФАЙЛ ДАСТӢ ТАҲРИР МЕШАВАД; тартиби гурӯҳҳо бо тартиби `ENUM_GROUPS`-и тест
// мувофиқ аст, то муқоиса осон бошад.

import type { ConstructionNamespace } from "./types";

export const status: ConstructionNamespace = {
  tg: {
    // --- status ---
    // Ҳолати УМУМӢ — иттиҳоди ҳамаи `TextChoices`-и Phase 5. Ин намунаи ПЕШФАРЗи
    // `ConstructionStatusBadge` аст (`namespace = "construction.status"`).
    "construction.status.draft": "Лоиҳа",
    "construction.status.active": "Фаъол",
    "construction.status.locked": "Қулфшуда",
    "construction.status.completed": "Анҷомёфта",
    "construction.status.archived": "Дар бойгонӣ",
    "construction.status.planned": "Ба нақша гирифташуда",
    "construction.status.at_risk": "Зери хатар",
    "construction.status.achieved": "Ба даст омад",
    "construction.status.missed": "Аз даст рафт",
    "construction.status.cancelled": "Бекоршуда",
    "construction.status.ready": "Барои кор омода",
    "construction.status.in_progress": "Дар ҷараён",
    "construction.status.blocked": "Баста",
    "construction.status.on_hold": "Таваққуф",
    "construction.status.verified": "Тасдиқшуда",
    "construction.status.submitted": "Пешниҳодшуда",
    "construction.status.approved": "Тасдиқшуда",
    "construction.status.rejected": "Радшуда",
    "construction.status.reopened": "Аз нав кушода",
    "construction.status.reversed": "Баргардонидашуда",
    "construction.status.scheduled": "Ба нақша гирифташуда",
    "construction.status.passed": "Гузашт",
    "construction.status.failed": "Нагузашт",
    "construction.status.conditional": "Шартан гузашт",
    "construction.status.pass": "Мувофиқ",
    "construction.status.fail": "Номувофиқ",
    "construction.status.not_applicable": "Татбиқ намешавад",
    "construction.status.not_checked": "Санҷида нашуд",
    "construction.status.issued": "Додашуда",
    "construction.status.revoked": "Бекоршуда (аз эътибор соқит)",
    "construction.status.open": "Кушода",
    "construction.status.assigned": "Таъиншуда",
    "construction.status.ready_for_review": "Барои санҷиш омода",
    "construction.status.resolved": "Ислоҳшуда",
    "construction.status.under_review": "Дар баррасӣ",
    "construction.status.superseded": "Иваз карда шуд",
    "construction.status.acknowledged": "Гирифтанаш тасдиқ шуд",
    "construction.status.pending": "Дар интизорӣ",
    "construction.status.approved_with_comments": "Бо эродҳо тасдиқ шуд",

    // --- wbsStatus ---
    // `models.py` — `WorkBreakdownNode.Status`.
    "construction.wbsStatus.draft": "Лоиҳа",
    "construction.wbsStatus.active": "Фаъол",
    "construction.wbsStatus.completed": "Анҷомёфта",
    "construction.wbsStatus.archived": "Дар бойгонӣ",

    // --- scheduleStatus ---
    // `models_schedule.py` — `ConstructionSchedule.Status`.
    "construction.scheduleStatus.draft": "Лоиҳа",
    "construction.scheduleStatus.active": "Фаъол",
    "construction.scheduleStatus.locked": "Қулфшуда",
    "construction.scheduleStatus.archived": "Дар бойгонӣ",

    // --- milestoneStatus ---
    // `models_schedule.py` — `ConstructionMilestone.Status`.
    "construction.milestoneStatus.planned": "Ба нақша гирифташуда",
    "construction.milestoneStatus.at_risk": "Зери хатар",
    "construction.milestoneStatus.achieved": "Ба даст омад",
    "construction.milestoneStatus.missed": "Аз даст рафт",
    "construction.milestoneStatus.cancelled": "Бекоршуда",

    // --- taskStatus ---
    // `models_task.py` — `ConstructionTask.Status`.
    "construction.taskStatus.draft": "Лоиҳа",
    "construction.taskStatus.planned": "Ба нақша гирифташуда",
    "construction.taskStatus.ready": "Барои кор омода",
    "construction.taskStatus.in_progress": "Дар ҷараён",
    "construction.taskStatus.blocked": "Баста",
    "construction.taskStatus.on_hold": "Таваққуф",
    "construction.taskStatus.completed": "Иҷрошуда",
    "construction.taskStatus.verified": "Тасдиқшуда",
    "construction.taskStatus.cancelled": "Бекоршуда",

    // --- dailyReportStatus ---
    // `models_daily.py` — `DailyReportStatus`.
    "construction.dailyReportStatus.draft": "Лоиҳа",
    "construction.dailyReportStatus.submitted": "Пешниҳодшуда",
    "construction.dailyReportStatus.approved": "Тасдиқшуда",
    "construction.dailyReportStatus.rejected": "Радшуда",
    "construction.dailyReportStatus.reopened": "Аз нав кушода",

    // --- progressStatus ---
    // `models_progress.py` — `ProgressStatus`.
    "construction.progressStatus.draft": "Лоиҳа",
    "construction.progressStatus.submitted": "Пешниҳодшуда",
    "construction.progressStatus.approved": "Тасдиқшуда",
    "construction.progressStatus.rejected": "Радшуда",
    "construction.progressStatus.reversed": "Баргардонидашуда",

    // --- inspectionStatus ---
    // `models_inspection.py` — `InspectionStatus`.
    "construction.inspectionStatus.draft": "Лоиҳа",
    "construction.inspectionStatus.scheduled": "Ба нақша гирифташуда",
    "construction.inspectionStatus.in_progress": "Дар ҷараён",
    "construction.inspectionStatus.passed": "Гузашт",
    "construction.inspectionStatus.failed": "Нагузашт",
    "construction.inspectionStatus.conditional": "Шартан гузашт",
    "construction.inspectionStatus.cancelled": "Бекоршуда",

    // --- itemResult ---
    // `models_inspection.py` — `ItemResult` (натиҷаи банди санҷиш).
    "construction.itemResult.pass": "Мувофиқ",
    "construction.itemResult.fail": "Номувофиқ",
    "construction.itemResult.not_applicable": "Татбиқ намешавад",
    "construction.itemResult.not_checked": "Санҷида нашуд",

    // --- certificateStatus ---
    // `models_inspection.py` — `CertificateStatus`.
    "construction.certificateStatus.draft": "Лоиҳа",
    "construction.certificateStatus.issued": "Додашуда",
    "construction.certificateStatus.revoked": "Бекоршуда",

    // --- defectStatus ---
    // `models_defect.py` — `DefectStatus`.
    "construction.defectStatus.open": "Кушода",
    "construction.defectStatus.assigned": "Таъиншуда",
    "construction.defectStatus.in_progress": "Дар ҷараёни ислоҳ",
    "construction.defectStatus.ready_for_review": "Барои санҷиш омода",
    "construction.defectStatus.resolved": "Ислоҳшуда",
    "construction.defectStatus.verified": "Тасдиқшуда",
    "construction.defectStatus.reopened": "Аз нав кушода",
    "construction.defectStatus.rejected": "Радшуда",
    "construction.defectStatus.cancelled": "Бекоршуда",

    // --- documentStatus ---
    // `models_document.py` — `DocumentStatus`.
    "construction.documentStatus.draft": "Лоиҳа",
    "construction.documentStatus.under_review": "Дар баррасӣ",
    "construction.documentStatus.approved": "Тасдиқшуда",
    "construction.documentStatus.rejected": "Радшуда",
    "construction.documentStatus.issued": "Додашуда",
    "construction.documentStatus.superseded": "Иваз карда шуд",
    "construction.documentStatus.archived": "Дар бойгонӣ",

    // --- transmittalStatus ---
    // `models_document.py` — `TransmittalStatus`.
    "construction.transmittalStatus.draft": "Лоиҳа",
    "construction.transmittalStatus.issued": "Фиристодашуда",
    "construction.transmittalStatus.acknowledged": "Гирифтанаш тасдиқ шуд",
    "construction.transmittalStatus.cancelled": "Бекоршуда",

    // --- priority ---
    // Намунаи ПЕШФАРЗи `ConstructionPriorityBadge`. Ду шкала (аввалият ва шиддат) ҚАСДАН
    // дар як гурӯҳ ҷамъанд — ҳамон тавре ки `CONSTRUCTION_PRIORITY_TONES` дар
    // `shared/styles.ts` кор мекунад; рамзҳои онҳо бо ҳам бархӯрд надоранд.
    "construction.priority.low": "Паст",
    "construction.priority.minor": "Ночиз",
    "construction.priority.normal": "Муқаррарӣ",
    "construction.priority.medium": "Миёна",
    "construction.priority.major": "Ҷиддӣ",
    "construction.priority.high": "Баланд",
    "construction.priority.urgent": "Таъҷилӣ",
    "construction.priority.critical": "Бӯҳронӣ",

    // --- severity ---
    // Ҳамон шкала бо номи «шиддат» — `ConstructionPriorityBadge` онро ҳамчун
    // `namespace="construction.severity"` мегирад.
    "construction.severity.low": "Паст",
    "construction.severity.minor": "Ночиз",
    "construction.severity.normal": "Муқаррарӣ",
    "construction.severity.medium": "Миёна",
    "construction.severity.major": "Ҷиддӣ",
    "construction.severity.high": "Баланд",
    "construction.severity.urgent": "Таъҷилӣ",
    "construction.severity.critical": "Бӯҳронӣ",

    // --- taskPriority ---
    // `models_task.py` — `ConstructionTask.Priority`.
    "construction.taskPriority.low": "Паст",
    "construction.taskPriority.normal": "Муқаррарӣ",
    "construction.taskPriority.high": "Баланд",
    "construction.taskPriority.urgent": "Таъҷилӣ",

    // --- defectPriority ---
    // `models_defect.py` — `DefectPriority`.
    "construction.defectPriority.low": "Паст",
    "construction.defectPriority.normal": "Муқаррарӣ",
    "construction.defectPriority.high": "Баланд",
    "construction.defectPriority.urgent": "Таъҷилӣ",

    // --- defectSeverity ---
    // `models_defect.py` — `DefectSeverity`.
    "construction.defectSeverity.low": "Паст",
    "construction.defectSeverity.medium": "Миёна",
    "construction.defectSeverity.high": "Баланд",
    "construction.defectSeverity.critical": "Бӯҳронӣ",

    // --- issueSeverity ---
    // `models_daily.py` — `DailyReportIssue.Severity`.
    "construction.issueSeverity.low": "Паст",
    "construction.issueSeverity.medium": "Миёна",
    "construction.issueSeverity.high": "Баланд",
    "construction.issueSeverity.critical": "Бӯҳронӣ",

    // --- itemSeverity ---
    // `models_inspection.py` — `ItemSeverity`.
    "construction.itemSeverity.minor": "Ночиз",
    "construction.itemSeverity.major": "Ҷиддӣ",
    "construction.itemSeverity.critical": "Бӯҳронӣ",

    // --- decision ---
    // Намунаи ПЕШФАРЗи қарор дар `ConstructionApprovalPanel`
    // (`namespace="construction.decision"`). Иттиҳоди `DocumentApprovalDecision`,
    // `ApprovalDecision` ва `ProgressApproval.Decision`.
    "construction.decision.pending": "Дар интизорӣ",
    "construction.decision.approved": "Тасдиқ шуд",
    "construction.decision.approved_with_comments": "Бо эродҳо тасдиқ шуд",
    "construction.decision.rejected": "Рад шуд",

    // --- progressDecision ---
    // `models_progress.py` — `ProgressApproval.Decision`.
    "construction.progressDecision.approved": "Тасдиқ шуд",
    "construction.progressDecision.rejected": "Рад шуд",

    // --- inspectionDecision ---
    // `models_inspection.py` — `ApprovalDecision`.
    "construction.inspectionDecision.approved": "Тасдиқ шуд",
    "construction.inspectionDecision.rejected": "Рад шуд",

    // --- documentDecision ---
    // `models_document.py` — `DocumentApprovalDecision`.
    "construction.documentDecision.pending": "Дар интизорӣ",
    "construction.documentDecision.approved": "Тасдиқ шуд",
    "construction.documentDecision.approved_with_comments": "Бо эродҳо тасдиқ шуд",
    "construction.documentDecision.rejected": "Рад шуд",

    // --- nodeType ---
    // `models.py` — `WorkBreakdownNode.NodeType`.
    "construction.nodeType.phase": "Марҳила",
    "construction.nodeType.category": "Категория",
    "construction.nodeType.work_package": "Бастаи корӣ",
    "construction.nodeType.milestone_group": "Гурӯҳи марраҳо",

    // --- locationKind ---
    // `models.py` — `ConstructionLocation.Kind`. `ConstructionLocationPicker` маҳз ҳамин
    // гурӯҳро мехонад.
    "construction.locationKind.project": "Лоиҳа",
    "construction.locationKind.building": "Бино",
    "construction.locationZone.site": "Майдонча",
    "construction.locationZone.foundation": "Пойдевор",
    "construction.locationZone.roof": "Бом",
    "construction.locationZone.facade": "Намо",
    "construction.locationZone.yard": "Ҳавлӣ",
    "construction.locationZone.parking": "Таваққуфгоҳ",
    "construction.locationZone.technical_room": "Ҳуҷраи техникӣ",
    "construction.locationZone.other": "Дигар",
    "construction.locationKind.block": "Блок",
    "construction.locationKind.entrance": "Даромадгоҳ",
    "construction.locationKind.floor": "Ошёна",
    "construction.locationKind.unit": "Объект",
    "construction.locationKind.zone": "Минтақаи фармоишӣ",

    // --- zone ---
    // `models.py` — `ConstructionLocation.Zone`.
    "construction.zone.site": "Майдончаи сохтмон",
    "construction.zone.foundation": "Таҳкурсӣ",
    "construction.zone.roof": "Бом",
    "construction.zone.facade": "Фасад",
    "construction.zone.yard": "Ҳавлӣ",
    "construction.zone.parking": "Таваққуфгоҳ",
    "construction.zone.technical_room": "Ҳуҷраи техникӣ",
    "construction.zone.other": "Дигар",

    // --- role ---
    // `models.py` — `ConstructionTeamMember.Role`. `ConstructionAssigneePicker` маҳз ҳамин
    // гурӯҳро мехонад.
    "construction.role.project_manager": "Роҳбари лоиҳа",
    "construction.role.site_manager": "Роҳбари майдонча",
    "construction.role.foreman": "Прораб",
    "construction.role.engineer": "Муҳандис",
    "construction.role.quality_inspector": "Нозири сифат",
    "construction.role.safety_officer": "Мутахассиси бехатарӣ",
    "construction.role.document_controller": "Назоратчии ҳуҷҷатҳо",
    "construction.role.contractor": "Пудратчӣ",

    // --- rollupMethod ---
    // `models.py` — `ProgressMethod` (усули ҷамъбасти пешрафт дар WBS). БО `progressMethod`
    // ФАРҚ ДОРАД.
    "construction.rollupMethod.equal": "Вазни баробар",
    "construction.rollupMethod.weighted": "Вазни танзимшуда",
    "construction.rollupMethod.quantity": "Вазн аз рӯи миқдор",

    // --- templateScope ---
    // `models_template.py` — `WbsTemplate.Scope`.
    "construction.templateScope.residential": "Истиқоматӣ",
    "construction.templateScope.commercial": "Тиҷоратӣ",
    "construction.templateScope.mixed": "Омехта",
    "construction.templateScope.infrastructure": "Инфрасохтор",
    "construction.templateScope.generic": "Универсалӣ",

    // --- nonWorkingKind ---
    // `models_schedule.py` — `NonWorkingDay.Kind`.
    "construction.nonWorkingKind.holiday": "Иди расмӣ",
    "construction.nonWorkingKind.company": "Рӯзи истироҳати ширкат",
    "construction.nonWorkingKind.weather": "Таваққуф аз сабаби обу ҳаво",
    "construction.nonWorkingKind.maintenance": "Хизматрасонии техникӣ",
    "construction.nonWorkingKind.other": "Дигар",

    // --- dependencyType ---
    // `models_schedule.py` — `TaskDependency.DependencyType`.
    "construction.dependencyType.finish_to_start": "Анҷом → оғоз",
    "construction.dependencyType.start_to_start": "Оғоз → оғоз",
    "construction.dependencyType.finish_to_finish": "Анҷом → анҷом",
    "construction.dependencyType.start_to_finish": "Оғоз → анҷом",

    // --- shift ---
    // `models_daily.py` — `DailyReportShift`.
    "construction.shift.day": "Басти рӯзона",
    "construction.shift.night": "Басти шабона",
    "construction.shift.full": "Рӯзи пурра",

    // --- weather ---
    // `models_daily.py` — `WeatherCondition`.
    "construction.weather.clear": "Соф",
    "construction.weather.cloudy": "Абрнок",
    "construction.weather.overcast": "Абри зич",
    "construction.weather.rain": "Борон",
    "construction.weather.heavy_rain": "Борони шадид",
    "construction.weather.snow": "Барф",
    "construction.weather.wind": "Боди сахт",
    "construction.weather.fog": "Туман",
    "construction.weather.storm": "Тӯфон",
    "construction.weather.unknown": "Сабт нашудааст",

    // --- weatherSource ---
    // `models_daily.py` — `WeatherSource`.
    "construction.weatherSource.manual": "Дастӣ ворид шуд",
    "construction.weatherSource.provider": "Аз хидмати берунӣ",

    // --- materialNoteKind ---
    // `models_daily.py` — `DailyReportMaterialNote.Kind`.
    "construction.materialNoteKind.delivered": "Ба майдонча оварда шуд",
    "construction.materialNoteKind.consumed": "Истифода шуд",
    "construction.materialNoteKind.shortage": "Норасоӣ",
    "construction.materialNoteKind.remark": "Эзоҳ",

    // --- dailyAttachmentKind ---
    // `models_daily.py` — `DailyReportAttachment.Kind`.
    "construction.dailyAttachmentKind.photo": "Сурати майдонча",
    "construction.dailyAttachmentKind.document": "Ҳуҷҷат",
    "construction.dailyAttachmentKind.other": "Дигар",

    // --- taskAttachmentKind ---
    // `models_task.py` — `TaskAttachment.Kind`.
    "construction.taskAttachmentKind.photo": "Сурат",
    "construction.taskAttachmentKind.document": "Ҳуҷҷат",
    "construction.taskAttachmentKind.drawing": "Нақша",
    "construction.taskAttachmentKind.other": "Дигар",

    // --- measurementUnit ---
    // `models_progress.py` — `MeasurementUnit`. Рамзҳои КӮТОҲ қасдан: онҳо дар сутуни
    // миқдор паҳлӯи рақам меистанд.
    "construction.measurementUnit.m": "м",
    "construction.measurementUnit.m2": "м²",
    "construction.measurementUnit.m3": "м³",
    "construction.measurementUnit.kg": "кг",
    "construction.measurementUnit.ton": "т",
    "construction.measurementUnit.piece": "дона",
    "construction.measurementUnit.set": "компл.",
    "construction.measurementUnit.lm": "м.х.",
    "construction.measurementUnit.hour": "соат",
    "construction.measurementUnit.shift": "баст",

    // --- progressMethod ---
    // `models_progress.py` — `ProgressMethod` (усули эълони пешрафт).
    "construction.progressMethod.percent": "Фоизи эълоншуда",
    "construction.progressMethod.quantity": "Аз рӯи миқдор",
    "construction.progressMethod.milestone": "Аз рӯи марра",

    // --- evidenceKind ---
    // Намунаи ПЕШФАРЗи `ConstructionEvidenceGallery`
    // (`kindNamespace="construction.evidenceKind"`). Иттиҳоди навъҳои далел аз ҳамаи
    // бахшҳо.
    "construction.evidenceKind.photo": "Сурат",
    "construction.evidenceKind.document": "Ҳуҷҷат",
    "construction.evidenceKind.drawing": "Нақша",
    "construction.evidenceKind.measurement_sheet": "Варақаи ченкунӣ",
    "construction.evidenceKind.before": "То ислоҳ",
    "construction.evidenceKind.after": "Пас аз ислоҳ",
    "construction.evidenceKind.other": "Дигар",

    // --- progressEvidenceKind ---
    // `models_progress.py` — `ProgressEvidence.Kind`.
    "construction.progressEvidenceKind.photo": "Сурат",
    "construction.progressEvidenceKind.document": "Ҳуҷҷат",
    "construction.progressEvidenceKind.measurement_sheet": "Варақаи ченкунӣ",
    "construction.progressEvidenceKind.other": "Дигар",

    // --- defectEvidenceKind ---
    // `models_defect.py` — `DefectEvidence.Kind`.
    "construction.defectEvidenceKind.before": "То ислоҳ",
    "construction.defectEvidenceKind.after": "Пас аз ислоҳ",

    // --- fileStatus ---
    // `files.FileObject.Status` — ҳолати худи файл, на сатри домен.
    // `ConstructionEvidenceGallery` онро ҳамчун `namespace="construction.fileStatus"`
    // мехонад.
    "construction.fileStatus.pending": "Дар интизори боркунӣ",
    "construction.fileStatus.uploaded": "Бор карда шуд",
    "construction.fileStatus.ready": "Тайёр",
    "construction.fileStatus.quarantined": "Дар карантин",
    "construction.fileStatus.failed": "Хатои боркунӣ",
    "construction.fileStatus.deleted": "Ҳазфшуда",

    // --- inspectionType ---
    // `models_inspection.py` — `InspectionType`.
    "construction.inspectionType.structural": "Конструксияҳо",
    "construction.inspectionType.electrical": "Барқ",
    "construction.inspectionType.plumbing": "Обрасонӣ ва канализатсия",
    "construction.inspectionType.finishing": "Ороиш",
    "construction.inspectionType.fire_safety": "Бехатарии сӯхтор",
    "construction.inspectionType.waterproofing": "Ҳифзи обногузар",
    "construction.inspectionType.concrete": "Бетон",
    "construction.inspectionType.handover": "Қабулу супоридан",
    "construction.inspectionType.custom": "Фармоишӣ",

    // --- certificateType ---
    // `models_inspection.py` — `CertificateType`.
    "construction.certificateType.material": "Сертификати маводд",
    "construction.certificateType.work_acceptance": "Санади қабули кор",
    "construction.certificateType.commissioning": "Санади ба истифода додан",
    "construction.certificateType.fire_safety": "Сертификати бехатарии сӯхтор",
    "construction.certificateType.electrical": "Санади бехатарии барқ",
    "construction.certificateType.lab_test": "Ҳисоботи озмоиши лабораторӣ",
    "construction.certificateType.other": "Дигар",

    // --- defectCategory ---
    // `models_defect.py` — `DefectCategory`.
    "construction.defectCategory.structural": "Конструксияҳо",
    "construction.defectCategory.finishing": "Ороиш",
    "construction.defectCategory.electrical": "Барқ",
    "construction.defectCategory.plumbing": "Обрасонӣ ва канализатсия",
    "construction.defectCategory.hvac": "Гармидиҳӣ ва вентилятсия",
    "construction.defectCategory.waterproofing": "Ҳифзи обногузар",
    "construction.defectCategory.facade": "Фасад",
    "construction.defectCategory.joinery": "Дару тиреза",
    "construction.defectCategory.safety": "Бехатарии меҳнат",
    "construction.defectCategory.cleanliness": "Тозагӣ",
    "construction.defectCategory.other": "Дигар",

    // --- responsibleParty ---
    // `models_defect.py` — `ResponsiblePartyKind`.
    "construction.responsibleParty.own_crew": "Бригадаи худӣ",
    "construction.responsibleParty.subcontractor": "Зерпудратчӣ",
    "construction.responsibleParty.supplier": "Таъминкунанда",
    "construction.responsibleParty.designer": "Лоиҳакаш",
    "construction.responsibleParty.client": "Фармоишгар",
    "construction.responsibleParty.unknown": "Номаълум",

    // --- defectAction ---
    // `services_defect.py` — қиматҳои `TARGET_ACTIONS` (`allowed-actions`).
    "construction.defectAction.assign": "Таъин кардан",
    "construction.defectAction.resolve": "Ислоҳшуда қайд кардан",
    "construction.defectAction.verify": "Тасдиқ кардан",
    "construction.defectAction.reopen": "Аз нав кушодан",
    "construction.defectAction.status": "Тағйири ҳолат",

    // --- documentType ---
    // `models_document.py` — `DocumentType`.
    "construction.documentType.drawing": "Нақша",
    "construction.documentType.specification": "Мушаххасот",
    "construction.documentType.method_statement": "Лоиҳаи иҷрои кор",
    "construction.documentType.calculation": "Ҳисоб",
    "construction.documentType.permit": "Иҷозатнома",
    "construction.documentType.contract": "Шартнома",
    "construction.documentType.report": "Ҳисобот",
    "construction.documentType.certificate": "Сертификат",
    "construction.documentType.photo_log": "Журнали суратҳо",
    "construction.documentType.other": "Дигар",

    // --- discipline ---
    // `models_document.py` — `DocumentDiscipline`.
    "construction.discipline.general": "Умумӣ",
    "construction.discipline.architectural": "Меъморӣ",
    "construction.discipline.structural": "Конструксияҳо",
    "construction.discipline.electrical": "Барқ",
    "construction.discipline.mechanical": "Механикӣ",
    "construction.discipline.plumbing": "Обрасонӣ ва канализатсия",
    "construction.discipline.hvac": "Гармидиҳӣ ва вентилятсия",
    "construction.discipline.civil": "Кори умумисохтмонӣ",
    "construction.discipline.geotechnical": "Геотехникӣ",
    "construction.discipline.fire_safety": "Бехатарии сӯхтор",
    "construction.discipline.landscape": "Ободонӣ",

    // --- confidentiality ---
    // `models_document.py` — `DocumentConfidentiality`.
    "construction.confidentiality.internal": "Дохилӣ",
    "construction.confidentiality.restricted": "Дастрасии маҳдуд",
    "construction.confidentiality.confidential": "Махфӣ",

    // --- distributionPurpose ---
    // `models_document.py` — `DistributionPurpose`.
    "construction.distributionPurpose.for_information": "Барои маълумот",
    "construction.distributionPurpose.for_review": "Барои баррасӣ",
    "construction.distributionPurpose.for_approval": "Барои тасдиқ",
    "construction.distributionPurpose.for_construction": "Барои иҷрои кор",
    "construction.distributionPurpose.for_record": "Барои бойгонӣ",

    // --- baselineRow ---
    // `services_schedule.py` — доимиҳои `COMPARE_*` (ҳолати сатр дар муқоисаи baseline).
    "construction.baselineRow.on_track": "Мувофиқи нақша",
    "construction.baselineRow.delayed": "Бо таъхир",
    "construction.baselineRow.ahead": "Пеш аз нақша",
    "construction.baselineRow.removed": "Аз нақша хориҷ шуд",
    "construction.baselineRow.added": "Ба нақша илова шуд",

    // --- entity ---
    // `entity_type`-и `ConstructionStatusHistory` — доимиҳои `ENTITY*` дар `services_*.py`.
    // `ConstructionTimeline` маҳз ҳамин гурӯҳро мехонад.
    "construction.entity.construction_wbs_node": "Гиреҳи WBS",
    "construction.entity.construction_schedule": "Ҷадвал",
    "construction.entity.construction_milestone": "Марра",
    "construction.entity.construction_task": "Вазифа",
    "construction.entity.construction_daily_report": "Ҳисоботи рӯзона",
    "construction.entity.construction_daily_report_attachment": "Замимаи ҳисоботи рӯзона",
    "construction.entity.progress_update": "Эълони пешрафт",
    "construction.entity.progress_measurement": "Ченкунии пешрафт",
    "construction.entity.progress_evidence": "Далели пешрафт",
    "construction.entity.construction_inspection": "Санҷиш",
    "construction.entity.construction_inspection_template": "Шаблони санҷиш",
    "construction.entity.construction_inspection_evidence": "Далели санҷиш",
    "construction.entity.construction_quality_certificate": "Сертификати сифат",
    "construction.entity.construction_defect": "Нуқс",
    "construction.entity.construction_document": "Ҳуҷҷат",
    "construction.entity.construction_document_revision": "Ревизияи ҳуҷҷат",
    "construction.entity.construction_transmittal": "Мактуби ҳамроҳӣ",
  },

  ru: {
    // --- status ---
    "construction.status.draft": "Черновик",
    "construction.status.active": "Активный",
    "construction.status.locked": "Заблокирован",
    "construction.status.completed": "Завершено",
    "construction.status.archived": "В архиве",
    "construction.status.planned": "Запланировано",
    "construction.status.at_risk": "Под угрозой",
    "construction.status.achieved": "Достигнуто",
    "construction.status.missed": "Пропущено",
    "construction.status.cancelled": "Отменено",
    "construction.status.ready": "Готово к работе",
    "construction.status.in_progress": "В работе",
    "construction.status.blocked": "Заблокировано",
    "construction.status.on_hold": "Приостановлено",
    "construction.status.verified": "Проверено",
    "construction.status.submitted": "Отправлено",
    "construction.status.approved": "Утверждено",
    "construction.status.rejected": "Отклонено",
    "construction.status.reopened": "Открыто повторно",
    "construction.status.reversed": "Сторнировано",
    "construction.status.scheduled": "Запланировано",
    "construction.status.passed": "Пройдено",
    "construction.status.failed": "Не пройдено",
    "construction.status.conditional": "Условно пройдено",
    "construction.status.pass": "Соответствует",
    "construction.status.fail": "Не соответствует",
    "construction.status.not_applicable": "Неприменимо",
    "construction.status.not_checked": "Не проверено",
    "construction.status.issued": "Выдано",
    "construction.status.revoked": "Отозвано",
    "construction.status.open": "Открыто",
    "construction.status.assigned": "Назначено",
    "construction.status.ready_for_review": "Готово к проверке",
    "construction.status.resolved": "Устранено",
    "construction.status.under_review": "На рассмотрении",
    "construction.status.superseded": "Заменено",
    "construction.status.acknowledged": "Получение подтверждено",
    "construction.status.pending": "Ожидает решения",
    "construction.status.approved_with_comments": "Утверждено с замечаниями",

    // --- wbsStatus ---
    "construction.wbsStatus.draft": "Черновик",
    "construction.wbsStatus.active": "Активный",
    "construction.wbsStatus.completed": "Завершён",
    "construction.wbsStatus.archived": "В архиве",

    // --- scheduleStatus ---
    "construction.scheduleStatus.draft": "Черновик",
    "construction.scheduleStatus.active": "Активный",
    "construction.scheduleStatus.locked": "Заблокирован",
    "construction.scheduleStatus.archived": "В архиве",

    // --- milestoneStatus ---
    "construction.milestoneStatus.planned": "Запланирована",
    "construction.milestoneStatus.at_risk": "Под угрозой",
    "construction.milestoneStatus.achieved": "Достигнута",
    "construction.milestoneStatus.missed": "Пропущена",
    "construction.milestoneStatus.cancelled": "Отменена",

    // --- taskStatus ---
    "construction.taskStatus.draft": "Черновик",
    "construction.taskStatus.planned": "Запланирована",
    "construction.taskStatus.ready": "Готова к работе",
    "construction.taskStatus.in_progress": "В работе",
    "construction.taskStatus.blocked": "Заблокирована",
    "construction.taskStatus.on_hold": "Приостановлена",
    "construction.taskStatus.completed": "Выполнена",
    "construction.taskStatus.verified": "Проверена",
    "construction.taskStatus.cancelled": "Отменена",

    // --- dailyReportStatus ---
    "construction.dailyReportStatus.draft": "Черновик",
    "construction.dailyReportStatus.submitted": "Отправлен",
    "construction.dailyReportStatus.approved": "Утверждён",
    "construction.dailyReportStatus.rejected": "Отклонён",
    "construction.dailyReportStatus.reopened": "Возвращён в работу",

    // --- progressStatus ---
    "construction.progressStatus.draft": "Черновик",
    "construction.progressStatus.submitted": "Отправлена",
    "construction.progressStatus.approved": "Утверждена",
    "construction.progressStatus.rejected": "Отклонена",
    "construction.progressStatus.reversed": "Сторнирована",

    // --- inspectionStatus ---
    "construction.inspectionStatus.draft": "Черновик",
    "construction.inspectionStatus.scheduled": "Запланирована",
    "construction.inspectionStatus.in_progress": "В процессе",
    "construction.inspectionStatus.passed": "Пройдена",
    "construction.inspectionStatus.failed": "Не пройдена",
    "construction.inspectionStatus.conditional": "Условно пройдена",
    "construction.inspectionStatus.cancelled": "Отменена",

    // --- itemResult ---
    "construction.itemResult.pass": "Соответствует",
    "construction.itemResult.fail": "Не соответствует",
    "construction.itemResult.not_applicable": "Неприменимо",
    "construction.itemResult.not_checked": "Не проверено",

    // --- certificateStatus ---
    "construction.certificateStatus.draft": "Черновик",
    "construction.certificateStatus.issued": "Выдан",
    "construction.certificateStatus.revoked": "Отозван",

    // --- defectStatus ---
    "construction.defectStatus.open": "Открыт",
    "construction.defectStatus.assigned": "Назначен",
    "construction.defectStatus.in_progress": "В работе",
    "construction.defectStatus.ready_for_review": "Готов к проверке",
    "construction.defectStatus.resolved": "Устранён",
    "construction.defectStatus.verified": "Проверен",
    "construction.defectStatus.reopened": "Открыт повторно",
    "construction.defectStatus.rejected": "Отклонён",
    "construction.defectStatus.cancelled": "Отменён",

    // --- documentStatus ---
    "construction.documentStatus.draft": "Черновик",
    "construction.documentStatus.under_review": "На рассмотрении",
    "construction.documentStatus.approved": "Утверждён",
    "construction.documentStatus.rejected": "Отклонён",
    "construction.documentStatus.issued": "Выдан",
    "construction.documentStatus.superseded": "Заменён",
    "construction.documentStatus.archived": "В архиве",

    // --- transmittalStatus ---
    "construction.transmittalStatus.draft": "Черновик",
    "construction.transmittalStatus.issued": "Отправлено",
    "construction.transmittalStatus.acknowledged": "Получение подтверждено",
    "construction.transmittalStatus.cancelled": "Отменено",

    // --- priority ---
    "construction.priority.low": "Низкий",
    "construction.priority.minor": "Незначительный",
    "construction.priority.normal": "Обычный",
    "construction.priority.medium": "Средний",
    "construction.priority.major": "Значительный",
    "construction.priority.high": "Высокий",
    "construction.priority.urgent": "Срочный",
    "construction.priority.critical": "Критический",

    // --- severity ---
    "construction.severity.low": "Низкая",
    "construction.severity.minor": "Незначительная",
    "construction.severity.normal": "Обычная",
    "construction.severity.medium": "Средняя",
    "construction.severity.major": "Значительная",
    "construction.severity.high": "Высокая",
    "construction.severity.urgent": "Срочная",
    "construction.severity.critical": "Критическая",

    // --- taskPriority ---
    "construction.taskPriority.low": "Низкий",
    "construction.taskPriority.normal": "Обычный",
    "construction.taskPriority.high": "Высокий",
    "construction.taskPriority.urgent": "Срочный",

    // --- defectPriority ---
    "construction.defectPriority.low": "Низкий",
    "construction.defectPriority.normal": "Обычный",
    "construction.defectPriority.high": "Высокий",
    "construction.defectPriority.urgent": "Срочный",

    // --- defectSeverity ---
    "construction.defectSeverity.low": "Низкая",
    "construction.defectSeverity.medium": "Средняя",
    "construction.defectSeverity.high": "Высокая",
    "construction.defectSeverity.critical": "Критическая",

    // --- issueSeverity ---
    "construction.issueSeverity.low": "Низкая",
    "construction.issueSeverity.medium": "Средняя",
    "construction.issueSeverity.high": "Высокая",
    "construction.issueSeverity.critical": "Критическая",

    // --- itemSeverity ---
    "construction.itemSeverity.minor": "Незначительное",
    "construction.itemSeverity.major": "Значительное",
    "construction.itemSeverity.critical": "Критическое",

    // --- decision ---
    "construction.decision.pending": "Ожидает решения",
    "construction.decision.approved": "Утверждено",
    "construction.decision.approved_with_comments": "Утверждено с замечаниями",
    "construction.decision.rejected": "Отклонено",

    // --- progressDecision ---
    "construction.progressDecision.approved": "Утверждено",
    "construction.progressDecision.rejected": "Отклонено",

    // --- inspectionDecision ---
    "construction.inspectionDecision.approved": "Утверждено",
    "construction.inspectionDecision.rejected": "Отклонено",

    // --- documentDecision ---
    "construction.documentDecision.pending": "Ожидает решения",
    "construction.documentDecision.approved": "Утверждено",
    "construction.documentDecision.approved_with_comments": "Утверждено с замечаниями",
    "construction.documentDecision.rejected": "Отклонено",

    // --- nodeType ---
    "construction.nodeType.phase": "Фаза",
    "construction.nodeType.category": "Категория",
    "construction.nodeType.work_package": "Пакет работ",
    "construction.nodeType.milestone_group": "Группа вех",

    // --- locationKind ---
    "construction.locationKind.project": "Проект",
    "construction.locationKind.building": "Здание",
    "construction.locationZone.site": "Площадка",
    "construction.locationZone.foundation": "Фундамент",
    "construction.locationZone.roof": "Кровля",
    "construction.locationZone.facade": "Фасад",
    "construction.locationZone.yard": "Двор",
    "construction.locationZone.parking": "Парковка",
    "construction.locationZone.technical_room": "Техническое помещение",
    "construction.locationZone.other": "Другое",
    "construction.locationKind.block": "Блок",
    "construction.locationKind.entrance": "Подъезд",
    "construction.locationKind.floor": "Этаж",
    "construction.locationKind.unit": "Помещение",
    "construction.locationKind.zone": "Произвольная зона",

    // --- zone ---
    "construction.zone.site": "Стройплощадка",
    "construction.zone.foundation": "Фундамент",
    "construction.zone.roof": "Кровля",
    "construction.zone.facade": "Фасад",
    "construction.zone.yard": "Двор",
    "construction.zone.parking": "Паркинг",
    "construction.zone.technical_room": "Техническое помещение",
    "construction.zone.other": "Другое",

    // --- role ---
    "construction.role.project_manager": "Руководитель проекта",
    "construction.role.site_manager": "Начальник участка",
    "construction.role.foreman": "Прораб",
    "construction.role.engineer": "Инженер",
    "construction.role.quality_inspector": "Инспектор качества",
    "construction.role.safety_officer": "Специалист по охране труда",
    "construction.role.document_controller": "Контролёр документации",
    "construction.role.contractor": "Подрядчик",

    // --- rollupMethod ---
    "construction.rollupMethod.equal": "Равный вес",
    "construction.rollupMethod.weighted": "Заданный вес",
    "construction.rollupMethod.quantity": "Вес по количеству",

    // --- templateScope ---
    "construction.templateScope.residential": "Жилой",
    "construction.templateScope.commercial": "Коммерческий",
    "construction.templateScope.mixed": "Смешанный",
    "construction.templateScope.infrastructure": "Инфраструктура",
    "construction.templateScope.generic": "Универсальный",

    // --- nonWorkingKind ---
    "construction.nonWorkingKind.holiday": "Государственный праздник",
    "construction.nonWorkingKind.company": "Выходной компании",
    "construction.nonWorkingKind.weather": "Простой из-за погоды",
    "construction.nonWorkingKind.maintenance": "Техобслуживание",
    "construction.nonWorkingKind.other": "Другое",

    // --- dependencyType ---
    "construction.dependencyType.finish_to_start": "Окончание → начало",
    "construction.dependencyType.start_to_start": "Начало → начало",
    "construction.dependencyType.finish_to_finish": "Окончание → окончание",
    "construction.dependencyType.start_to_finish": "Начало → окончание",

    // --- shift ---
    "construction.shift.day": "Дневная смена",
    "construction.shift.night": "Ночная смена",
    "construction.shift.full": "Полный день",

    // --- weather ---
    "construction.weather.clear": "Ясно",
    "construction.weather.cloudy": "Облачно",
    "construction.weather.overcast": "Пасмурно",
    "construction.weather.rain": "Дождь",
    "construction.weather.heavy_rain": "Ливень",
    "construction.weather.snow": "Снег",
    "construction.weather.wind": "Сильный ветер",
    "construction.weather.fog": "Туман",
    "construction.weather.storm": "Шторм",
    "construction.weather.unknown": "Не указано",

    // --- weatherSource ---
    "construction.weatherSource.manual": "Введено вручную",
    "construction.weatherSource.provider": "Из внешнего сервиса",

    // --- materialNoteKind ---
    "construction.materialNoteKind.delivered": "Поставлено на объект",
    "construction.materialNoteKind.consumed": "Израсходовано",
    "construction.materialNoteKind.shortage": "Недостача",
    "construction.materialNoteKind.remark": "Замечание",

    // --- dailyAttachmentKind ---
    "construction.dailyAttachmentKind.photo": "Фото объекта",
    "construction.dailyAttachmentKind.document": "Документ",
    "construction.dailyAttachmentKind.other": "Другое",

    // --- taskAttachmentKind ---
    "construction.taskAttachmentKind.photo": "Фото",
    "construction.taskAttachmentKind.document": "Документ",
    "construction.taskAttachmentKind.drawing": "Чертёж",
    "construction.taskAttachmentKind.other": "Другое",

    // --- measurementUnit ---
    "construction.measurementUnit.m": "м",
    "construction.measurementUnit.m2": "м²",
    "construction.measurementUnit.m3": "м³",
    "construction.measurementUnit.kg": "кг",
    "construction.measurementUnit.ton": "т",
    "construction.measurementUnit.piece": "шт.",
    "construction.measurementUnit.set": "компл.",
    "construction.measurementUnit.lm": "п.м.",
    "construction.measurementUnit.hour": "ч",
    "construction.measurementUnit.shift": "смена",

    // --- progressMethod ---
    "construction.progressMethod.percent": "Заявленный процент",
    "construction.progressMethod.quantity": "По количеству",
    "construction.progressMethod.milestone": "По вехе",

    // --- evidenceKind ---
    "construction.evidenceKind.photo": "Фото",
    "construction.evidenceKind.document": "Документ",
    "construction.evidenceKind.drawing": "Чертёж",
    "construction.evidenceKind.measurement_sheet": "Ведомость обмеров",
    "construction.evidenceKind.before": "До устранения",
    "construction.evidenceKind.after": "После устранения",
    "construction.evidenceKind.other": "Другое",

    // --- progressEvidenceKind ---
    "construction.progressEvidenceKind.photo": "Фото",
    "construction.progressEvidenceKind.document": "Документ",
    "construction.progressEvidenceKind.measurement_sheet": "Ведомость обмеров",
    "construction.progressEvidenceKind.other": "Другое",

    // --- defectEvidenceKind ---
    "construction.defectEvidenceKind.before": "До устранения",
    "construction.defectEvidenceKind.after": "После устранения",

    // --- fileStatus ---
    "construction.fileStatus.pending": "Ожидает загрузки",
    "construction.fileStatus.uploaded": "Загружен",
    "construction.fileStatus.ready": "Готов",
    "construction.fileStatus.quarantined": "На карантине",
    "construction.fileStatus.failed": "Ошибка загрузки",
    "construction.fileStatus.deleted": "Удалён",

    // --- inspectionType ---
    "construction.inspectionType.structural": "Конструкции",
    "construction.inspectionType.electrical": "Электрика",
    "construction.inspectionType.plumbing": "Водоснабжение и канализация",
    "construction.inspectionType.finishing": "Отделка",
    "construction.inspectionType.fire_safety": "Пожарная безопасность",
    "construction.inspectionType.waterproofing": "Гидроизоляция",
    "construction.inspectionType.concrete": "Бетон",
    "construction.inspectionType.handover": "Приёмка-передача",
    "construction.inspectionType.custom": "Произвольная",

    // --- certificateType ---
    "construction.certificateType.material": "Сертификат на материал",
    "construction.certificateType.work_acceptance": "Акт приёмки работ",
    "construction.certificateType.commissioning": "Акт ввода в эксплуатацию",
    "construction.certificateType.fire_safety": "Сертификат пожарной безопасности",
    "construction.certificateType.electrical": "Акт электробезопасности",
    "construction.certificateType.lab_test": "Протокол лабораторных испытаний",
    "construction.certificateType.other": "Другое",

    // --- defectCategory ---
    "construction.defectCategory.structural": "Конструкции",
    "construction.defectCategory.finishing": "Отделка",
    "construction.defectCategory.electrical": "Электрика",
    "construction.defectCategory.plumbing": "Водоснабжение и канализация",
    "construction.defectCategory.hvac": "Отопление и вентиляция",
    "construction.defectCategory.waterproofing": "Гидроизоляция",
    "construction.defectCategory.facade": "Фасад",
    "construction.defectCategory.joinery": "Двери и окна",
    "construction.defectCategory.safety": "Охрана труда",
    "construction.defectCategory.cleanliness": "Чистота",
    "construction.defectCategory.other": "Другое",

    // --- responsibleParty ---
    "construction.responsibleParty.own_crew": "Своя бригада",
    "construction.responsibleParty.subcontractor": "Субподрядчик",
    "construction.responsibleParty.supplier": "Поставщик",
    "construction.responsibleParty.designer": "Проектировщик",
    "construction.responsibleParty.client": "Заказчик",
    "construction.responsibleParty.unknown": "Неизвестно",

    // --- defectAction ---
    "construction.defectAction.assign": "Назначить",
    "construction.defectAction.resolve": "Отметить устранённым",
    "construction.defectAction.verify": "Проверить",
    "construction.defectAction.reopen": "Открыть повторно",
    "construction.defectAction.status": "Изменить статус",

    // --- documentType ---
    "construction.documentType.drawing": "Чертёж",
    "construction.documentType.specification": "Спецификация",
    "construction.documentType.method_statement": "Проект производства работ",
    "construction.documentType.calculation": "Расчёт",
    "construction.documentType.permit": "Разрешение",
    "construction.documentType.contract": "Договор",
    "construction.documentType.report": "Отчёт",
    "construction.documentType.certificate": "Сертификат",
    "construction.documentType.photo_log": "Фотожурнал",
    "construction.documentType.other": "Другое",

    // --- discipline ---
    "construction.discipline.general": "Общий",
    "construction.discipline.architectural": "Архитектура",
    "construction.discipline.structural": "Конструкции",
    "construction.discipline.electrical": "Электрика",
    "construction.discipline.mechanical": "Механика",
    "construction.discipline.plumbing": "Водоснабжение и канализация",
    "construction.discipline.hvac": "Отопление и вентиляция",
    "construction.discipline.civil": "Общестроительный",
    "construction.discipline.geotechnical": "Геотехника",
    "construction.discipline.fire_safety": "Пожарная безопасность",
    "construction.discipline.landscape": "Благоустройство",

    // --- confidentiality ---
    "construction.confidentiality.internal": "Внутренний",
    "construction.confidentiality.restricted": "Ограниченный доступ",
    "construction.confidentiality.confidential": "Конфиденциальный",

    // --- distributionPurpose ---
    "construction.distributionPurpose.for_information": "Для сведения",
    "construction.distributionPurpose.for_review": "Для рассмотрения",
    "construction.distributionPurpose.for_approval": "Для утверждения",
    "construction.distributionPurpose.for_construction": "Для производства работ",
    "construction.distributionPurpose.for_record": "Для архива",

    // --- baselineRow ---
    "construction.baselineRow.on_track": "По плану",
    "construction.baselineRow.delayed": "С отставанием",
    "construction.baselineRow.ahead": "С опережением",
    "construction.baselineRow.removed": "Удалено из плана",
    "construction.baselineRow.added": "Добавлено в план",

    // --- entity ---
    "construction.entity.construction_wbs_node": "Узел WBS",
    "construction.entity.construction_schedule": "График",
    "construction.entity.construction_milestone": "Веха",
    "construction.entity.construction_task": "Задача",
    "construction.entity.construction_daily_report": "Ежедневный отчёт",
    "construction.entity.construction_daily_report_attachment": "Вложение ежедневного отчёта",
    "construction.entity.progress_update": "Объявление прогресса",
    "construction.entity.progress_measurement": "Обмер прогресса",
    "construction.entity.progress_evidence": "Подтверждение прогресса",
    "construction.entity.construction_inspection": "Проверка",
    "construction.entity.construction_inspection_template": "Шаблон проверки",
    "construction.entity.construction_inspection_evidence": "Подтверждение проверки",
    "construction.entity.construction_quality_certificate": "Сертификат качества",
    "construction.entity.construction_defect": "Дефект",
    "construction.entity.construction_document": "Документ",
    "construction.entity.construction_document_revision": "Ревизия документа",
    "construction.entity.construction_transmittal": "Сопроводительное письмо",
  },

  en: {
    // --- status ---
    "construction.status.draft": "Draft",
    "construction.status.active": "Active",
    "construction.status.locked": "Locked",
    "construction.status.completed": "Completed",
    "construction.status.archived": "Archived",
    "construction.status.planned": "Planned",
    "construction.status.at_risk": "At risk",
    "construction.status.achieved": "Achieved",
    "construction.status.missed": "Missed",
    "construction.status.cancelled": "Cancelled",
    "construction.status.ready": "Ready",
    "construction.status.in_progress": "In progress",
    "construction.status.blocked": "Blocked",
    "construction.status.on_hold": "On hold",
    "construction.status.verified": "Verified",
    "construction.status.submitted": "Submitted",
    "construction.status.approved": "Approved",
    "construction.status.rejected": "Rejected",
    "construction.status.reopened": "Reopened",
    "construction.status.reversed": "Reversed",
    "construction.status.scheduled": "Scheduled",
    "construction.status.passed": "Passed",
    "construction.status.failed": "Failed",
    "construction.status.conditional": "Conditional",
    "construction.status.pass": "Pass",
    "construction.status.fail": "Fail",
    "construction.status.not_applicable": "Not applicable",
    "construction.status.not_checked": "Not checked",
    "construction.status.issued": "Issued",
    "construction.status.revoked": "Revoked",
    "construction.status.open": "Open",
    "construction.status.assigned": "Assigned",
    "construction.status.ready_for_review": "Ready for review",
    "construction.status.resolved": "Resolved",
    "construction.status.under_review": "Under review",
    "construction.status.superseded": "Superseded",
    "construction.status.acknowledged": "Acknowledged",
    "construction.status.pending": "Pending",
    "construction.status.approved_with_comments": "Approved with comments",

    // --- wbsStatus ---
    "construction.wbsStatus.draft": "Draft",
    "construction.wbsStatus.active": "Active",
    "construction.wbsStatus.completed": "Completed",
    "construction.wbsStatus.archived": "Archived",

    // --- scheduleStatus ---
    "construction.scheduleStatus.draft": "Draft",
    "construction.scheduleStatus.active": "Active",
    "construction.scheduleStatus.locked": "Locked",
    "construction.scheduleStatus.archived": "Archived",

    // --- milestoneStatus ---
    "construction.milestoneStatus.planned": "Planned",
    "construction.milestoneStatus.at_risk": "At risk",
    "construction.milestoneStatus.achieved": "Achieved",
    "construction.milestoneStatus.missed": "Missed",
    "construction.milestoneStatus.cancelled": "Cancelled",

    // --- taskStatus ---
    "construction.taskStatus.draft": "Draft",
    "construction.taskStatus.planned": "Planned",
    "construction.taskStatus.ready": "Ready",
    "construction.taskStatus.in_progress": "In progress",
    "construction.taskStatus.blocked": "Blocked",
    "construction.taskStatus.on_hold": "On hold",
    "construction.taskStatus.completed": "Completed",
    "construction.taskStatus.verified": "Verified",
    "construction.taskStatus.cancelled": "Cancelled",

    // --- dailyReportStatus ---
    "construction.dailyReportStatus.draft": "Draft",
    "construction.dailyReportStatus.submitted": "Submitted",
    "construction.dailyReportStatus.approved": "Approved",
    "construction.dailyReportStatus.rejected": "Rejected",
    "construction.dailyReportStatus.reopened": "Reopened",

    // --- progressStatus ---
    "construction.progressStatus.draft": "Draft",
    "construction.progressStatus.submitted": "Submitted",
    "construction.progressStatus.approved": "Approved",
    "construction.progressStatus.rejected": "Rejected",
    "construction.progressStatus.reversed": "Reversed",

    // --- inspectionStatus ---
    "construction.inspectionStatus.draft": "Draft",
    "construction.inspectionStatus.scheduled": "Scheduled",
    "construction.inspectionStatus.in_progress": "In progress",
    "construction.inspectionStatus.passed": "Passed",
    "construction.inspectionStatus.failed": "Failed",
    "construction.inspectionStatus.conditional": "Conditional",
    "construction.inspectionStatus.cancelled": "Cancelled",

    // --- itemResult ---
    "construction.itemResult.pass": "Pass",
    "construction.itemResult.fail": "Fail",
    "construction.itemResult.not_applicable": "Not applicable",
    "construction.itemResult.not_checked": "Not checked",

    // --- certificateStatus ---
    "construction.certificateStatus.draft": "Draft",
    "construction.certificateStatus.issued": "Issued",
    "construction.certificateStatus.revoked": "Revoked",

    // --- defectStatus ---
    "construction.defectStatus.open": "Open",
    "construction.defectStatus.assigned": "Assigned",
    "construction.defectStatus.in_progress": "In progress",
    "construction.defectStatus.ready_for_review": "Ready for review",
    "construction.defectStatus.resolved": "Resolved",
    "construction.defectStatus.verified": "Verified",
    "construction.defectStatus.reopened": "Reopened",
    "construction.defectStatus.rejected": "Rejected",
    "construction.defectStatus.cancelled": "Cancelled",

    // --- documentStatus ---
    "construction.documentStatus.draft": "Draft",
    "construction.documentStatus.under_review": "Under review",
    "construction.documentStatus.approved": "Approved",
    "construction.documentStatus.rejected": "Rejected",
    "construction.documentStatus.issued": "Issued",
    "construction.documentStatus.superseded": "Superseded",
    "construction.documentStatus.archived": "Archived",

    // --- transmittalStatus ---
    "construction.transmittalStatus.draft": "Draft",
    "construction.transmittalStatus.issued": "Issued",
    "construction.transmittalStatus.acknowledged": "Acknowledged",
    "construction.transmittalStatus.cancelled": "Cancelled",

    // --- priority ---
    "construction.priority.low": "Low",
    "construction.priority.minor": "Minor",
    "construction.priority.normal": "Normal",
    "construction.priority.medium": "Medium",
    "construction.priority.major": "Major",
    "construction.priority.high": "High",
    "construction.priority.urgent": "Urgent",
    "construction.priority.critical": "Critical",

    // --- severity ---
    "construction.severity.low": "Low",
    "construction.severity.minor": "Minor",
    "construction.severity.normal": "Normal",
    "construction.severity.medium": "Medium",
    "construction.severity.major": "Major",
    "construction.severity.high": "High",
    "construction.severity.urgent": "Urgent",
    "construction.severity.critical": "Critical",

    // --- taskPriority ---
    "construction.taskPriority.low": "Low",
    "construction.taskPriority.normal": "Normal",
    "construction.taskPriority.high": "High",
    "construction.taskPriority.urgent": "Urgent",

    // --- defectPriority ---
    "construction.defectPriority.low": "Low",
    "construction.defectPriority.normal": "Normal",
    "construction.defectPriority.high": "High",
    "construction.defectPriority.urgent": "Urgent",

    // --- defectSeverity ---
    "construction.defectSeverity.low": "Low",
    "construction.defectSeverity.medium": "Medium",
    "construction.defectSeverity.high": "High",
    "construction.defectSeverity.critical": "Critical",

    // --- issueSeverity ---
    "construction.issueSeverity.low": "Low",
    "construction.issueSeverity.medium": "Medium",
    "construction.issueSeverity.high": "High",
    "construction.issueSeverity.critical": "Critical",

    // --- itemSeverity ---
    "construction.itemSeverity.minor": "Minor",
    "construction.itemSeverity.major": "Major",
    "construction.itemSeverity.critical": "Critical",

    // --- decision ---
    "construction.decision.pending": "Pending",
    "construction.decision.approved": "Approved",
    "construction.decision.approved_with_comments": "Approved with comments",
    "construction.decision.rejected": "Rejected",

    // --- progressDecision ---
    "construction.progressDecision.approved": "Approved",
    "construction.progressDecision.rejected": "Rejected",

    // --- inspectionDecision ---
    "construction.inspectionDecision.approved": "Approved",
    "construction.inspectionDecision.rejected": "Rejected",

    // --- documentDecision ---
    "construction.documentDecision.pending": "Pending",
    "construction.documentDecision.approved": "Approved",
    "construction.documentDecision.approved_with_comments": "Approved with comments",
    "construction.documentDecision.rejected": "Rejected",

    // --- nodeType ---
    "construction.nodeType.phase": "Phase",
    "construction.nodeType.category": "Category",
    "construction.nodeType.work_package": "Work package",
    "construction.nodeType.milestone_group": "Milestone group",

    // --- locationKind ---
    "construction.locationKind.project": "Project",
    "construction.locationKind.building": "Building",
    "construction.locationZone.site": "Site",
    "construction.locationZone.foundation": "Foundation",
    "construction.locationZone.roof": "Roof",
    "construction.locationZone.facade": "Facade",
    "construction.locationZone.yard": "Yard",
    "construction.locationZone.parking": "Parking",
    "construction.locationZone.technical_room": "Technical room",
    "construction.locationZone.other": "Other",
    "construction.locationKind.block": "Block",
    "construction.locationKind.entrance": "Entrance",
    "construction.locationKind.floor": "Floor",
    "construction.locationKind.unit": "Unit",
    "construction.locationKind.zone": "Custom zone",

    // --- zone ---
    "construction.zone.site": "Site",
    "construction.zone.foundation": "Foundation",
    "construction.zone.roof": "Roof",
    "construction.zone.facade": "Facade",
    "construction.zone.yard": "Yard",
    "construction.zone.parking": "Parking",
    "construction.zone.technical_room": "Technical room",
    "construction.zone.other": "Other",

    // --- role ---
    "construction.role.project_manager": "Project manager",
    "construction.role.site_manager": "Site manager",
    "construction.role.foreman": "Foreman",
    "construction.role.engineer": "Engineer",
    "construction.role.quality_inspector": "Quality inspector",
    "construction.role.safety_officer": "Safety officer",
    "construction.role.document_controller": "Document controller",
    "construction.role.contractor": "Contractor",

    // --- rollupMethod ---
    "construction.rollupMethod.equal": "Equal weight",
    "construction.rollupMethod.weighted": "Configured weight",
    "construction.rollupMethod.quantity": "Quantity weight",

    // --- templateScope ---
    "construction.templateScope.residential": "Residential",
    "construction.templateScope.commercial": "Commercial",
    "construction.templateScope.mixed": "Mixed use",
    "construction.templateScope.infrastructure": "Infrastructure",
    "construction.templateScope.generic": "Generic",

    // --- nonWorkingKind ---
    "construction.nonWorkingKind.holiday": "Public holiday",
    "construction.nonWorkingKind.company": "Company day off",
    "construction.nonWorkingKind.weather": "Weather stoppage",
    "construction.nonWorkingKind.maintenance": "Maintenance",
    "construction.nonWorkingKind.other": "Other",

    // --- dependencyType ---
    "construction.dependencyType.finish_to_start": "Finish to start",
    "construction.dependencyType.start_to_start": "Start to start",
    "construction.dependencyType.finish_to_finish": "Finish to finish",
    "construction.dependencyType.start_to_finish": "Start to finish",

    // --- shift ---
    "construction.shift.day": "Day shift",
    "construction.shift.night": "Night shift",
    "construction.shift.full": "Full day",

    // --- weather ---
    "construction.weather.clear": "Clear",
    "construction.weather.cloudy": "Cloudy",
    "construction.weather.overcast": "Overcast",
    "construction.weather.rain": "Rain",
    "construction.weather.heavy_rain": "Heavy rain",
    "construction.weather.snow": "Snow",
    "construction.weather.wind": "Strong wind",
    "construction.weather.fog": "Fog",
    "construction.weather.storm": "Storm",
    "construction.weather.unknown": "Not recorded",

    // --- weatherSource ---
    "construction.weatherSource.manual": "Manual entry",
    "construction.weatherSource.provider": "External provider",

    // --- materialNoteKind ---
    "construction.materialNoteKind.delivered": "Delivered on site",
    "construction.materialNoteKind.consumed": "Consumed",
    "construction.materialNoteKind.shortage": "Shortage",
    "construction.materialNoteKind.remark": "Remark",

    // --- dailyAttachmentKind ---
    "construction.dailyAttachmentKind.photo": "Site photo",
    "construction.dailyAttachmentKind.document": "Document",
    "construction.dailyAttachmentKind.other": "Other",

    // --- taskAttachmentKind ---
    "construction.taskAttachmentKind.photo": "Photo",
    "construction.taskAttachmentKind.document": "Document",
    "construction.taskAttachmentKind.drawing": "Drawing",
    "construction.taskAttachmentKind.other": "Other",

    // --- measurementUnit ---
    "construction.measurementUnit.m": "m",
    "construction.measurementUnit.m2": "m²",
    "construction.measurementUnit.m3": "m³",
    "construction.measurementUnit.kg": "kg",
    "construction.measurementUnit.ton": "t",
    "construction.measurementUnit.piece": "pcs",
    "construction.measurementUnit.set": "set",
    "construction.measurementUnit.lm": "lm",
    "construction.measurementUnit.hour": "h",
    "construction.measurementUnit.shift": "shift",

    // --- progressMethod ---
    "construction.progressMethod.percent": "Declared percent",
    "construction.progressMethod.quantity": "Derived from quantity",
    "construction.progressMethod.milestone": "Milestone",

    // --- evidenceKind ---
    "construction.evidenceKind.photo": "Photo",
    "construction.evidenceKind.document": "Document",
    "construction.evidenceKind.drawing": "Drawing",
    "construction.evidenceKind.measurement_sheet": "Measurement sheet",
    "construction.evidenceKind.before": "Before repair",
    "construction.evidenceKind.after": "After repair",
    "construction.evidenceKind.other": "Other",

    // --- progressEvidenceKind ---
    "construction.progressEvidenceKind.photo": "Photo",
    "construction.progressEvidenceKind.document": "Document",
    "construction.progressEvidenceKind.measurement_sheet": "Measurement sheet",
    "construction.progressEvidenceKind.other": "Other",

    // --- defectEvidenceKind ---
    "construction.defectEvidenceKind.before": "Before repair",
    "construction.defectEvidenceKind.after": "After repair",

    // --- fileStatus ---
    "construction.fileStatus.pending": "Awaiting upload",
    "construction.fileStatus.uploaded": "Uploaded",
    "construction.fileStatus.ready": "Ready",
    "construction.fileStatus.quarantined": "Quarantined",
    "construction.fileStatus.failed": "Upload failed",
    "construction.fileStatus.deleted": "Deleted",

    // --- inspectionType ---
    "construction.inspectionType.structural": "Structural",
    "construction.inspectionType.electrical": "Electrical",
    "construction.inspectionType.plumbing": "Plumbing",
    "construction.inspectionType.finishing": "Finishing",
    "construction.inspectionType.fire_safety": "Fire safety",
    "construction.inspectionType.waterproofing": "Waterproofing",
    "construction.inspectionType.concrete": "Concrete",
    "construction.inspectionType.handover": "Handover",
    "construction.inspectionType.custom": "Custom",

    // --- certificateType ---
    "construction.certificateType.material": "Material certificate",
    "construction.certificateType.work_acceptance": "Work acceptance act",
    "construction.certificateType.commissioning": "Commissioning certificate",
    "construction.certificateType.fire_safety": "Fire safety certificate",
    "construction.certificateType.electrical": "Electrical safety certificate",
    "construction.certificateType.lab_test": "Laboratory test report",
    "construction.certificateType.other": "Other",

    // --- defectCategory ---
    "construction.defectCategory.structural": "Structural",
    "construction.defectCategory.finishing": "Finishing",
    "construction.defectCategory.electrical": "Electrical",
    "construction.defectCategory.plumbing": "Plumbing",
    "construction.defectCategory.hvac": "HVAC",
    "construction.defectCategory.waterproofing": "Waterproofing",
    "construction.defectCategory.facade": "Facade",
    "construction.defectCategory.joinery": "Joinery (doors and windows)",
    "construction.defectCategory.safety": "Safety",
    "construction.defectCategory.cleanliness": "Cleanliness",
    "construction.defectCategory.other": "Other",

    // --- responsibleParty ---
    "construction.responsibleParty.own_crew": "Own crew",
    "construction.responsibleParty.subcontractor": "Subcontractor",
    "construction.responsibleParty.supplier": "Supplier",
    "construction.responsibleParty.designer": "Designer",
    "construction.responsibleParty.client": "Client",
    "construction.responsibleParty.unknown": "Unknown",

    // --- defectAction ---
    "construction.defectAction.assign": "Assign",
    "construction.defectAction.resolve": "Mark as resolved",
    "construction.defectAction.verify": "Verify",
    "construction.defectAction.reopen": "Reopen",
    "construction.defectAction.status": "Change status",

    // --- documentType ---
    "construction.documentType.drawing": "Drawing",
    "construction.documentType.specification": "Specification",
    "construction.documentType.method_statement": "Method statement",
    "construction.documentType.calculation": "Calculation",
    "construction.documentType.permit": "Permit",
    "construction.documentType.contract": "Contract",
    "construction.documentType.report": "Report",
    "construction.documentType.certificate": "Certificate",
    "construction.documentType.photo_log": "Photo log",
    "construction.documentType.other": "Other",

    // --- discipline ---
    "construction.discipline.general": "General",
    "construction.discipline.architectural": "Architectural",
    "construction.discipline.structural": "Structural",
    "construction.discipline.electrical": "Electrical",
    "construction.discipline.mechanical": "Mechanical",
    "construction.discipline.plumbing": "Plumbing",
    "construction.discipline.hvac": "HVAC",
    "construction.discipline.civil": "Civil",
    "construction.discipline.geotechnical": "Geotechnical",
    "construction.discipline.fire_safety": "Fire safety",
    "construction.discipline.landscape": "Landscape",

    // --- confidentiality ---
    "construction.confidentiality.internal": "Internal",
    "construction.confidentiality.restricted": "Restricted",
    "construction.confidentiality.confidential": "Confidential",

    // --- distributionPurpose ---
    "construction.distributionPurpose.for_information": "For information",
    "construction.distributionPurpose.for_review": "For review",
    "construction.distributionPurpose.for_approval": "For approval",
    "construction.distributionPurpose.for_construction": "For construction",
    "construction.distributionPurpose.for_record": "For record",

    // --- baselineRow ---
    "construction.baselineRow.on_track": "On track",
    "construction.baselineRow.delayed": "Delayed",
    "construction.baselineRow.ahead": "Ahead of plan",
    "construction.baselineRow.removed": "Removed from plan",
    "construction.baselineRow.added": "Added to plan",

    // --- entity ---
    "construction.entity.construction_wbs_node": "WBS node",
    "construction.entity.construction_schedule": "Schedule",
    "construction.entity.construction_milestone": "Milestone",
    "construction.entity.construction_task": "Task",
    "construction.entity.construction_daily_report": "Daily report",
    "construction.entity.construction_daily_report_attachment": "Daily report attachment",
    "construction.entity.progress_update": "Progress update",
    "construction.entity.progress_measurement": "Progress measurement",
    "construction.entity.progress_evidence": "Progress evidence",
    "construction.entity.construction_inspection": "Inspection",
    "construction.entity.construction_inspection_template": "Inspection template",
    "construction.entity.construction_inspection_evidence": "Inspection evidence",
    "construction.entity.construction_quality_certificate": "Quality certificate",
    "construction.entity.construction_defect": "Defect",
    "construction.entity.construction_document": "Document",
    "construction.entity.construction_document_revision": "Document revision",
    "construction.entity.construction_transmittal": "Transmittal",
  },
};
