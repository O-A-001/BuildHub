"""Phase-1 permission registry and system role templates.

SOURCE OF TRUTH for permission codes is 02-product/permissions-matrix.md; this
module is the executable subset seeded for Phase 1. Future domain permissions
(units.*, bookings.*, ...) will be added here as those modules land — they must
NOT be seeded before the endpoints exist (implementation brief §10).
"""

from __future__ import annotations

# (code, module, action, risk_level, description)
PERMISSIONS: list[tuple[str, str, str, str, str]] = [
    ("company.view", "company", "view", "low", "Дидани маълумоти ширкат"),
    ("company.manage", "company", "manage", "high", "Идораи ширкат"),
    ("company.manage_settings", "company", "manage_settings", "high", "Танзимоти ширкат"),
    ("branch.view", "branch", "view", "low", "Дидани филиалҳо"),
    ("branch.create", "branch", "create", "medium", "Сохтани филиал"),
    ("branch.update", "branch", "update", "medium", "Таҳрири филиал"),
    ("branch.archive", "branch", "archive", "high", "Бойгонии филиал"),
    ("membership.view", "membership", "view", "low", "Дидани аъзоён"),
    ("membership.invite", "membership", "invite", "medium", "Даъвати аъзо"),
    ("membership.update", "membership", "update", "medium", "Таҳрири узвият"),
    ("membership.suspend", "membership", "suspend", "high", "Боздории узвият"),
    ("membership.revoke", "membership", "revoke", "high", "Бекоркунии узвият"),
    ("role.view", "role", "view", "low", "Дидани нақшҳо"),
    ("role.create", "role", "create", "high", "Сохтани нақш"),
    ("role.update", "role", "update", "high", "Таҳрири нақш"),
    ("role.assign", "role", "assign", "high", "Таъини нақш"),
    ("permission.view", "permission", "view", "low", "Дидани иҷозатҳо"),
    ("audit.view", "audit", "view", "high", "Дидани журнали аудит"),
    ("subscription.view", "subscription", "view", "low", "Дидани обуна"),
    ("subscription.manage", "subscription", "manage", "high", "Идораи обуна"),
    ("file.upload", "file", "upload", "medium", "Боркунии файл"),
    ("file.view", "file", "view", "low", "Дидани файл"),
    ("file.delete", "file", "delete", "medium", "Ҳазфи файл"),
    ("notification.view", "notification", "view", "low", "Дидани огоҳиномаҳо"),
    (
        "notification.manage_preferences",
        "notification",
        "manage_preferences",
        "low",
        "Идораи танзимоти огоҳинома",
    ),
    # --- Property inventory (Phase 2) ---
    ("project.view", "project", "view", "low", "Дидани лоиҳаҳо"),
    # 【Доираи лоиҳа】 `project.view` мегӯяд «реестри лоиҳаҳоро мебинад»;
    # `project.view_all` мегӯяд «дар ҲАМАИ модулҳо маҳдудияти лоиҳа надорад».
    # Ин ду чизи ГУНОГУНанд ва маҳз барои ҳамин коди ҷудо доранд.
    #
    # Бе ин код ҳар корбар танҳо лоиҳаҳои таъиноти ХУДРО мебинад
    # (`construction.ConstructionRoleAssignment` — манбаи ЯГОНАИ ҳақиқат), ва
    # корбари БЕ таъинот рӯйхати ХОЛӢ мегирад, на тамоми ширкатро. Ниг.
    # `apps/permissions/services/authz.py::COMPANY_WIDE_PROJECT_CODES`.
    #
    # Хатар `high` аст: он маҳдудияти асосии ҳар домени лоиҳавиро мебардорад —
    # ҳамон сатҳи `executive.view_company`, ки ҳамин маъноро дар Маркази
    # роҳбарият дорад.
    ("project.view_all", "project", "view_all", "high", "Дидани ҲАМАИ лоиҳаҳои ширкат"),
    ("project.create", "project", "create", "medium", "Сохтани лоиҳа"),
    ("project.update", "project", "update", "medium", "Таҳрири лоиҳа"),
    ("project.archive", "project", "archive", "high", "Бойгонии лоиҳа"),
    ("project.restore", "project", "restore", "high", "Барқарори лоиҳа"),
    ("building.view", "building", "view", "low", "Дидани биноҳо"),
    ("building.create", "building", "create", "medium", "Сохтани бино"),
    ("building.update", "building", "update", "medium", "Таҳрири бино"),
    ("building.archive", "building", "archive", "high", "Бойгонии бино"),
    ("building.restore", "building", "restore", "high", "Барқарори бино"),
    ("block.view", "block", "view", "low", "Дидани блокҳо"),
    ("block.manage", "block", "manage", "medium", "Идораи блокҳо"),
    ("entrance.view", "entrance", "view", "low", "Дидани даромадгоҳҳо"),
    ("entrance.manage", "entrance", "manage", "medium", "Идораи даромадгоҳҳо"),
    ("floor.view", "floor", "view", "low", "Дидани ошёнаҳо"),
    ("floor.manage", "floor", "manage", "medium", "Идораи ошёнаҳо"),
    ("unit.view", "unit", "view", "low", "Дидани объектҳо"),
    ("unit.create", "unit", "create", "medium", "Сохтани объект"),
    ("unit.update", "unit", "update", "medium", "Таҳрири объект"),
    ("unit.archive", "unit", "archive", "high", "Бойгонии объект"),
    ("unit.restore", "unit", "restore", "high", "Барқарори объект"),
    ("unit.change_status", "unit", "change_status", "high", "Тағйири ҳолати объект"),
    ("unit.change_price", "unit", "change_price", "high", "Тағйири нархи объект"),
    ("unit.lock_price", "unit", "lock_price", "high", "Гузоштани қулфи нархи объект"),
    ("unit.bulk_create", "unit", "bulk_create", "high", "Сохтани оммавии объектҳо"),
    ("unit.bulk_update", "unit", "bulk_update", "high", "Навсозии оммавии объектҳо"),
    ("unit.export", "unit", "export", "medium", "Содироти объектҳо"),
    ("unit.reverse_sale", "unit", "reverse_sale", "high", "Бекор кардани фурӯш"),
    ("unit_feature.view", "unit_feature", "view", "low", "Дидани хусусиятҳо"),
    ("unit_feature.manage", "unit_feature", "manage", "medium", "Идораи хусусиятҳо"),
    ("project_media.view", "project_media", "view", "low", "Дидани медиаи лоиҳа"),
    ("project_media.upload", "project_media", "upload", "medium", "Боркунии медиаи лоиҳа"),
    ("project_media.delete", "project_media", "delete", "medium", "Ҳазфи медиаи лоиҳа"),
    ("project_document.view", "project_document", "view", "low", "Дидани ҳуҷҷати лоиҳа"),
    ("project_document.upload", "project_document", "upload", "medium", "Боркунии ҳуҷҷати лоиҳа"),
    ("project_document.delete", "project_document", "delete", "medium", "Ҳазфи ҳуҷҷати лоиҳа"),
    (
        "project_document.view_confidential",
        "project_document",
        "view_confidential",
        "high",
        "Дидани ҳуҷҷати махфии лоиҳа",
    ),
    ("unit_status_history.view", "unit_status_history", "view", "low", "Таърихи ҳолат"),
    ("unit_price_history.view", "unit_price_history", "view", "medium", "Таърихи нарх"),
    ("unit_media.view", "unit_media", "view", "low", "Дидани медиа"),
    ("unit_media.upload", "unit_media", "upload", "medium", "Боркунии медиа"),
    ("unit_media.delete", "unit_media", "delete", "medium", "Ҳазфи медиа"),
    ("unit_document.view", "unit_document", "view", "low", "Дидани ҳуҷҷат"),
    ("unit_document.upload", "unit_document", "upload", "medium", "Боркунии ҳуҷҷат"),
    ("unit_document.delete", "unit_document", "delete", "medium", "Ҳазфи ҳуҷҷат"),
    (
        "unit_document.view_confidential",
        "unit_document",
        "view_confidential",
        "high",
        "Дидани ҳуҷҷати махфӣ",
    ),
    ("unit_import.view", "unit_import", "view", "low", "Дидани воридот"),
    ("unit_import.create", "unit_import", "create", "medium", "Сохтани воридот"),
    ("unit_import.confirm", "unit_import", "confirm", "high", "Тасдиқи воридот"),
    ("unit_import.cancel", "unit_import", "cancel", "medium", "Бекоркунии воридот"),
    ("inventory_stats.view", "inventory_stats", "view", "low", "Дидани омори инвентар"),
    # --- CRM ва банди объект (Phase 2 CRM) ---
    ("crm_contact.view", "crm_contact", "view", "low", "Дидани контактҳо"),
    ("crm_contact.create", "crm_contact", "create", "medium", "Сохтани контакт"),
    ("crm_contact.update", "crm_contact", "update", "medium", "Таҳрири контакт"),
    ("crm_contact.archive", "crm_contact", "archive", "high", "Бойгонии контакт"),
    ("crm_contact.restore", "crm_contact", "restore", "high", "Барқарори контакт"),
    ("crm_contact.merge", "crm_contact", "merge", "high", "Муттаҳидсозии контактҳо"),
    (
        "crm_contact.view_sensitive",
        "crm_contact",
        "view_sensitive",
        "high",
        "Дидани маълумоти ҳассоси контакт",
    ),
    ("crm_contact.export", "crm_contact", "export", "high", "Содироти контактҳо"),
    # Воридоти оммавии контактҳо аз CSV/XLSX (Phase 3E2). Хатари БАЛАНД: як
    # файл метавонад ҳазорҳо сабтро созад ё (бо стратегияи update/merge)
    # тағйир диҳад, бинобар ин он дар як зина бо export аст (_CRM_FULL).
    ("crm_contact.import", "crm_contact", "import", "high", "Воридоти контактҳо"),
    ("crm_lead.view", "crm_lead", "view", "low", "Дидани lead-ҳо"),
    ("crm_lead.create", "crm_lead", "create", "medium", "Сохтани lead"),
    ("crm_lead.update", "crm_lead", "update", "medium", "Таҳрири lead"),
    ("crm_lead.assign", "crm_lead", "assign", "medium", "Таъини масъули lead"),
    ("crm_lead.change_status", "crm_lead", "change_status", "medium", "Тағйири ҳолати lead"),
    ("crm_lead.reopen", "crm_lead", "reopen", "high", "Аз нав кушодани lead"),
    ("crm_lead.import", "crm_lead", "import", "high", "Воридоти lead-ҳо"),
    ("crm_lead.export", "crm_lead", "export", "high", "Содироти lead-ҳо"),
    ("crm_opportunity.view", "crm_opportunity", "view", "low", "Дидани deal-ҳо"),
    ("crm_opportunity.create", "crm_opportunity", "create", "medium", "Сохтани deal"),
    ("crm_opportunity.update", "crm_opportunity", "update", "medium", "Таҳрири deal"),
    ("crm_opportunity.assign", "crm_opportunity", "assign", "medium", "Таъини масъули deal"),
    (
        "crm_opportunity.change_stage",
        "crm_opportunity",
        "change_stage",
        "medium",
        "Тағйири марҳилаи deal",
    ),
    # Убури талаботи марҳила: марҳиларо бе шарти иҷрошуда (масалан бе намоиши
    # анҷомёфта) мегузаронад. Хатари БАЛАНД — маҳз ҳамин иҷозат имкон медиҳад,
    # ки ҳисоботи қубур пешравии тасдиқнашударо нишон диҳад, бинобар ин он ба
    # агент ва ҳатто ба ``sales_manager`` дода НАМЕШАВАД.
    (
        "crm_opportunity.override_stage_requirements",
        "crm_opportunity",
        "override_stage_requirements",
        "high",
        "Убури талаботи марҳилаи deal",
    ),
    ("crm_opportunity.mark_won", "crm_opportunity", "mark_won", "high", "Хотимаи deal — бурд"),
    ("crm_opportunity.mark_lost", "crm_opportunity", "mark_lost", "high", "Хотимаи deal — бохт"),
    ("crm_opportunity.archive", "crm_opportunity", "archive", "high", "Бойгонии deal"),
    ("crm_activity.view", "crm_activity", "view", "low", "Дидани фаъолиятҳо"),
    ("crm_activity.create", "crm_activity", "create", "medium", "Сохтани фаъолият"),
    ("crm_activity.update", "crm_activity", "update", "medium", "Таҳрири фаъолият"),
    ("crm_activity.complete", "crm_activity", "complete", "medium", "Хотимаи фаъолият"),
    ("crm_activity.cancel", "crm_activity", "cancel", "medium", "Бекоркунии фаъолият"),
    (
        "crm_activity.reopen",
        "crm_activity",
        "reopen",
        "high",
        "Аз нав кушодани фаъолияти хотимаёфта",
    ),
    (
        "crm_activity.view_private",
        "crm_activity",
        "view_private",
        "high",
        "Дидани фаъолияти шахсӣ",
    ),
    ("crm_note.view", "crm_note", "view", "low", "Дидани ёддоштҳо"),
    ("crm_note.create", "crm_note", "create", "medium", "Сохтани ёддошт"),
    ("crm_note.revise", "crm_note", "revise", "medium", "Сохтани ревизияи ёддошт"),
    ("crm_note.archive", "crm_note", "archive", "medium", "Бойгонии ёддошт"),
    ("crm_note.view_private", "crm_note", "view_private", "high", "Дидани ёддошти шахсӣ"),
    ("crm_showing.view", "crm_showing", "view", "low", "Дидани намоишҳо"),
    ("crm_showing.create", "crm_showing", "create", "medium", "Сохтани намоиш"),
    ("crm_showing.update", "crm_showing", "update", "medium", "Таҳрири намоиш"),
    ("crm_showing.cancel", "crm_showing", "cancel", "medium", "Бекоркунии намоиш"),
    ("crm_unit_interest.view", "crm_unit_interest", "view", "low", "Дидани таваҷҷуҳи объект"),
    (
        "crm_unit_interest.manage",
        "crm_unit_interest",
        "manage",
        "medium",
        "Идораи таваҷҷуҳи объект",
    ),
    # Кодҳои ДАҒАЛи давраи аввал. Онҳо нигоҳ дошта мешаванд (дар базаи seedшуда
    # ва дар нақшҳои фармоишии ширкатҳо аллакай ҳастанд), вале ягон endpoint ба
    # онҳо такя намекунад: API-и луғатҳо ``crm_settings.*``-и ҶУДОКАРДАШУДАро
    # истифода мебарад — ниг. эзоҳи гурӯҳи ``_CRM_SETTINGS_MANAGE``.
    ("crm_dictionary.view", "crm_dictionary", "view", "low", "Дидани луғатҳои CRM"),
    ("crm_dictionary.manage", "crm_dictionary", "manage", "high", "Идораи луғатҳои CRM"),
    ("crm_team.view", "crm_team", "view", "low", "Дидани дастаҳои фурӯш"),
    ("crm_team.manage", "crm_team", "manage", "high", "Идораи дастаҳои фурӯш"),
    # --- Танзимоти CRM: луғатҳо, марҳилаҳо ва дастаҳо (Phase 3) ---
    # Хондан ЯК код аст, идора бошад ПАНҶ: тағйири ``DealStage`` шакли тамоми
    # қубур ва ҳисоботро иваз мекунад, ҳол он ки илова кардани манбаи нави lead
    # амали ҳаррӯзаи маркетинг аст. Як иҷозати умумӣ ин ду хатари гуногунро
    # ба ҳам мечаспонд ва дар амал ҳама «идораи луғатҳо»-ро мегирифтанд.
    ("crm_settings.view", "crm_settings", "view", "low", "Дидани луғатҳо ва танзимоти CRM"),
    (
        "crm_settings.manage_sources",
        "crm_settings",
        "manage_sources",
        "medium",
        "Идораи манбаъҳои lead",
    ),
    (
        "crm_settings.manage_stages",
        "crm_settings",
        "manage_stages",
        "high",
        "Идораи марҳилаҳои қубури фурӯш",
    ),
    (
        "crm_settings.manage_lost_reasons",
        "crm_settings",
        "manage_lost_reasons",
        "medium",
        "Идораи сабабҳои бохт",
    ),
    (
        "crm_settings.manage_teams",
        "crm_settings",
        "manage_teams",
        "high",
        "Идораи дастаҳои фурӯш",
    ),
    (
        "crm_settings.manage_activity_types",
        "crm_settings",
        "manage_activity_types",
        "medium",
        "Идораи навъҳои фаъолият",
    ),
    ("reservation.view", "reservation", "view", "low", "Дидани бандҳо"),
    ("reservation.create_hold", "reservation", "create_hold", "medium", "Сохтани банди муваққатӣ"),
    ("reservation.confirm", "reservation", "confirm", "high", "Тасдиқи банд"),
    ("reservation.cancel", "reservation", "cancel", "high", "Бекоркунии банд"),
    ("reservation.release", "reservation", "release", "high", "Озодкунии банд"),
    ("reservation.extend", "reservation", "extend", "medium", "Дарозкунии мӯҳлати банд"),
    (
        "reservation.override_conflict",
        "reservation",
        "override_conflict",
        "high",
        "Убури низои банди объект",
    ),
    ("reservation.export", "reservation", "export", "high", "Содироти бандҳо"),
    ("crm_analytics.view", "crm_analytics", "view", "low", "Дидани таҳлили шахсии CRM"),
    ("crm_analytics.view_team", "crm_analytics", "view_team", "medium", "Дидани таҳлили даста"),
    (
        "crm_analytics.view_company",
        "crm_analytics",
        "view_company",
        "high",
        "Дидани таҳлили тамоми ширкат",
    ),
    ("crm_attachment.view", "crm_attachment", "view", "low", "Дидани замимаҳои CRM"),
    ("crm_attachment.upload", "crm_attachment", "upload", "medium", "Боркунии замимаи CRM"),
    ("crm_attachment.delete", "crm_attachment", "delete", "medium", "Ҳазфи замимаи CRM"),
    (
        "crm_attachment.view_confidential",
        "crm_attachment",
        "view_confidential",
        "high",
        "Дидани замимаи махфии CRM",
    ),
    # Phase 3E1: download ва archive кодҳои ҷудогонаанд. ``download`` аз
    # ``view`` ҷудо аст, зеро дидани МЕТАДАНН (ном, навъ, андоза) ва гирифтани
    # ХУДИ файл ду дараҷаи гуногуни хатаранд ва audit-и боркашӣ бояд ба иҷозати
    # мушаххас такя кунад; ``archive`` бошад аз ``delete`` сабуктар аст —
    # бойгонӣ барқароршаванда аст ва DELETE-и API умуман вуҷуд надорад.
    (
        "crm_attachment.download",
        "crm_attachment",
        "download",
        "medium",
        "Боркашии (download) замимаи CRM",
    ),
    ("crm_attachment.archive", "crm_attachment", "archive", "medium", "Бойгонии замимаи CRM"),
    # --- Вебсайти оммавӣ (Phase 4.1) ---
    # ``publish`` ва ``manage_domain`` баландхатаранд: якум сайтро ба тамоми
    # интернет мекушояд, дуюм маршрутизатсияи domain-ро иваз мекунад.
    # ``manage_seo`` ҷудо аст, то мутахассиси SEO бе ҳуқуқи тағйири мазмун/тема
    # танҳо майдонҳои SEO-ро таҳрир карда тавонад.
    ("public_site.view", "public_site", "view", "low", "Дидани танзимоти вебсайти оммавӣ"),
    ("public_site.manage", "public_site", "manage", "medium", "Идораи вебсайти оммавӣ"),
    (
        "public_site.preview",
        "public_site",
        "preview",
        "medium",
        "Preview-и draft-и вебсайти оммавӣ",
    ),
    ("public_site.publish", "public_site", "publish", "high", "Publish/unpublish-и вебсайт"),
    (
        "public_site.manage_domain",
        "public_site",
        "manage_domain",
        "high",
        "Идораи доменҳои вебсайти оммавӣ",
    ),
    ("public_site.manage_seo", "public_site", "manage_seo", "medium", "Идораи SEO-и вебсайт"),
    (
        "projects.public_view_config",
        "projects",
        "public_view_config",
        "low",
        "Дидани танзимоти оммавии лоиҳа",
    ),
    (
        "projects.public_manage",
        "projects",
        "public_manage",
        "medium",
        "Идораи профили оммавии лоиҳа",
    ),
    (
        "projects.public_media_manage",
        "projects",
        "public_media_manage",
        "medium",
        "Идораи медиаи оммавии лоиҳа",
    ),
    (
        "projects.public_document_manage",
        "projects",
        "public_document_manage",
        "medium",
        "Идораи ҳуҷҷатҳои оммавии лоиҳа",
    ),
    (
        "projects.public_preview",
        "projects",
        "public_preview",
        "medium",
        "Preview-и профили оммавии лоиҳа",
    ),
    (
        "projects.public_publish",
        "projects",
        "public_publish",
        "high",
        "Publish/unpublish-и профили оммавии лоиҳа",
    ),
    (
        "buildings.public_view_config",
        "buildings",
        "public_view_config",
        "low",
        "Дидани танзимоти оммавии бино",
    ),
    (
        "buildings.public_manage",
        "buildings",
        "public_manage",
        "medium",
        "Идораи профили оммавии бино",
    ),
    (
        "buildings.public_media_manage",
        "buildings",
        "public_media_manage",
        "medium",
        "Идораи медиаи оммавии бино ва нақшаи ошёна",
    ),
    (
        "buildings.public_document_manage",
        "buildings",
        "public_document_manage",
        "medium",
        "Идораи ҳуҷҷатҳои оммавии бино",
    ),
    (
        "buildings.public_preview",
        "buildings",
        "public_preview",
        "medium",
        "Preview-и профили оммавии бино",
    ),
    (
        "buildings.public_publish",
        "buildings",
        "public_publish",
        "high",
        "Publish/unpublish-и профили оммавии бино",
    ),
    (
        "floors.public_manage",
        "floors",
        "public_manage",
        "medium",
        "Идораи профили оммавии ошёна",
    ),
    (
        "floors.public_publish",
        "floors",
        "public_publish",
        "high",
        "Publish/unpublish-и профили оммавии ошёна",
    ),
    (
        "units.public_view_config",
        "units",
        "public_view_config",
        "low",
        "Дидани танзимоти оммавии квартира",
    ),
    (
        "units.public_manage",
        "units",
        "public_manage",
        "medium",
        "Идораи профили оммавии квартира",
    ),
    (
        "units.public_media_manage",
        "units",
        "public_media_manage",
        "medium",
        "Идораи медиаи оммавии квартира (муқова ва нақшаи квартира)",
    ),
    (
        "units.public_preview",
        "units",
        "public_preview",
        "medium",
        "Preview-и профили оммавии квартира",
    ),
    (
        "units.public_publish",
        "units",
        "public_publish",
        "high",
        "Publish/unpublish-и профили оммавии квартира",
    ),
    (
        "units.public_bulk_manage",
        "units",
        "public_bulk_manage",
        "high",
        "Амалиёти оммавии гурӯҳӣ бо квартираҳо",
    ),
    # --- Phase 5: идоракунии сохтмон ---------------------------------------
    # Ҳафт иҷозат, ки тамоми модулро мепӯшонанд. Ҷудокунӣ аз рӯи ХАТАР аст,
    # на аз рӯи домен: як фаъолияти сохтмон даҳҳо ҷадвал мезанад, вале
    # хатари воқеӣ дар «кӣ метавонад нақша иваз кунад» ва «кӣ метавонад
    # тасдиқ кунад» аст.
    (
        "construction.view",
        "construction",
        "view",
        "low",
        "Дидани маълумоти сохтмон",
    ),
    (
        "construction.manage",
        "construction",
        "manage",
        "medium",
        "Идоракунии кор, ҳисобот ва нуқсҳои сохтмон",
    ),
    (
        "construction.plan",
        "construction",
        "plan",
        "high",
        "Тағйири WBS, ҷадвал ва вобастагиҳо",
    ),
    (
        "construction.assign",
        "construction",
        "assign",
        "medium",
        "Таъини масъул ва иҷрокунандагон",
    ),
    (
        "construction.approve",
        "construction",
        "approve",
        "high",
        "Тасдиқи ҳисобот, пешрафт, санҷиш ва ҳуҷҷат",
    ),
    (
        "construction.archive",
        "construction",
        "archive",
        "high",
        "Бойгонии объектҳои сохтмон",
    ),
    (
        "construction.template_manage",
        "construction",
        "template_manage",
        "high",
        "Идоракунии шаблонҳои WBS ва санҷиш",
    ),
    # --- Phase 6: таъминот (procurement) -------------------------------------
    # Ҷудокунӣ боз аз рӯи ХАТАР: «дархост кардан» кори ҳаррӯзаи прораб аст,
    # «тасдиқ» ваколати молиявист, «бекоркунӣ» изи ҳуҷҷатро мебандад.
    (
        "procurement.view",
        "procurement",
        "view",
        "low",
        "Дидани маълумоти таъминот",
    ),
    (
        "procurement.request",
        "procurement",
        "request",
        "low",
        "Сохтан ва пешниҳоди дархости харид",
    ),
    (
        "procurement.manage",
        "procurement",
        "manage",
        "medium",
        "Идоракунии таъминкунандагон, RFQ ва фармоишҳо",
    ),
    (
        "procurement.approve",
        "procurement",
        "approve",
        "high",
        "Тасдиқи дархост, фармоиш ва таъминкунанда",
    ),
    (
        "procurement.cancel",
        "procurement",
        "cancel",
        "high",
        "Бекоркунии ҳуҷҷатҳои таъминот",
    ),
    # --- Phase 6: анбор (warehouse) ------------------------------------------
    # receive/issue/transfer/adjust ҷудо-ҷудоянд, зеро ҳар яке навъи дигари
    # ҳаракати stock месозад ва дар аудит ҷавобгари дигар дорад.
    (
        "warehouse.view",
        "warehouse",
        "view",
        "low",
        "Дидани анбор, захира ва ҳаракатҳо",
    ),
    (
        "warehouse.manage",
        "warehouse",
        "manage",
        "medium",
        "Идоракунии анбор, ҷойгирҳо ва феҳристи мавод",
    ),
    (
        "warehouse.receive",
        "warehouse",
        "receive",
        "medium",
        "Қабули мол ва посгузории воридот",
    ),
    (
        "warehouse.issue",
        "warehouse",
        "issue",
        "medium",
        "Додани мавод ба лоиҳа/вазифа",
    ),
    (
        "warehouse.transfer",
        "warehouse",
        "transfer",
        "medium",
        "Интиқоли байнианборбарӣ",
    ),
    (
        "warehouse.adjust",
        "warehouse",
        "adjust",
        "high",
        "Ислоҳи захира (adjustment/reversal)",
    ),
    (
        "warehouse.audit",
        "warehouse",
        "audit",
        "high",
        "Барӯйхатгирӣ ва тасдиқи фарқият",
    ),
    # --- Phase 7: молияи лоиҳа (finance) --------------------------------------
    # Ҷудокунӣ аз рӯи ХАТАРИ МОЛИЯВӢ: «омода кардан» ва «тасдиқ кардан» ҳамеша
    # ду иҷозати ҷудоянд, вагарна як нафар метавонад буҷет/шартнома/ҳисобнома
    # созад ва худаш тасдиқ кунад. `view_sensitive` алоҳида аст, зеро реквизити
    # пардохт ва шарҳҳои махфии шартнома PII-и молиявианд.
    ("finance.view", "finance", "view", "low", "Дидани маълумоти молиявии лоиҳа"),
    (
        "finance.manage_budget",
        "finance",
        "manage_budget",
        "medium",
        "Сохтан ва таҳрири буҷет ва версияҳо",
    ),
    (
        "finance.approve_budget",
        "finance",
        "approve_budget",
        "high",
        "Тасдиқи буҷет ва фаъолсозии версия",
    ),
    (
        "finance.manage_estimate",
        "finance",
        "manage_estimate",
        "medium",
        "Идоракунии смета ва BOQ",
    ),
    (
        "finance.manage_contract",
        "finance",
        "manage_contract",
        "medium",
        "Идоракунии шартномаҳои лоиҳа",
    ),
    (
        "finance.approve_contract",
        "finance",
        "approve_contract",
        "high",
        "Тасдиқи шартнома ва ӯҳдадорӣ",
    ),
    (
        "finance.manage_invoice",
        "finance",
        "manage_invoice",
        "medium",
        "Сабт ва таҳрири ҳисобномаҳо",
    ),
    (
        "finance.approve_invoice",
        "finance",
        "approve_invoice",
        "high",
        "Тасдиқ ё радди ҳисобнома",
    ),
    (
        "finance.record_payment",
        "finance",
        "record_payment",
        "high",
        "Сабти пардохт ва бекоркунии он",
    ),
    (
        "finance.manage_cost",
        "finance",
        "manage_cost",
        "medium",
        "Тақсим ва интиқоли хароҷоти воқеӣ",
    ),
    (
        "finance.manage_forecast",
        "finance",
        "manage_forecast",
        "medium",
        "Навсозии пешбинӣ ва snapshot",
    ),
    (
        "finance.manage_change_order",
        "finance",
        "manage_change_order",
        "medium",
        "Сохтани фармоиши тағйирот",
    ),
    (
        "finance.approve_change_order",
        "finance",
        "approve_change_order",
        "high",
        "Тасдиқ ва татбиқи фармоиши тағйирот",
    ),
    (
        "finance.view_sensitive",
        "finance",
        "view_sensitive",
        "high",
        "Дидани реквизит ва шарҳҳои махфии молиявӣ",
    ),
    ("finance.export", "finance", "export", "medium", "Содироти ҳисоботҳои молиявӣ"),
    # --- Phase 8: workforce (қувваи корӣ) -------------------------------------
    # Ҷудоӣ аз рӯи ХАТАР: PII (view_sensitive), тасдиқҳо (approve_*/verify_*)
    # ва ислоҳи ҳозирӣ (correct_attendance) ҳамеша иҷозатҳои ҷудоянд.
    ("workforce.view", "workforce", "view", "low", "Дидани феҳристи кормандон"),
    (
        "workforce.view_sensitive",
        "workforce",
        "view_sensitive",
        "high",
        "Дидани маълумоти шахсии корманд (PII)",
    ),
    ("workforce.manage", "workforce", "manage", "medium", "Сохтан ва таҳрири корманд"),
    (
        "workforce.manage_employment",
        "workforce",
        "manage_employment",
        "medium",
        "Идоракунии сабтҳои шуғл",
    ),
    ("workforce.manage_skills", "workforce", "manage_skills", "medium", "Идоракунии касбу малака"),
    (
        "workforce.verify_certification",
        "workforce",
        "verify_certification",
        "high",
        "Тасдиқи сертификатҳо",
    ),
    (
        "workforce.manage_contractors",
        "workforce",
        "manage_contractors",
        "medium",
        "Идоракунии пудратчиёни workforce",
    ),
    (
        "workforce.manage_teams",
        "workforce",
        "manage_teams",
        "medium",
        "Идоракунии бригадаҳо ва дастаҳо",
    ),
    ("workforce.assign", "workforce", "assign", "medium", "Таъини корманд ба лоиҳа/вазифа"),
    ("workforce.view_attendance", "workforce", "view_attendance", "low", "Дидани ҳозирӣ"),
    (
        "workforce.manage_attendance",
        "workforce",
        "manage_attendance",
        "medium",
        "Сабти ҳозирӣ (check-in/out)",
    ),
    (
        "workforce.correct_attendance",
        "workforce",
        "correct_attendance",
        "high",
        "Ислоҳи ҳозирӣ бо сабаб",
    ),
    ("workforce.view_timesheets", "workforce", "view_timesheets", "low", "Дидани varaqaи корвақт"),
    (
        "workforce.manage_timesheets",
        "workforce",
        "manage_timesheets",
        "medium",
        "Сохтан ва пешниҳоди varaqaи корвақт",
    ),
    (
        "workforce.approve_timesheets",
        "workforce",
        "approve_timesheets",
        "high",
        "Тасдиқи varaqaи корвақт",
    ),
    ("workforce.manage_leave", "workforce", "manage_leave", "medium", "Дархости рухсатӣ"),
    ("workforce.approve_leave", "workforce", "approve_leave", "high", "Тасдиқи рухсатӣ"),
    (
        "workforce.manage_documents",
        "workforce",
        "manage_documents",
        "medium",
        "Идоракунии ҳуҷҷатҳои корманд",
    ),
    (
        "workforce.verify_documents",
        "workforce",
        "verify_documents",
        "high",
        "Тасдиқи ҳуҷҷатҳои корманд",
    ),
    (
        "workforce.manage_safety",
        "workforce",
        "manage_safety",
        "medium",
        "Идоракунии омодагии бехатарӣ",
    ),
    (
        "workforce.manage_site_access",
        "workforce",
        "manage_site_access",
        "high",
        "Идоракунии дастрасӣ ба объект",
    ),
    (
        "workforce.view_analytics",
        "workforce",
        "view_analytics",
        "low",
        "Дидани аналитикаи workforce",
    ),
    ("workforce.export", "workforce", "export", "medium", "Содироти ҳисоботҳои workforce"),
    # --- Phase 9: портали муштарӣ (customers) ---------------------------------
    # ДИҚҚАТ: ин иҷозатҳо ТАНҲО барои тарафи КОРМАНД (`/api/v1/customers/…`)-анд.
    # Худи муштарӣ ҳеҷ яке аз онҳоро НАМЕГИРАД — ниг. эзоҳи
    # ``ROLE_TEMPLATES["customer"]``.
    #
    # Ҷудоӣ боз аз рӯи ХАТАР: PII-и харидор (`view_sensitive`), пул
    # (`manage_installments`/`manage_payments`/`confirm_payments`) ва он чи
    # ба муштарӣ ОШКОР мешавад (`manage_progress_publication`) — ҳар се
    # категория иҷозатҳои ҷудо доранд. Махсусан `confirm_payments` аз
    # `manage_payments` ҷудост: сабти пардохт ва ТАСДИҚи он набояд дар як
    # даст бошанд, вагарна як нафар метавонад пардохти нестро тасдиқ кунад.
    ("customers.view", "customers", "view", "low", "Дидани муштариён ва портали онҳо"),
    ("customers.manage", "customers", "manage", "medium", "Сохтан ва таҳрири профили муштарӣ"),
    ("customers.invite", "customers", "invite", "medium", "Даъвати муштарӣ ба портал"),
    (
        "customers.view_sensitive",
        "customers",
        "view_sensitive",
        "high",
        "Дидани маълумоти шахсӣ ва молиявии муштарӣ",
    ),
    (
        "customers.manage_contracts",
        "customers",
        "manage_contracts",
        "high",
        "Идоракунии шартномаҳои муштарӣ",
    ),
    (
        "customers.manage_installments",
        "customers",
        "manage_installments",
        "high",
        "Идоракунии нақшаи қистҳо",
    ),
    (
        "customers.manage_payments",
        "customers",
        "manage_payments",
        "high",
        "Сабт ва таҳрири пардохтҳои муштарӣ",
    ),
    (
        "customers.confirm_payments",
        "customers",
        "confirm_payments",
        "high",
        "Тасдиқ ё радди пардохти муштарӣ",
    ),
    (
        "customers.manage_documents",
        "customers",
        "manage_documents",
        "medium",
        "Идоракунии ҳуҷҷатҳои муштарӣ",
    ),
    (
        "customers.manage_requests",
        "customers",
        "manage_requests",
        "medium",
        "Ҷавоб ва идоракунии дархостҳои муштарӣ",
    ),
    (
        "customers.manage_progress_publication",
        "customers",
        "manage_progress_publication",
        "high",
        "Нашри пешрафти сохтмон ба портали муштарӣ",
    ),
    (
        "customers.manage_handover",
        "customers",
        "manage_handover",
        "high",
        "Идоракунии супоридани объект",
    ),
    (
        "customers.manage_warranty",
        "customers",
        "manage_warranty",
        "medium",
        "Идоракунии кафолат ва дархостҳои кафолатӣ",
    ),
    ("customers.export", "customers", "export", "medium", "Содироти ҳисоботҳои муштариён"),
    # --- Phase 10: Маркази назорати роҳбарият (executive) ----------------------
    # ЗИНАИ ЯКУМ — ДАРВОЗА. `executive.view` танҳо мегӯяд «ба Марказ роҳ дорад»
    # ва ҲЕҶ маълумотро кушода намедиҳад: доираи лоиҳаҳо дар
    # ``authz.accessible_project_ids`` ҳисоб мешавад ва бе таъиноти
    # ``ConstructionRoleAssignment`` натиҷа СИФР сатр аст.
    #
    # `executive.view_company` иҷозати аз ҳама хатарноки ин модул аст: он
    # маҳдудияти лоиҳаро ПУРРА мебардорад ва ҳамаи лоиҳаҳои ширкатро мекушояд.
    # Барои ҳамин он `high` аст ва ба `project_manager` ДОДА НАМЕШАВАД — мудири
    # лоиҳа бояд лоиҳаҳои ХУДРО бинад, на портфели тамоми ширкатро.
    #
    # ЗИНАИ ДУЮМ — ДОМЕН. Ҳар бахши мизи корӣ иҷозати худро дорад, то роҳбари
    # сохтмон рақамҳои молиявиро набинад ва муҳосиб ба маълумоти шахсии
    # кормандон роҳ наёбад. `view_financial` ва `view_sensitive` `high`-анд.
    ("executive.view", "executive", "view", "low", "Дастрасӣ ба Маркази назорати роҳбарият"),
    (
        "executive.view_company",
        "executive",
        "view_company",
        "high",
        "Дидани ҲАМАИ лоиҳаҳои ширкат (бардоштани маҳдудияти лоиҳа)",
    ),
    (
        "executive.view_portfolio",
        "executive",
        "view_portfolio",
        "low",
        "Дидани портфели лоиҳаҳо",
    ),
    ("executive.view_sales", "executive", "view_sales", "low", "Дидани нишондиҳандаҳои фурӯш"),
    (
        "executive.view_financial",
        "executive",
        "view_financial",
        "high",
        "Дидани нишондиҳандаҳои молиявӣ ва гардиши пул",
    ),
    (
        "executive.view_operations",
        "executive",
        "view_operations",
        "low",
        "Дидани нишондиҳандаҳои амалиётӣ (сохтмон, ҷадвал, таъминот)",
    ),
    (
        "executive.view_workforce",
        "executive",
        "view_workforce",
        "low",
        "Дидани нишондиҳандаҳои қувваи корӣ",
    ),
    (
        "executive.view_customers",
        "executive",
        "view_customers",
        "low",
        "Дидани нишондиҳандаҳои муштариён ва супоридан",
    ),
    (
        "executive.view_sensitive",
        "executive",
        "view_sensitive",
        "high",
        "Дидани ҷузъиёти ҳассос дар ҳисоботи роҳбарият",
    ),
    (
        "executive.manage_targets",
        "executive",
        "manage_targets",
        "medium",
        "Танзими ҳадафҳои KPI",
    ),
    (
        "executive.manage_portfolio",
        "executive",
        "manage_portfolio",
        "medium",
        "Идоракунии портфели лоиҳаҳо",
    ),
    ("executive.manage_risks", "executive", "manage_risks", "medium", "Идоракунии феҳристи хатар"),
    (
        "executive.manage_alerts",
        "executive",
        "manage_alerts",
        "medium",
        "Идоракунии огоҳиҳои роҳбарият",
    ),
    ("executive.export", "executive", "export", "medium", "Содироти ҳисоботи роҳбарият"),
    # --- Phase 11: платформаи SaaS (план, обуна, ҳисоб, истифода) --------------
    # ЧАРО `billing.*` аз `subscription.*` ҶУДОСТ. Ду вазифаи гуногун бо ду
    # соҳиби гуногун: `subscription.*` ба СОҲИБ/директор тааллуқ дорад (кадом
    # план, кай тағйир) ва `billing.*` ба МУҲОСИБОТ (ҳисобнома, таърихи
    # пардохт, ҳуҷҷати молиявӣ). Дар як код муттаҳид кардани онҳо маънои
    # доданӣ ҳуқуқи ИВАЗИ ПЛАН ба муҳосиб мебуд — яъне тағйири ӯҳдадории
    # пулии ширкат бе қарори роҳбарият.
    #
    # `subscription.change` аз `subscription.manage`-и мавҷуда ҶУДО аст ва
    # ҚАСДАН ба ҳеҷ шаблони нақш дода намешавад: онро танҳо `owner` (бо `*`)
    # мегирад. Гузариши план ҳисобро тағйир медиҳад ва метавонад маълумотро
    # берун аз ҳадди плани нав монад — ин қарори соҳиби ширкат аст.
    ("billing.view", "billing", "view", "low", "Дидани ҳисобу пардохтҳо"),
    ("billing.manage", "billing", "manage", "high", "Идораи ҳисобу пардохтҳо"),
    ("subscription.change", "subscription", "change", "high", "Тағйири плани обуна"),
    ("usage.view", "usage", "view", "low", "Дидани истифодаи ҳудудҳо"),
    # --- Phase 12: интегратсияҳо ва API ---
    # ЧАРО ПАНҶ КОД ВА НА ЯК `integration.manage`. Ҷудокунӣ аз рӯи ХАТАРИ
    # ВОҚЕӢ аст, на аз рӯи домен:
    #
    #   * `integration.view` — «саҳифаро дидан метавонам». Ҳеҷ сирр, ҳеҷ
    #     эътимоднома: каталоги доираҳо ва ҳолати умумӣ.
    #   * `integration.manage` — танзимоти БЕХАТАРи интегратсия (номҳо,
    #     параметрҳо), ки ҳеҷ дари наверо намекушоянд.
    #   * `integration.manage_api_keys` — сохтани ЭЪТИМОДНОМАИ ДОИМӢ. Ин
    #     амали аз ҳама хатарноки тамоми модул аст: як калид ҳуқуқи узвияти
    #     созандаро мебарад ва берун аз браузер, берун аз MFA ва берун аз
    #     ҳар сессия кор мекунад.
    #   * `integration.manage_webhooks` — маълумоти ширкат ба суроғаи БЕГОНА
    #     мефиристад. Аз рӯи хатар ҳамон сатҳи калид: канали доимии
    #     содироти маълумот.
    #   * `integration.view_deliveries` — журнали таҳвил (кай, ба куҷо, чӣ
    #     ҷавоб). Хатари паст: он барои ислоҳи хато лозим аст ва payload-и
    #     ҳассос дар он маскировка мешавад.
    ("integration.view", "integration", "view", "low", "Дидани интегратсияҳо"),
    ("integration.manage", "integration", "manage", "high", "Идораи интегратсияҳо"),
    (
        "integration.manage_api_keys",
        "integration",
        "manage_api_keys",
        "high",
        "Идораи калидҳои API",
    ),
    (
        "integration.manage_webhooks",
        "integration",
        "manage_webhooks",
        "high",
        "Идораи webhook-ҳо",
    ),
    (
        "integration.view_deliveries",
        "integration",
        "view_deliveries",
        "low",
        "Дидани журнали таҳвили webhook",
    ),
    # --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---
    #
    # 【ЧАРО ИН ШАШ КОД ҲЕҶ ДАРИ НАВ НАМЕКУШОЯНД — ХОНДАН ҲАТМИСТ】
    # `document.register_view` ва `document.search` ТАНҲО дари ВУРУДи маркази
    # ҳуҷҷатро мекушоянд. Худи маркази ҳуҷҷат моделӣ надорад: он реестри
    # ФЕДЕРАТСИЯ аст ва ҳар сатри ҷавоб аз 20 модели МАВҶУДА меояд. Ҳар сатр
    # аз рӯи иҷозати ВОҚЕИИ навъи худ филтр мешавад
    # (`DocumentKind.view_permission` — масалан `unit_document.view`,
    # `construction.view`, `customers.manage_documents`), ва ҳуҷҷати махфӣ
    # илова бар он `DocumentKind.confidential_permission`-ро талаб мекунад.
    #
    # Яъне корбари дорои `document.register_view`, вале бе `unit_document.view`
    # ЯГОН сатри `unit_document`-ро НАМЕБИНАД — на дар рӯйхат, на дар ҷустуҷӯ,
    # на дар шумориш. Ин маҳз он камбудиест, ки маркази ҳуҷҷат метавонист
    # ҳамчун «дари паси» тамоми RBAC-и лоиҳа шавад, ва бинобар ин тести
    # ошкори `tests/test_documents_registry.py` онро месанҷад.
    #
    # `document.export` сатҳи `medium` дорад (на `low`): содирот маълумотро аз
    # сарҳади система БЕРУН мебарорад ва ҳамон қарори `crm_contact.export`/
    # `finance.export`-ро такрор мекунад.
    #
    # `approval.delegate_manage` ва `approval.delegate_for_others` ҳарду `high`
    # мебошанд ва ҶУДОянд: якум «ман ҳуқуқи тасдиқи ХУДРО ба каси дигар
    # медиҳам» аст (қарори шахсӣ, масалан рухсатӣ), дуюм «ман делегатсияро
    # барои КАСИ ДИГАР месозам» — яъне метавонам ҳуқуқи тасдиқи роҳбарро бе
    # хабари ӯ ба худам гардонам. Бо ЯК коди умумӣ ҳар кас, ки рухсатии худро
    # танзим карда метавонист, худ ба худ ҳамин имконро низ мегирифт.
    ("document.register_view", "document", "register_view", "low", "Дидани реестри ҳуҷҷатҳо"),
    ("document.search", "document", "search", "low", "Ҷустуҷӯи ҳуҷҷатҳо"),
    ("document.export", "document", "export", "medium", "Содироти реестри ҳуҷҷатҳо"),
    ("approval.inbox_view", "approval", "inbox_view", "low", "Дидани навбати тасдиқи худ"),
    (
        "approval.delegate_manage",
        "approval",
        "delegate_manage",
        "high",
        "Идораи делегатсияи тасдиқи худ",
    ),
    (
        "approval.delegate_for_others",
        "approval",
        "delegate_for_others",
        "high",
        "Сохтани делегатсияи тасдиқ барои корбари дигар",
    ),
    # --- Phase 14: маркази иртибот ---
    #
    # 【ЧАРО ХАТАРИ «ФИРИСТОДАН» АЗ ХАТАРИ «ДИДАН» ТАМОМАН ФАРҚ МЕКУНАД】
    # Дар ҳамаи доменҳои пештара амали хатарнок маълумотро ТАҒЙИР медод ва
    # оқибати он баргардонидашаванда буд: сатри нодурустро таҳрир кардан
    # мумкин аст, ҳуҷҷати нодурустро бекор кардан мумкин аст. Паём БЕБОЗГАШТ
    # аст. Мактуби ба 4000 муштарӣ рафта «ҳазф» намешавад ва SMS-и нодуруст
    # ҳам пул масраф мекунад, ҳам обрӯи ширкатро мебарад. Аз ин рӯ зинаҳо на
    # аз рӯи «хондан/навиштан», балки аз рӯи МИҚЁСИ оқибат кашида шудаанд.
    #
    #   * `message.send` — `medium`: як паём ба як гиранда. Оқибати хато
    #     маҳдуд аст ва ин кори ҳаррӯзаи агенти фурӯш мебошад.
    #   * `message.send_bulk` — `high` ва коди ҶУДО, на параметри `send`.
    #     Ҳамон қарори `crm_contact.export`/`document.export`: як клик тамоми
    #     базаи муштариёнро ламс мекунад. Бо ЯК коди умумӣ ҳар агенте, ки як
    #     паём фиристода метавонист, худ ба худ имкони кампанияи оммавиро низ
    #     мегирифт — маҳз он камбудие, ки `approval.delegate_manage` ва
    #     `approval.delegate_for_others` барои он ҷудо шуданд.
    #   * `template.manage` — `medium`, вале ба назар «танҳо матн». Дар асл
    #     қолаб он чизест, ки ба ҳазорон гиранда меравад; хатои он миқёси
    #     `send_bulk` дорад, танҳо бо таъхир. `high` нашуд, зеро қолаб пеш аз
    #     рафтан ҳамоно аз дарвозаи `send`/`send_bulk` мегузарад — ду қулф дар
    #     як занҷир.
    #   * `automation.manage` — `high`: қоида паёмро БЕ ИШТИРОКИ ОДАМ
    #     мефиристад. Ин ягона ҷои система аст, ки як сатри танзимот метавонад
    #     солҳо пас аз сохтани худ паём фиристад, ва он гоҳ ҳатто муаллифи он
    #     дар ширкат кор намекунад. `automation.view` бошад `low` аст —
    #     дидани рӯйхати қоидаҳо ҳеҷ паём намефиристад.
    #   * `notification.view_all` — `high` ва ин ягона коди «хониш»-и хатари
    #     баланди блок. Огоҳиномаи корбари ДИГАР метавонад мазмунеро дошта
    #     бошад, ки худи ҳамон корбар ҳуқуқи диданашро дорад ва хонанда не:
    #     «Маоши шумо гузаронида шуд», «Дархости рухсатии шумо рад шуд».
    #     Яъне ин код амалан роҳи гузаштан аз ҳамаи дарвозаҳои дигар аст —
    #     ҳамон хатари `integration.manage_api_keys`, танҳо дар самти хондан.
    #     Он ба ҲЕҶ шаблони нақш дода намешавад; танҳо `owner` (бо `*`) онро
    #     мегирад ва додани он бояд қарори ОШКОРи соҳиби ширкат бошад.
    #
    # 【ЧАРО ИН ҶО БАНДЛИ НАҚШ НЕСТ】Ҳеҷ endpoint ҳанӯз вуҷуд надорад
    # (мавҷи W1). Додани иҷозат ба шаблони нақш ПЕШ аз пайдо шудани сарҳад
    # маънои «scope-и фурӯхташудаи холӣ»-ро дорад — ҳамон қоидаи §10, ки
    # `documents.read` барои он аз реестр бароварда шуд. Бандлҳо ҳамроҳи
    # view-ҳо меоянд.
    ("message.view", "message", "view", "low", "Дидани паёмҳо"),
    ("message.send", "message", "send", "medium", "Фиристодани паём"),
    ("message.send_bulk", "message", "send_bulk", "high", "Фиристодани паёми оммавӣ"),
    ("template.view", "template", "view", "low", "Дидани қолабҳои паём"),
    ("template.manage", "template", "manage", "medium", "Идораи қолабҳои паём"),
    ("automation.view", "automation", "view", "low", "Дидани қоидаҳои автоматизатсия"),
    (
        "automation.manage",
        "automation",
        "manage",
        "high",
        "Идораи қоидаҳои автоматизатсия",
    ),
    (
        "notification.view_all",
        "notification",
        "view_all",
        "high",
        "Дидани огоҳиномаҳои ҳамаи корбарон",
    ),
    # --- Phase 15: BuildHub Field (PWA-и саҳроӣ) ------------------------------
    # 【ЧАРО КОДИ ҶУДО, НА `workforce.manage_attendance`】
    # `manage_attendance` ҳозирии ҲАР кормандро сабт мекунад — он воситаи
    # ПРОРАБ аст, ки бригадаро қайд мекунад. Барои қайд кардани ХУДАШ коргар
    # набояд ҳамон калидро гирад: он гоҳ ҳар коргар метавонист ҳамкори
    # НАОМАДАи худро «оварда» кунад ва ин рост ба varaqaи корвақт ва аз он ҷо
    # ба маош меравад. Аз ин рӯ коди алоҳидаи худ-хизматрасонӣ.
    #
    # Доираи он ҚАТЪАН як сатр аст: `WorkerProfile.user == request.user`.
    # Хониш ва навишт дар ЯК код ҷамъ шудаанд, зеро дар ин доира хатари онҳо
    # яксон аст (сатри ХУДИ корбар); ҷудокунии ин реестр аз рӯи ХАТАР меравад,
    # на аз рӯи «хондан/навиштан».
    #
    # `low`, зеро он аз `workforce.view_attendance` (низ `low`) ТАНГТАР аст:
    # он ҳатто ҳозирии ҳамкорро намебинонад.
    #
    # 【ЧАРО ИН ҶО БАНДЛИ НАҚШ НЕСТ】
    # Ҳамон қоидаи §10 ва ҳамон қарори блоки Phase 14 боло: ҳанӯз ҳеҷ view ин
    # кодро талаб намекунад — `apps/workforce/views_attendance.py` то ҳол
    # `workforce.manage_attendance` мехоҳад. Додани он ба `employee`/
    # `contractor` ҲОЗИР «scope-и фурӯхташудаи холӣ» мебуд: маъмур дар
    # муҳаррири нақш катакро тик мекард ва бовар мекард, ки коргар check-in
    # карда метавонад — вале не. Бандл ҲАМРОҲИ васли view меояд (соҳиб:
    # `apps/workforce`), ва ҳамон тағйир бояд СЕ шартро таъмин кунад:
    #   1) `worker.user_id == request.user.id`, вагарна 404 — ҳамон қоидаи
    #      ҷудокунии tenant, то ин endpoint ба «кӣ дар кадом лоиҳа кор
    #      мекунад» табдил наёбад;
    #   2) `at`-и клиент бо ин роҳ ҚАБУЛ НАШАВАД. Ниг. docstring-и
    #      `apps/workforce/serializers_attendance.py`: он ҷо иҷозати `at` маҳз
    #      бо далели «ҳарду endpoint аллакай `manage_attendance` мехоҳанд»
    #      асоснок шудааст. Барои худ-қайдкунӣ ҳамон майдон вақти омаданро
    #      қалбакӣ мекунад ва ҳамаи ҳисоби дершавӣ бемаъно мешавад;
    #   3) тарафи ХОНИШ низ ҳамин кодро қабул кунад. `AttendanceRecordViewSet`
    #      филтри `?mine=true` дорад, вале `workforce.view_attendance` мехоҳад
    #      — коде, ки ҳозирии ҲАМАРО мекушояд ва ба коргар дода намешавад. Яъне
    #      `self_attendance` бояд `list`-ро ФАҚАТ ҳамроҳи маҷбурии `mine=true`
    #      иҷозат диҳад, вагарна коргар сабти худро ҳам дида наметавонад.
    (
        "workforce.self_attendance",
        "workforce",
        "self_attendance",
        "low",
        "Худ-қайдкунии ҳозирӣ ва дидани ҳозирии ХУД",
    ),
    # --- Phase 17.5: риояи қонун ---------------------------------------------
    # 【ЧАРО ҲАР СЕ КОДИ ҶУДО ДОРАНД】
    # Ҳар се ба «маълумоти шахсӣ» дахл доранд, вале миқёс ва бебозгаштии онҳо
    # тамоман фарқ мекунад:
    #   * `export_company` — `high`: ЯК файл, ки ТАМОМИ PII-и ширкатро дар як
    #     ҷо ҷамъ мекунад. Ин аз дастрасии оддии хониш хатарноктар аст — он
    #     садҳо ҷадвалро ба як архиви бурданбоб табдил медиҳад, ҳамон мантиқи
    #     `crm_contact.export`/`document.export`.
    #   * `export_user` — `medium`: доираи як корбар. Он ба маълумоти шахсии
    #     ҲАМКОР дахл дорад, пас `low` нест; вале миқёси он бо содироти
    #     ширкат қиёс намешавад.
    #   * `request_deletion` — `high` ва коди ҶУДО аз `company.manage`:
    #     идораи ширкат амали бебозгашт нест, ин бошад ҳаст. Бо як коди умумӣ
    #     ҳар кас, ки танзимотро иваз карда метавонист, худ ба худ имкони
    #     нест кардани ширкатро низ мегирифт.
    #
    # 【ЧАРО ДАР ҲЕҶ БАНДЛИ НАҚШ НЕСТ】`owner` онҳоро бо сентинели `"*"`
    # мегирад, ва маҳз ҳамин дуруст аст: ҳеҷ нақши омода набояд ҳуқуқи нест
    # кардани ширкатро бесадо гирад — онро соҳиб ошкоро медиҳад.
    (
        "compliance.export_company",
        "compliance",
        "export_company",
        "high",
        "Содироти тамоми маълумоти ширкат",
    ),
    (
        "compliance.export_user",
        "compliance",
        "export_user",
        "medium",
        "Содироти маълумоти шахсии корбари дигар",
    ),
    (
        "compliance.request_deletion",
        "compliance",
        "request_deletion",
        "high",
        "Дархост ва бекоркунии несткунии ҳисоб",
    ),
]

ALL_CODES = [p[0] for p in PERMISSIONS]

# --- Phase 2 inventory permission groups ---
_INVENTORY_VIEW = [
    "project.view",
    "building.view",
    "block.view",
    "entrance.view",
    "floor.view",
    "unit.view",
    "unit_status_history.view",
    "unit_media.view",
    "unit_document.view",
    "unit_feature.view",
    "project_media.view",
    "project_document.view",
    "inventory_stats.view",
]
_INVENTORY_STRUCTURE = [
    *_INVENTORY_VIEW,
    "project.create",
    "project.update",
    "building.create",
    "building.update",
    "block.manage",
    "entrance.manage",
    "floor.manage",
    "unit.create",
    "unit.update",
    "unit_media.upload",
    "unit_document.upload",
    "unit_feature.manage",
    "project_media.upload",
    "project_document.upload",
]
_INVENTORY_SALES = [*_INVENTORY_VIEW, "unit.change_status", "unit_price_history.view"]
_INVENTORY_FINANCE = [
    *_INVENTORY_VIEW,
    "unit.change_price",
    "unit.lock_price",
    "unit_price_history.view",
    "unit.bulk_update",
]
_INVENTORY_FULL = list(
    dict.fromkeys(
        [
            *_INVENTORY_STRUCTURE,
            "project.archive",
            "project.restore",
            "building.archive",
            "building.restore",
            "unit.archive",
            "unit.restore",
            "unit.change_status",
            "unit.change_price",
            "unit.lock_price",
            "unit.bulk_create",
            "unit.bulk_update",
            "unit.export",
            "unit_price_history.view",
            "unit_media.delete",
            "unit_document.delete",
            "unit_document.view_confidential",
            "unit_import.view",
            "unit_import.create",
            "unit_import.confirm",
            "unit_import.cancel",
            "unit.reverse_sale",
            "project_media.delete",
            "project_document.delete",
            "project_document.view_confidential",
        ]
    )
)

# --- Phase 3: танзимоти CRM (луғатҳо, марҳилаҳо, дастаҳо) ---
# Ҳамаи иҷозатҳои ``manage_*`` дар ЯК рӯйхат ҷамъ мешаванд, то онҳо ҳамеша
# якҷоя ҳаракат кунанд: нақше, ки марҳилаҳоро идора мекунад, набояд аз рӯи
# тасодуф навъҳои фаъолиятро аз даст диҳад. Зинаи додани онҳо ``_CRM_MANAGER``
# аст — маҳз ``sales_manager`` ҳар рӯз бо луғати қубур кор мекунад, дар ҳоле ки
# ``sales_agent`` танҳо аз он ИНТИХОБ мекунад ва ҳаққи тағйир надорад.
_CRM_SETTINGS_MANAGE = [
    "crm_settings.manage_sources",
    "crm_settings.manage_stages",
    "crm_settings.manage_lost_reasons",
    "crm_settings.manage_teams",
    "crm_settings.manage_activity_types",
]

# --- Phase 2 CRM / reservation permission groups ---
# Гурӯҳҳо зинанизомӣ сохта шудаанд: VIEW -> AGENT -> MANAGER -> FULL. Ҳар зина
# зинаи поинро пурра дар бар мегирад, бинобар ин иҷозати «фаромӯшшуда» пайдо
# намешавад ва ҷои санҷиш як ҷост.
_CRM_VIEW = [
    "crm_contact.view",
    "crm_lead.view",
    "crm_opportunity.view",
    "crm_activity.view",
    "crm_note.view",
    "crm_showing.view",
    "crm_unit_interest.view",
    "crm_dictionary.view",
    "crm_team.view",
    # ``crm_settings.view`` дар ҳамин зинаи поинтарин аст (яъне ба ``sales_agent``
    # низ мерасад): бе рӯйхати манбаъ, марҳила ва ҳолатҳо (``/crm/meta/*``)
    # ҳатто формаи оддии сохтани lead кор намекунад.
    "crm_settings.view",
    "reservation.view",
    "crm_analytics.view",
    "crm_attachment.view",
    # Download дар ҳамин зинаи поинтарин аст: замимаи бе имкони кушодан танҳо
    # номи файл аст; замимаи МАХФӢ бо иҷозати ҷудогонаи ``view_confidential``
    # муҳофизат мешавад ва ба ин зина намерасад.
    "crm_attachment.download",
]
# Агенти фурӯш: контакт/lead/deal/фаъолият месозад ва таҳрир мекунад, банди
# МУВАҚҚАТӢ (soft hold) мегузорад — вале тасдиқи банд, убури низоъ, таъини
# масъул ва хотимаи deal ба ӯ дода НАМЕШАВАД (эскалатсия набошад).
_CRM_AGENT = [
    *_CRM_VIEW,
    "crm_contact.create",
    "crm_contact.update",
    "crm_lead.create",
    "crm_lead.update",
    "crm_lead.change_status",
    "crm_opportunity.create",
    "crm_opportunity.update",
    "crm_activity.create",
    "crm_activity.update",
    "crm_activity.complete",
    "crm_activity.cancel",
    "crm_note.create",
    "crm_note.revise",
    "crm_note.archive",
    "crm_showing.create",
    "crm_showing.update",
    "crm_showing.cancel",
    "crm_unit_interest.manage",
    "reservation.create_hold",
    "crm_attachment.upload",
]
# Идоракунандаи фурӯш: илова ба агент — таъини масъул, ҳаракати марҳила,
# хотимаи deal ва идораи давраи ҳаёти банд (тасдиқ/бекор/озод/дарозкунӣ).
_CRM_MANAGER = list(
    dict.fromkeys(
        [
            *_CRM_AGENT,
            "crm_contact.merge",
            "crm_lead.assign",
            "crm_lead.reopen",
            "crm_opportunity.assign",
            "crm_opportunity.change_stage",
            "crm_opportunity.mark_won",
            "crm_opportunity.mark_lost",
            "crm_opportunity.archive",
            # Аз нав кушодани фаъолияти хотимаёфта танҳо ба идоракунанда: агент
            # набояд битавонад «вохӯрӣ нашуд»-и дирӯзаро худаш эҳё кунад.
            "crm_activity.reopen",
            "reservation.confirm",
            "reservation.cancel",
            "reservation.release",
            "reservation.extend",
            # Бойгонии замима барқароршаванда аст, бинобар ин аз зинаи manager
            # сар мешавад; ҳазфи қатъӣ (``crm_attachment.delete``) дар _CRM_FULL
            # мемонад ва DELETE-и API умуман вуҷуд надорад.
            "crm_attachment.archive",
            "crm_analytics.view_team",
            # Идораи луғатҳо/марҳилаҳо/дастаҳо маҳз аз ҳамин зина сар мешавад:
            # ``sales_agent`` (``_CRM_AGENT``) онро НАМЕГИРАД.
            *_CRM_SETTINGS_MANAGE,
        ]
    )
)
# Соҳиби пурраи CRM: илова ба идоракунанда — убури низои банд, маълумоти
# ҳассос, содирот/воридот, луғатҳо, дастаҳо ва таҳлили тамоми ширкат.
_CRM_FULL = list(
    dict.fromkeys(
        [
            *_CRM_MANAGER,
            # Убури талаботи марҳила ТАНҲО дар ин зина аст: ``sales_manager``
            # (``_CRM_MANAGER``) онро нағз намегирад, зеро маҳз ӯ ҳар рӯз
            # марҳиларо мекӯчонад ва «убури як бор»-и ӯ ба одат табдил меёфт.
            # Дар ROLE_TEMPLATES ин зина ба ``director``/``sales_director``
            # мерасад; ``owner`` бошад ҳамаи иҷозатҳоро дорад.
            "crm_opportunity.override_stage_requirements",
            "crm_contact.archive",
            "crm_contact.restore",
            "crm_contact.view_sensitive",
            "crm_contact.export",
            "crm_contact.import",
            "crm_lead.import",
            "crm_lead.export",
            "crm_activity.view_private",
            "crm_note.view_private",
            "reservation.override_conflict",
            "reservation.export",
            "crm_dictionary.manage",
            "crm_team.manage",
            "crm_analytics.view_company",
            "crm_attachment.delete",
            "crm_attachment.view_confidential",
        ]
    )
)

# Owner is granted ALL permissions (also short-circuited in authz).
_MANAGER = [
    "company.view",
    "company.manage",
    "company.manage_settings",
    "branch.view",
    "branch.create",
    "branch.update",
    "branch.archive",
    "membership.view",
    "membership.invite",
    "membership.update",
    "membership.suspend",
    "membership.revoke",
    "role.view",
    "role.assign",
    "permission.view",
    "audit.view",
    "subscription.view",
    "file.upload",
    "file.view",
    "file.delete",
    "notification.view",
    "notification.manage_preferences",
]
_BRANCH_MANAGER = [
    "company.view",
    "branch.view",
    "branch.update",
    "membership.view",
    "membership.invite",
    "membership.update",
    "role.view",
    "file.upload",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_SALES = [
    "company.view",
    "branch.view",
    "membership.view",
    "file.upload",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_ACCOUNTING = [
    "company.view",
    "branch.view",
    "subscription.view",
    "audit.view",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_EMPLOYEE = [
    "company.view",
    "file.view",
    "notification.view",
    "notification.manage_preferences",
]
_CONTRACTOR = ["company.view", "file.view", "notification.view"]


def _merge(*groups: list[str]) -> list[str]:
    out: list[str] = []
    for group in groups:
        out.extend(group)
    return list(dict.fromkeys(out))


# Extend Phase-1 roles with Phase-2 inventory permissions.
_MANAGER = _merge(_MANAGER, _INVENTORY_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _INVENTORY_STRUCTURE)
_SALES = _merge(_SALES, _INVENTORY_SALES)
_ACCOUNTING = _merge(_ACCOUNTING, _INVENTORY_FINANCE)
_EMPLOYEE = _merge(_EMPLOYEE, _INVENTORY_VIEW)
_CONTRACTOR = _merge(_CONTRACTOR, ["project.view", "building.view", "unit.view"])

# Extend roles with Phase-2 CRM/reservation permissions.
# Тартиб муҳим аст: рӯйхатҳои нав аз ҳолати ПЕШИНАИ ``_BRANCH_MANAGER``/
# ``_SALES`` сохта мешаванд, то нақшҳои ғайрифурӯш (project_manager, hr_manager,
# procurement_manager ва ғ.) танҳо ҳуқуқи ДИДАН гиранд ва тасодуфан
# ``reservation.confirm`` нагиранд.
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER, _CRM_MANAGER)
_SALES_MANAGER = _merge(_SALES, _CRM_MANAGER)
_SALES_AGENT = _merge(_SALES, _CRM_AGENT)
_MANAGER = _merge(_MANAGER, _CRM_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _CRM_VIEW)
_SALES = _merge(_SALES, _CRM_VIEW)
_ACCOUNTING = _merge(_ACCOUNTING, _CRM_VIEW)

# --- Phase 4.1: вебсайти оммавӣ ---
# Зинаҳо: VIEW -> MANAGE (мазмун + SEO) -> FULL (+publish, +domain). Ҳамон
# намунаи зинанизомии CRM: ҳар зина зинаи поинро пурра дар бар мегирад.
_PUBLIC_SITE_VIEW = ["public_site.view"]
_PUBLIC_SITE_MANAGE = [
    *_PUBLIC_SITE_VIEW,
    "public_site.manage",
    "public_site.manage_seo",
    "public_site.preview",
]
_PUBLIC_SITE_FULL = [*_PUBLIC_SITE_MANAGE, "public_site.publish", "public_site.manage_domain"]
_PUBLIC_PROJECTS_VIEW = ["projects.public_view_config"]
_PUBLIC_PROJECTS_MANAGE = [
    *_PUBLIC_PROJECTS_VIEW,
    "projects.public_manage",
    "projects.public_media_manage",
    "projects.public_document_manage",
    "projects.public_preview",
]
_PUBLIC_PROJECTS_FULL = [*_PUBLIC_PROJECTS_MANAGE, "projects.public_publish"]
_PUBLIC_BUILDINGS_VIEW = ["buildings.public_view_config"]
_PUBLIC_BUILDINGS_MANAGE = [
    *_PUBLIC_BUILDINGS_VIEW,
    "buildings.public_manage",
    "buildings.public_media_manage",
    "buildings.public_document_manage",
    "buildings.public_preview",
    "floors.public_manage",
]
_PUBLIC_BUILDINGS_FULL = [
    *_PUBLIC_BUILDINGS_MANAGE,
    "buildings.public_publish",
    "floors.public_publish",
]

# Танҳо роҳбарият сайти оммавиро пурра идора мекунад; branch_manager онро
# ДИДА метавонад (масалан барои ҷавоб ба муштарӣ), вале тағйир намедиҳад.
# ``owner`` бе ин ҳам ҳамаи иҷозатҳоро дорад.
_MANAGER = _merge(
    _MANAGER,
    _PUBLIC_SITE_FULL,
    _PUBLIC_PROJECTS_FULL,
    _PUBLIC_BUILDINGS_FULL,
)
_BRANCH_MANAGER_CRM = _merge(
    _BRANCH_MANAGER_CRM,
    _PUBLIC_SITE_VIEW,
    _PUBLIC_PROJECTS_VIEW,
    _PUBLIC_BUILDINGS_VIEW,
)

# --- Phase 4.5: каталоги оммавии квартираҳо ---
# Ҳамон зинанизоми 4.4: VIEW -> MANAGE -> FULL. Ин сатрҳо ФАҚАТ илова карда
# мешаванд; ҳеҷ гурӯҳи мавҷуда тағйир намеёбад. ``_merge`` идемпотент аст,
# бинобар ин такрори код рӯй намедиҳад.
_PUBLIC_UNITS_VIEW = ["units.public_view_config"]
_PUBLIC_UNITS_MANAGE = [
    *_PUBLIC_UNITS_VIEW,
    "units.public_manage",
    "units.public_media_manage",
    "units.public_preview",
]
_PUBLIC_UNITS_FULL = [
    *_PUBLIC_UNITS_MANAGE,
    "units.public_publish",
    "units.public_bulk_manage",
]

# Каталоги квартираҳо ҳамон сатҳи хатарро дорад, ки профили бино: нашри нархи
# нодуруст фавран ба муштарӣ мерасад. Бинобар ин FULL танҳо ба роҳбарият,
# ва branch_manager фақат дида метавонад.
_MANAGER = _merge(_MANAGER, _PUBLIC_UNITS_FULL)
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, _PUBLIC_UNITS_VIEW)

# --- Phase 5: идоракунии сохтмон ---
# Зинанизом: VIEW -> WORK -> PLAN -> FULL. Ин ҷо се сатҳи МАЪНОДОР ҳаст,
# на танҳо «хондан/навиштан»:
#   * VIEW  — ҳар корманди сохтмон бояд нақша ва ҳолатро бинад;
#   * WORK  — прораб/муҳандис кор мекунад: вазифа, ҳисоботи рӯзона, нуқс;
#   * PLAN  — сарпараст нақша ва ҷадвалро иваз мекунад;
#   * FULL  — тасдиқ, бойгонӣ ва шаблон — амалҳои бебозгашт.
_CONSTRUCTION_VIEW = ["construction.view"]
_CONSTRUCTION_WORK = [*_CONSTRUCTION_VIEW, "construction.manage", "construction.assign"]
_CONSTRUCTION_PLAN = [*_CONSTRUCTION_WORK, "construction.plan"]
_CONSTRUCTION_FULL = [
    *_CONSTRUCTION_PLAN,
    "construction.approve",
    "construction.archive",
    "construction.template_manage",
]

# Роҳбарият ҳама чизро мегирад; сардори филиал ва мудири лоиҳа нақшаро идора
# мекунанд, вале тасдиқ ва бойгонӣ ба онҳо дода намешавад — маҳз ҳамин ҷудоӣ
# «худам кор кардам, худам қабул кардам»-ро манъ мекунад.
_MANAGER = _merge(_MANAGER, _CONSTRUCTION_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _CONSTRUCTION_PLAN)
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, _CONSTRUCTION_PLAN)
# Муҳандис ва прораб кор мекунанд; пудратчӣ танҳо мебинад.
_ENGINEERING = _merge(_EMPLOYEE, _CONSTRUCTION_WORK)
_CONTRACTOR = _merge(_CONTRACTOR, _CONSTRUCTION_VIEW)
# Назоратчии ҳуҷҷат ҳуҷҷатҳои сохтмонро идора мекунад.
_DOCUMENT_CONTROL = _merge(_SALES, _CONSTRUCTION_VIEW)

# --- Phase 6: таъминот ва анбор ----------------------------------------------
_PROCUREMENT_VIEW = ["procurement.view"]
_PROCUREMENT_REQUEST = [*_PROCUREMENT_VIEW, "procurement.request"]
# Идоракунӣ БЕ тасдиқ: менеҷери харид дархост месозад, RFQ мебарад ва PO
# омода мекунад, вале тасдиқи ниҳоӣ аз они роҳбарият аст — вагарна ҳамон
# «худам харидам, худам тасдиқ кардам» мешавад.
_PROCUREMENT_MANAGE = [*_PROCUREMENT_REQUEST, "procurement.manage", "procurement.cancel"]
_PROCUREMENT_FULL = [*_PROCUREMENT_MANAGE, "procurement.approve"]

_WAREHOUSE_VIEW = ["warehouse.view"]
# Амалиёти ҳаррӯзаи анбордор: қабул, додан, интиқол — вале НА adjust/audit,
# зеро ислоҳи захира ва барӯйхатгирӣ маҳз он ҷоест, ки дуздиро пинҳон мекунанд.
_WAREHOUSE_OPS = [*_WAREHOUSE_VIEW, "warehouse.receive", "warehouse.issue", "warehouse.transfer"]
_WAREHOUSE_MANAGE = [*_WAREHOUSE_OPS, "warehouse.manage"]
_WAREHOUSE_FULL = [*_WAREHOUSE_MANAGE, "warehouse.adjust", "warehouse.audit"]

# Роҳбарият пурра; сардори филиал идора мекунад, вале тасдиқ намекунад;
# муҳандис/прораб дархост медиҳанд ва танҳо мебинанд; муҳосиб танҳо мебинад.
_MANAGER = _merge(_MANAGER, _merge(_PROCUREMENT_FULL, _WAREHOUSE_FULL))
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _merge(_PROCUREMENT_MANAGE, _WAREHOUSE_VIEW))
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, _merge(_PROCUREMENT_MANAGE, _WAREHOUSE_VIEW))
_ENGINEERING = _merge(_ENGINEERING, _merge(_PROCUREMENT_REQUEST, _WAREHOUSE_VIEW))
_ACCOUNTING = _merge(_ACCOUNTING, _merge(_PROCUREMENT_VIEW, _WAREHOUSE_VIEW))
# Нақшҳои ихтисосии Phase 6 — то ҳол placeholder-и _SALES буданд.
_PROCUREMENT_ROLE = _merge(_EMPLOYEE, _merge(_PROCUREMENT_MANAGE, _WAREHOUSE_VIEW))
_WAREHOUSE_ROLE = _merge(_EMPLOYEE, _merge(_WAREHOUSE_FULL, _PROCUREMENT_VIEW))

# --- Phase 7: молияи лоиҳа ----------------------------------------------------
_FINANCE_VIEW = ["finance.view"]
# Омодасозӣ БЕ тасдиқ: муҳосиб/сметачӣ ҳуҷҷат месозад, роҳбарият тасдиқ мекунад.
_FINANCE_PREPARE = [
    *_FINANCE_VIEW,
    "finance.manage_budget",
    "finance.manage_estimate",
    "finance.manage_contract",
    "finance.manage_invoice",
    "finance.manage_cost",
    "finance.manage_forecast",
    "finance.manage_change_order",
    "finance.export",
]
_FINANCE_APPROVE = [
    "finance.approve_budget",
    "finance.approve_contract",
    "finance.approve_invoice",
    "finance.approve_change_order",
]
_FINANCE_FULL = [
    *_FINANCE_PREPARE,
    *_FINANCE_APPROVE,
    "finance.record_payment",
    "finance.view_sensitive",
]

# Роҳбарият ҳама чиз; сардори филиал/мудири лоиҳа буҷетро мебинад ва омода
# мекунад, вале тасдиқ намекунад ва пардохт сабт намекунад; муҳосиб омода
# мекунад ва пардохтро сабт мекунад; муҳандис танҳо рақамҳоро мебинад.
_MANAGER = _merge(_MANAGER, _FINANCE_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _FINANCE_PREPARE)
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, _FINANCE_PREPARE)
_ACCOUNTING = _merge(
    _ACCOUNTING, _merge(_FINANCE_PREPARE, ["finance.record_payment", "finance.view_sensitive"])
)
_ENGINEERING = _merge(_ENGINEERING, _FINANCE_VIEW)
_PROCUREMENT_ROLE = _merge(_PROCUREMENT_ROLE, _FINANCE_VIEW)

# --- Phase 8: workforce -------------------------------------------------------
_WF_VIEW = ["workforce.view", "workforce.view_attendance", "workforce.view_timesheets"]
# Роҳбари сайт/прораб: ҳама корҳои амалиётӣ БЕ тасдиқи ниҳоӣ ва БЕ PII.
_WF_OPERATE = [
    *_WF_VIEW,
    "workforce.manage",
    "workforce.manage_skills",
    "workforce.manage_teams",
    "workforce.assign",
    "workforce.manage_attendance",
    "workforce.manage_timesheets",
    "workforce.manage_leave",
    "workforce.manage_safety",
]
_WF_HR = [
    *_WF_OPERATE,
    "workforce.view_sensitive",
    "workforce.manage_employment",
    "workforce.manage_contractors",
    "workforce.manage_documents",
    "workforce.verify_documents",
    "workforce.verify_certification",
    "workforce.correct_attendance",
    "workforce.approve_leave",
    "workforce.view_analytics",
    "workforce.export",
]
_WF_FULL = [
    *_WF_HR,
    "workforce.approve_timesheets",
    "workforce.manage_site_access",
]

_MANAGER = _merge(_MANAGER, _WF_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, [*_WF_OPERATE, "workforce.view_analytics"])
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, [*_WF_OPERATE, "workforce.view_analytics"])
_ENGINEERING = _merge(_ENGINEERING, _WF_OPERATE)
_ACCOUNTING = _merge(_ACCOUNTING, [*_WF_VIEW, "workforce.view_analytics", "workforce.export"])
_HR_ROLE = _merge(_EMPLOYEE, _WF_HR)

# --- Phase 9: портали муштарӣ -------------------------------------------------
# Зинанизом: VIEW -> OPERATE -> FINANCE -> FULL. Ҳар зина зинаи поинро пурра
# дар бар мегирад, бинобар ин иҷозати «фаромӯшшуда» пайдо намешавад.
_CUSTOMERS_VIEW = ["customers.view"]
# Кори ҲАРРӮЗАИ фурӯш/дастгирӣ: профил, даъватнома, ҳуҷҷат ва дархостҳо —
# вале БЕ пул ва БЕ PII-и молиявӣ.
_CUSTOMERS_OPERATE = [
    *_CUSTOMERS_VIEW,
    "customers.manage",
    "customers.invite",
    "customers.manage_documents",
    "customers.manage_requests",
]
# Тарафи ПУЛ. `confirm_payments` ин ҷо ҳаст, зеро муҳосиб маҳз ҳамон нафарест,
# ки расиди бонкро месанҷад; вале ӯ `manage_progress_publication` ва
# `manage_handover`-ро НАМЕГИРАД — онҳо қарори сохтмон/роҳбариятанд.
_CUSTOMERS_FINANCE = [
    *_CUSTOMERS_OPERATE,
    "customers.manage_contracts",
    "customers.manage_installments",
    "customers.manage_payments",
    "customers.confirm_payments",
]
_CUSTOMERS_FULL = [
    *_CUSTOMERS_FINANCE,
    "customers.view_sensitive",
    "customers.manage_progress_publication",
    "customers.manage_handover",
    "customers.manage_warranty",
    "customers.export",
]

# Роҳбарият пурра; фурӯш кори ҳаррӯзаро мебарад; муҳосибот пулро идора
# мекунад ва содирот мегирад. ``owner`` бе ин ҳам ``*`` дорад.
_MANAGER = _merge(_MANAGER, _CUSTOMERS_FULL)
_SALES_MANAGER = _merge(_SALES_MANAGER, _CUSTOMERS_OPERATE)
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, _CUSTOMERS_OPERATE)
_ACCOUNTING = _merge(_ACCOUNTING, _merge(_CUSTOMERS_FINANCE, ["customers.export"]))

# --- Phase 10: Маркази назорати роҳбарият -------------------------------------
# Зинанизом: VIEW -> SALES -> FINANCE -> FULL. Ҳар зина зинаи поинро пурра дар
# бар мегирад, бинобар ин иҷозати «фаромӯшшуда» пайдо намешавад.
#
# `_EXECUTIVE_VIEW` ЯДРОи камтарин аст: дарвоза + портфел + амалиёт. Он
# `view_company` НАДОРАД, яъне соҳиби он танҳо лоиҳаҳои таъиноти худро
# мебинад (ниг. ``authz.accessible_project_ids``).
_EXECUTIVE_VIEW = [
    "executive.view",
    "executive.view_portfolio",
    "executive.view_operations",
]
_EXECUTIVE_SALES = [*_EXECUTIVE_VIEW, "executive.view_sales", "executive.view_customers"]
# Тарафи ПУЛ. `view_financial` маҳз ин ҷо (ва на поинтар) илова мешавад —
# ҳамон қарори `_CUSTOMERS_FINANCE`-и Phase 9.
_EXECUTIVE_FINANCE = [*_EXECUTIVE_SALES, "executive.view_financial", "executive.export"]
_EXECUTIVE_FULL = [
    *_EXECUTIVE_FINANCE,
    "executive.view_company",
    "executive.view_workforce",
    "executive.view_sensitive",
    "executive.manage_targets",
    "executive.manage_portfolio",
    "executive.manage_risks",
    "executive.manage_alerts",
]

# Роҳбарият пурра (аз ҷумла `view_company`). Мудири лоиҳа мизи кориро мебинад,
# вале ТАНҲО лоиҳаҳои худро ва БЕ рақамҳои молиявӣ. Муҳосибот пулро мебинад ва
# содирот мегирад, вале портфел ва хатарро идора намекунад.
#
# ДИҚҚАТ: `_MANAGER` ба ду нақш меравад (`director`, `sales_director`),
# `_BRANCH_MANAGER` ба `project_manager` ва `_ACCOUNTING` ба
# `accountant`/`cashier` — ин тақсими МАВҶУДАИ ROLE_TEMPLATES аст, на қарори
# нави Phase 10.
_MANAGER = _merge(_MANAGER, _EXECUTIVE_FULL)
_BRANCH_MANAGER = _merge(
    _BRANCH_MANAGER,
    [*_EXECUTIVE_VIEW, "executive.view_sales", "executive.view_workforce"],
)
_ACCOUNTING = _merge(
    _ACCOUNTING, ["executive.view", "executive.view_financial", "executive.export"]
)

# --- Phase 11: платформаи SaaS ------------------------------------------------
# Ду бандли ХУРД, на зинанизоми чорзина: ин домен ҳамагӣ чор код дорад ва
# сохтани зинаҳои сунъӣ танҳо ҷои хатои «фаромӯшшуда» месохт.
#
# ДИҚҚАТ: `subscription.change` дар ҳеҷ як бандл НЕСТ — ниг. эзоҳи PERMISSIONS.
_BILLING_VIEW = ["billing.view", "usage.view"]
_BILLING_MANAGE = [*_BILLING_VIEW, "billing.manage"]

# Роҳбарият ҳисобро МЕБИНАД (ва истифодаи ҳудудҳоро), вале онро идора
# намекунад: пардохт ва ҳуҷҷат кори муҳосибот аст. `subscription.view`
# аллакай дар `_MANAGER` ва `_ACCOUNTING` буд — `_merge` онро такрор
# намекунад.
_MANAGER = _merge(_MANAGER, [*_BILLING_VIEW, "subscription.view"])
# Муҳосибот тарафи ПУЛ: ҳам дидан, ҳам идора кардан. Ивази ПЛАН ба он дохил
# намешавад.
_ACCOUNTING = _merge(_ACCOUNTING, _BILLING_MANAGE)

# --- Phase 12: интегратсияҳо ва API -------------------------------------------
# Ду бандли ХУРД, ҳамон қарори Phase 11: домен ҳамагӣ панҷ код дорад ва зинаҳои
# сунъӣ танҳо ҷои иҷозати «фаромӯшшуда» месохтанд.
#
# 【ЧАРО `manage_api_keys` ВА `manage_webhooks` ДАР ҲЕҶ БАНДЛ НЕСТАНД】
# Ҳамон қарори `subscription.change`: онҳо ба ҳеҷ шаблони нақш дода намешаванд
# ва танҳо `owner` (бо `*`) онҳоро мегирад. Сабаб — калиди API ва webhook ду
# роҳи ЯГОНАИ системаанд, ки маълумот метавонад БЕРУН аз браузер, берун аз MFA
# ва берун аз ҳар сессия ҳаракат кунад. Додани онҳо ба нақши дигар қарори
# ошкори соҳиби ширкат бошад (нақши фармоишӣ), на пешфарзи мо. Директор
# метавонад БУБИНАД, ки чанд интегратсия ҳаст ва журнали таҳвилро хонад — ин
# барои назорат кофист ва ҳеҷ дари нав намекушояд.
_INTEGRATIONS_VIEW = ["integration.view", "integration.view_deliveries"]
_INTEGRATIONS_MANAGE = [*_INTEGRATIONS_VIEW, "integration.manage"]

_MANAGER = _merge(_MANAGER, _INTEGRATIONS_VIEW)

# --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---------------------------------------
# 【ЧАРО ИН БАНДЛ БА ҲАМА ДОДА МЕШАВАД ВА ЧАРО ИН БЕХАТАР АСТ】
# `document.register_view`/`document.search` дари ВУРУД мебошанд ва ҳеҷ сатрро
# намебинонанд: ҳар сатр аз рӯи иҷозати ВОҚЕИИ навъи худ филтр мешавад (ниг.
# эзоҳи муфассал дар рӯйхати `PERMISSIONS`). Бинобар ин додани онҳо ба нақши
# кории оддӣ ҳеҷ маълумоти наверо кушода наметавонад — корманде, ки танҳо
# `construction.view` дорад, дар маркази ҳуҷҷат маҳз ҳамон ҳуҷҷатҳои сохтмонро
# мебинад, ки аллакай дар `/construction/documents/` медид.
#
# `approval.inbox_view` низ ҳамон хосият дорад: он навбати ТАСДИҚИ ХУДи корбар
# аст ва қадаме, ки ба ӯ таъин нашудааст, дар он нест.
_DOCUMENT_REGISTRY = ["document.register_view", "document.search", "approval.inbox_view"]
# Содирот ва делегатсия БА ҲАМА дода НАМЕШАВАНД:
#   * `document.export` маълумотро аз система БЕРУН мебарорад — ҳамон қарори
#     `crm_contact.export`/`finance.export`;
#   * `approval.delegate_manage` ҳуқуқи қарори корбарро мекӯчонад;
#   * `approval.delegate_for_others` умуман дар ҳеҷ шаблон нест — ҳамон қарори
#     `integration.manage_api_keys`: он имкон медиҳад ҳуқуқи тасдиқи роҳбар БЕ
#     хабари ӯ ба каси дигар (аз ҷумла ба худ) гузарад. Ин бояд қарори ОШКОРи
#     соҳиби ширкат бошад (нақши фармоишӣ), на пешфарзи мо; `owner` онро бо
#     `*` мегирад.
_DOCUMENT_CONTROL_FULL = [*_DOCUMENT_REGISTRY, "document.export", "approval.delegate_manage"]

_EMPLOYEE = _merge(_EMPLOYEE, _DOCUMENT_REGISTRY)
_CONTRACTOR = _merge(_CONTRACTOR, _DOCUMENT_REGISTRY)
_MANAGER = _merge(_MANAGER, _DOCUMENT_CONTROL_FULL)
_BRANCH_MANAGER = _merge(_BRANCH_MANAGER, _DOCUMENT_CONTROL_FULL)
_BRANCH_MANAGER_CRM = _merge(_BRANCH_MANAGER_CRM, _DOCUMENT_CONTROL_FULL)
_ENGINEERING = _merge(_ENGINEERING, _DOCUMENT_REGISTRY)
_ACCOUNTING = _merge(_ACCOUNTING, _DOCUMENT_REGISTRY)
_SALES = _merge(_SALES, _DOCUMENT_REGISTRY)
_SALES_MANAGER = _merge(_SALES_MANAGER, _DOCUMENT_REGISTRY)
_SALES_AGENT = _merge(_SALES_AGENT, _DOCUMENT_REGISTRY)
_PROCUREMENT_ROLE = _merge(_PROCUREMENT_ROLE, _DOCUMENT_REGISTRY)
_WAREHOUSE_ROLE = _merge(_WAREHOUSE_ROLE, _DOCUMENT_REGISTRY)
_HR_ROLE = _merge(_HR_ROLE, _DOCUMENT_REGISTRY)
# Назоратчии ҳуҷҷат — ягона нақше, ки маркази ҳуҷҷат КОРИ АСОСИи ӯст.
_DOCUMENT_CONTROL = _merge(_DOCUMENT_CONTROL, _DOCUMENT_CONTROL_FULL)

# --- Phase 15: BuildHub Field --------------------------------------------------
# ЯК тағйири шаблон, ва он ба endpoint-и МАВҶУДА меравад — ҳеҷ иҷозати «холӣ»
# илова намешавад. Коди нави `workforce.self_attendance` дар ин блок ҚАСДАН
# НЕСТ (сабаб дар эзоҳи худи он дар `PERMISSIONS`), ва `construction.view`
# низ ҚАСДАН дода намешавад — ниг. банди 2 поён.
#
# 【ЧАРО МАҲЗ ДАР ОХИРИ ФАЙЛ】
# `_ENGINEERING` дар ҷараёни файл чанд бор аз нав баста мешавад ва нақшҳои
# аз `_EMPLOYEE` ҳосилшуда (`_HR_ROLE`, `_PROCUREMENT_ROLE`, `_WAREHOUSE_ROLE`)
# ҳолати ҳамон лаҳзаро гирифтаанд. Аз ин рӯ иловаи ин ҷо ТАНҲО ба
# `engineer`/`foreman` мерасад ва ба муҳосиб, анбордор, HR, фурӯш ё корманди
# оддӣ ҳеҷ иҷозати нав намедиҳад — ҳамон қоидаи «Тартиб муҳим аст»-и Phase 2.

# 1. `file.upload` ба `engineer`/`foreman`.
# Далели ҚАТЪӢ, на «шояд лозим шавад»: `ChecklistItemCompleteSerializer.evidence`
# (`apps/construction/serializers_task.py`) `FileObject`-и ТАЙЁРро мегирад ва
# `services_task.complete_checklist_item` талаб мекунад, ки он ҳатман
# `is_private` бошад. Ягона роҳи сохтани чунин сатр
# `POST /api/v1/files/presign-upload/` аст — ва он маҳз `file.upload` мехоҳад.
# Яъне «банди рӯйхатро бо сурат тик кун» — ҷараёни марказии /field — барои
# прораб ИМРӮЗ кор намекунад, гарчанде ки ӯ `construction.manage`-ро дорад.
#
# Қубурҳои дигари домен (замимаи вазифа, далели нуқс, ҳисоботи рӯзона, санҷиш)
# худашон `file_services.initiate_upload`-ро аз ДОХИЛИ endpoint-и домен
# мезананд ва аз клиент `file.upload` талаб намекунанд — онҳо аллакай кор
# мекунанд. Барои ҳамин илова ФАҚАТ як код аст: `file.delete` дода намешавад
# (ҳазфи файли бегона кори прораб нест).
_ENGINEERING = _merge(_ENGINEERING, ["file.upload"])

# 2. `construction.view` ба `employee` — ҚАСДАН ДОДА НАШУД.
# 【МАСЪАЛА】 `/field` бояд ба коргар ҳадди ақал вазифаҳои ХУДашро нишон
# диҳад, вале `employee` ҳеҷ коди `construction.*` надорад. Ҳатто каҷии
# намоён ҳаст: `contractor` — нақши БЕРУНӢ — `construction.view`-ро дорад
# (боло), яъне шарики беруна аз коргари худӣ БЕШТАР мебинад.
#
# 【ЧАРО ИН ҶО ҲАЛ НАМЕШАВАД】 Ду сабаби мустақил:
#
#   1) `construction.view` хониши ТАМОМИ ШИРКАТ аст, на «вазифаҳои ман»:
#      queryset-ҳои `apps/construction` ҳеҷ филтри «аз они ман» надоранд.
#      Додани он ба `employee` — ки инчунин `DEFAULT_MEMBER_ROLE_CODE` аст ва
#      ба ҲАР даъватшуда мерасад — тамоми тахтаи вазифа, ҳисоботи рӯзона,
#      нуқс, ҷадвал ва аналитикаи ширкатро ба ҳар нафари наваъзо мекушояд.
#      Ин «ҳадди ақали зарурӣ» нест.
#   2) Рафтори ҳозира ФАРОМӮШӢ нест — он инвариантест, ки чор файли тест дар
#      се мавҷи гуногун ошкоро мехкӯб кардаанд:
#      `test_construction_tasks.py::test_employee_without_construction_view_gets_403`,
#      `test_construction_daily_reports.py::test_employee_without_construction_view_is_denied`,
#      `test_construction_wbs.py::test_employee_without_construction_view_is_denied`,
#      `test_construction_inspections.py::test_listing_requires_construction_view`.
#      Аз нав дида баромадани он қарори МАҲСУЛОТ аст ва бояд ҳамроҳи ҳамон
#      тестҳо (соҳиб: `apps/construction`) дар ЯК тағйир равад, на аз ин ҷо
#      яктарафа.
#
# 【РОҲИ ДУРУСТ, ВАҚТЕ ки ин қарор қабул шавад】 Коди нави `construction.*`
# сохта НАШАВАД — қарордоди Phase 5 (`apps/construction/services_analytics.py`)
# мегӯяд, ки ин домен ҳафт код дорад ва коди нав илова намешавад. Муҳаррики
# тангкунӣ низ аллакай ҲАСТ ва такрор карда нашавад:
# `MembershipScope.own_records_only` + `authz.is_own_records_only` — ҳамон
# сутуни «O» дар `archi/02-product/permissions-matrix.md`. Ҳоло ҲЕҶ queryset
# онро истифода намебарад. Тартиби дуруст: аввал queryset-ҳои сохтмон ҳамон
# парчамро эҳтиром кунанд, БАЪД `construction.view` ба `employee` дода шавад.
# То он вақт коргаре, ки бояд вазифаҳоро бинад, нақши `foreman`/`engineer` ё
# нақши фармоишии ширкат мегирад.

# --- Доираи лоиҳа: кӣ ҲАМАИ лоиҳаҳоро мебинад --------------------------------
# 【ЧАРО МАҲЗ ДАР ОХИРИ ФАЙЛ】 Ҳамон сабаби блоки Phase 15 боло: бандлҳо дар
# ҷараёни файл чанд бор аз нав баста мешаванд, ва илова бояд ба ҲОЛАТИ
# НИҲОИИ онҳо расад.
#
# 【ЧАРО МАҲЗ ИН ДУ БАНДЛ】
#   * `_MANAGER` (`director`, `sales_director`) — онҳо аллакай
#     `executive.view_company`-ро доранд, яъне қарори «ин нақш тамоми
#     ширкатро мебинад» ПЕШТАР қабул шудааст. Иловаи `project.view_all`
#     ҳамон қарорро ба забони домен-нейтралӣ такрор мекунад ва ҳеҷ дари
#     наверо намекушояд.
#   * `_ACCOUNTING` (`accountant`, `cashier`) — китоби МОЛИЯВИИ ширкат аз
#     рӯи табиати худ ягона аст: давра, CBS, ҳисобномаи таъминкунанда ва
#     мутобиқати бонк байнилоиҳавӣ баста мешаванд. Муҳосибе, ки
#     `ConstructionRoleAssignment` надорад (ва ҳеҷ гоҳ намегирад — ӯ дар
#     майдон нақши сохтмонӣ надорад), бе ин код рӯйхати ХОЛӢ мегирифт.
#
# 【БА КӢ ҚАСДАН ДОДА НАМЕШАВАД】 `project_manager`, `engineer`, `foreman`,
# `contractor`, `branch_manager` — маҳз ҳамон нақшҳое, ки корашон ба лоиҳаи
# МУШАХХАС баста аст ва барои ҳар кадоми онҳо дар
# `ConstructionRoleAssignment.Role` қимати МОС ҲАСТ. Онҳо лоиҳаҳои таъиноти
# худро мебинанд ва бе таъинот ҲЕҶ ЧИЗ.
#
# 【ЧАРО СЕ БАНДЛИ ДИГАР БАЪДТАР ИЛОВА ШУДАНД】
#
# Ду бандли боло кофӣ буданд ҳисоб мешуд, вале иҷрои ПУРРАИ маҷмӯа 21 тести
# мавҷударо сурх нишон дод — ва ҳамаашон як шакл доштанд: корбар ҳуҷҷат
# месохт (`201`) ва фавран онро гум мекард (`404`). Намунаи гӯёи он
# `test_api_issue_full_flow` аст: анбордор `material-issue` месозад ва ба
# `submit/`-и ҲАМОН сатр `404` мегирад.
#
# Сабаб маҳз ҳамин ҷо буд. Далели `_ACCOUNTING` калима ба калима ба ин се
# бандл низ дахл дорад:
#
#   * `_WAREHOUSE_ROLE` — анбордор дар майдон нақши СОХТМОНӢ надорад ва
#     ҳеҷ гоҳ `ConstructionRoleAssignment` намегирад. Феҳристи мавод, воҳиди
#     ченак ва анбори МАРКАЗӢ аз рӯи табиати худ байнилоиҳавианд.
#   * `_SALES`/`_SALES_MANAGER`/`_SALES_AGENT` — фурӯшанда хонаро дар ҳар
#     лоиҳаи ширкат мефурӯшад; каталог ва банд байнилоиҳавианд.
#
# 【ЧАРО `_PROCUREMENT_ROLE` БАЪДТАР ИЛОВА ШУД — ҲАМОН ДАЛЕЛИ АНБОР】
#
# QA-и чандинақшии §13 дар стеки зинда занҷири АСОСИИ таъминотро чен кард:
#
#   POST /api/v1/procurement/purchase-requests/ {project: A}   (муҳандис) → 201
#   GET  /api/v1/procurement/purchase-requests/                (харидор)  → count=0
#   GET  /api/v1/procurement/purchase-requests/<ҳамон id>/     (харидор)  → 404
#   POST /api/v1/procurement/purchase-requests/ {project: A}   (харидор)  → 400
#        details=[{field: "project", code: "does_not_exist"}]
#
# Яъне нақше, ки ТАМОМИ вазифааш коркарди дархости харид аст, ягон дархости
# лоиҳавиро на мебинад ва на месозад. Ин ҳамон синфи «созед → 404».
#
# 【ЧАРО РОҲИ ДИГАР НЕСТ】 `ConstructionRoleAssignment.Role` ҳашт қимат дорад
# ва ҳамаашон СОХТМОНӢанд: `project_manager`, `site_manager`, `foreman`,
# `engineer`, `quality_inspector`, `safety_officer`, `document_controller`,
# `contractor`. Қимати `procurement` НЕСТ. Яъне ягона роҳи додани доира ба
# харидор — ба ӯ нақши сохтмонии БЕГОНА додан. Маҳз ҳаминро тестҳои мавҷуда
# мекунанд: `tests/test_finance_commitment.py::_assign_to_project` харидорро
# бо `role="engineer"` ба лоиҳа мебандад ва дар docstring мегӯяд «БЕ он
# корбари лоиҳавӣ лоиҳаро дар FK НИШОН ДОДА НАМЕТАВОНАД». Дар маҳсулот ин
# маънои дурӯғи маълумотӣ дорад: харидор дар ҳисоботи «кӣ дар лоиҳа масъул
# аст» ҳамчун муҳандис пайдо мешавад.
#
# Далели `_WAREHOUSE_ROLE` калима ба калима ҳамин ҷо кор мекунад: харидор
# низ дар майдон нақши СОХТМОНӢ надорад ва ҳеҷ гоҳ
# `ConstructionRoleAssignment` намегирад. Таъминот аз рӯи табиати худ
# функсияи МАРКАЗИИ ширкат аст — як шӯъба барои ҳамаи лоиҳаҳо харид мекунад,
# ҳамон тавре ки анбори марказӣ барои ҳамаи лоиҳаҳо мавод нигоҳ медорад.
#
# 【ЧАРО ИН ДАРВОЗАИ ТАСДИҚРО НАМЕКУШОЯД】 `project.view_all` танҳо ДОИРА
# медиҳад, на иҷозат. `procurement.approve` ба харидор дода НАМЕШАВАД ва
# ҳамон тавр намемонад: §13 чен кард, ки харидор дархости ХУДРО тасдиқ карда
# наметавонад (403 `procurement.approve`) — он қабат дасторасӣ нахӯрд.
#
# 【ЧАРО `document_controller` ДАР РӮЙХАТ НЕСТ, ВАЛЕ `hr_manager` ҲАСТ】
#
# Ҳарду як бор аз рӯи МУЛОҲИЗА илова шуда буданд ва ҳарду баргардонида шуданд,
# зеро ҳеҷ нокомии ченшуда онҳоро талаб намекард. Баъдтар §13 барои яке аз
# онҳо далел овард ва барои дигараш не — ва фарқ маҳз ҳамин аст.
#
# `hr_manager` ҳоло ҲАСТ: чен шуд, ки ӯ дар `/workforce/attendance-records/`
# 0 сатр мебинад (соҳиб 2), гарчанде `view_attendance`, `correct_attendance`,
# `view_sensitive` ва `export`-ро дорад. Ҳозирӣ ва табел вуруди МАОШанд —
# барои шӯъбаи кадр онҳо мурда буданд. Роҳи дигар вуҷуд надорад: ҳашт қимати
# `ConstructionRoleAssignment.Role` ҲАМААШ сохтмонист, пас «таъин кардани»
# мудири кадр танҳо навиштани ӯ ҳамчун УСТО мебуд — дурӯғи маълумот.
#
# `document_controller` НЕСТ: ҳеҷ нокомии ченшуда надорад ва — фарқи муҳим —
# он ЯКЕ аз ҳамон ҳашт қимати сохтмонӣ аст, яъне назоратчии ҳуҷҷат воқеан ба
# объект таъин мешавад ва доираи он барояш маъно дорад. Ҳар сатри маркази
# ҳуҷҷат ба объекти домен ишора мекунад ва доираи ҳамон объектро мерос
# мегирад.
#
# Инварианти «иҷозат ≠ доира» гум нашуд — он ба актёри ВОҚЕАН басташуда кӯчид:
# `test_full_pii_permission_does_not_widen_the_scope` нақши фармоишӣ бо ҳамаи
# кодҳо ба ҷуз `COMPANY_WIDE_PROJECT_CODES` месозад ва исбот мекунад, ки
# иҷозати пурраи PII доираро васеъ намекунад.
#
# Ин РӮЙХАТИ САФЕДИ ошкор аст, на пешфарзи хомӯш: нақши нав ба таври
# худкор умумиширкатӣ намешавад ва бояд ин ҷо ном бурда шавад — ва бо
# НОКОМИИ ЧЕНШУДА асоснок гардад, на бо мулоҳиза.
_MANAGER = _merge(_MANAGER, ["project.view_all"])
_ACCOUNTING = _merge(_ACCOUNTING, ["project.view_all"])
_WAREHOUSE_ROLE = _merge(_WAREHOUSE_ROLE, ["project.view_all"])
# `_HR_ROLE`: як бор аз рӯи МУЛОҲИЗА илова шуд ва баргардонида шуд, зеро
# ҳеҷ нокомии ченшуда онро талаб намекард. QA-и чанднақшӣ далелро дод:
#   GET /workforce/attendance-records/  hr_manager -> count 0
#                                       owner      -> count 2
#   GET /workforce/reports/attendance/?format=csv  hr -> 0 сатр, owner -> 2
# Мудири кадр `view_attendance`, `correct_attendance`, `view_sensitive` ва
# `export`-ро ДОРАД ва бо ин ҳам ҳеҷ сатр намебинад — яъне ҳозирӣ ва табел,
# ки вуруди МАОШанд, барои ӯ мурдаанд.
#
# Роҳи дигар вуҷуд надорад: `ConstructionRoleAssignment.Role` ҳашт қимат
# дорад ва ҳамааш СОХТМОНӢ аст. Ягона роҳи «таъин кардани» мудири кадр
# навиштани ӯ ҳамчун УСТО мебуд — дурӯғи маълумот дар ҷадвали масъулият.
_HR_ROLE = _merge(_HR_ROLE, ["project.view_all"])
_PROCUREMENT_ROLE = _merge(_PROCUREMENT_ROLE, ["project.view_all"])
_SALES = _merge(_SALES, ["project.view_all"])
_SALES_MANAGER = _merge(_SALES_MANAGER, ["project.view_all"])
_SALES_AGENT = _merge(_SALES_AGENT, ["project.view_all"])

# role_code -> (display name, [permission codes] | "*" for all)
ROLE_TEMPLATES: dict[str, tuple[str, str | list[str]]] = {
    "owner": ("Owner", "*"),
    "director": ("Director", _MANAGER),
    "branch_manager": ("Branch Manager", _BRANCH_MANAGER_CRM),
    "sales_director": ("Sales Director", _MANAGER),
    "sales_manager": ("Sales Manager", _SALES_MANAGER),
    "sales_agent": ("Sales Agent", _SALES_AGENT),
    "project_manager": ("Project Manager", _BRANCH_MANAGER),
    "engineer": ("Engineer", _ENGINEERING),
    "foreman": ("Foreman", _ENGINEERING),
    "accountant": ("Accountant", _ACCOUNTING),
    "cashier": ("Cashier", _ACCOUNTING),
    "procurement_manager": ("Procurement Manager", _PROCUREMENT_ROLE),
    "warehouse_manager": ("Warehouse Manager", _WAREHOUSE_ROLE),
    "hr_manager": ("HR Manager", _HR_ROLE),
    "document_controller": ("Document Controller", _DOCUMENT_CONTROL),
    "support_manager": ("Support Manager", _SALES),
    "employee": ("Employee", _EMPLOYEE),
    "contractor": ("Contractor", _CONTRACTOR),
    # --- Phase 9: нақши портали муштарӣ ---
    # 【ЧАРО РӮЙХАТ ХОЛӢ АСТ — ИН ХАТО НЕСТ】
    # Муштарӣ ҳеҷ иҷозати ДОХИЛӢ надорад ва ҳеҷ гоҳ нахоҳад дошт. Дастрасии ӯ
    # бо RBAC ҳал НАМЕШАВАД, балки бо ЭГАДОРӢ: view-и портал аз
    # ``CustomerProfile``-и худи корбар оғоз мекунад ва танҳо сатрҳои ба ҳамон
    # профил вобастаро мебинад. Агар ба ин нақш ягон коди ``customers.*`` дода
    # шавад, муштарӣ ба МИЗИ КОРИИ КОРМАНД роҳ мекушояд — маҳз ҳамин хатоест,
    # ки ин эзоҳ пешгирӣ мекунад.
    #
    # Нақш умуман барои он вуҷуд дорад, ки ҳар узвият дар система нақше дошта
    # бошад (ҳисоботҳо ва UI-и рӯйхати аъзоён ба ин такя мекунанд).
    "customer": ("Муштарӣ", []),
}

OWNER_ROLE_CODE = "owner"
#: Нақши узвияти портали муштарӣ. Он ба КОРМАНД дода намешавад ва корманд
#: онро ба каси дигар дода наметавонад — ниг.
#: ``apps/permissions/services/authz.py::can_assign_role``.
CUSTOMER_ROLE_CODE = "customer"
#: Baseline role every invitee may receive (the accept-time fallback). Granting
#: it confers no privilege the inviter lacks, so ``membership.invite`` alone is
#: allowed to pre-assign it — anything above this needs ``role.assign``.
DEFAULT_MEMBER_ROLE_CODE = "employee"
