"""Реестри МАРКАЗИИ амалҳои журнали аудит (тамға + интихобкунандаи филтр).

*** МУШКИЛОТЕ, КИ ИН ФАЙЛ МЕБАНДАД ***

``AuditEvent.action`` майдони ОЗОДи матнӣ аст: ``audit.record`` ҳар сатрро
қабул мекунад ва ҳеҷ ҷо рӯйхати кодҳо эълон нашуда буд. Оқибаташ ду камбудии
ченшуда:

* UI коди ХОМро ба корбар нишон медод — ``crm_contact.created`` дар сутуни
  «Амал». Дар пойгоҳи зинда 442 коди ягона барои 48 334 сатр вуҷуд дорад;
* майдони филтри ``?action=`` мутобиқати ДАҚИҚ ва ҲАРФҲАССОС мекунад, вале
  ҳарду саҳифаи UI майдони матни ОЗОД доштанд. ``crm_contact`` (бе феъл) ё
  ``CRM_CONTACT.CREATED`` ҳамеша ``count=0`` медод ва ҳеҷ паём набуд —
  оператор рӯйхати холиро ҳамчун «чунин рӯйдод набуд» мехонд.

*** ЧАРО РӮЙХАТИ ДАСТИИ 533 КОД НЕСТ ***

Реестр аз рӯи СОХТОР эълон мешавад, на код ба код. Ҳар коди аудит шакли
``<объект>.<феъл>`` дорад ва порчаи ОХИРИН ҳамеша феъл аст, аз ин рӯ
``rpartition(".")`` ҳамаи 533 кодро — аз ҷумла кодҳои сепорчаи
``integration.webhook.create`` — бе ягон истисно тақсим мекунад.
Дар натиҷа 159 объект + 207 феъл ҷои 533 сатри дастиро мегиранд.

*** ЧАРО ТАМҒА ИН ҶО НЕСТ ***

Ҳамон қарори ``apps/integrations/event_catalog.py`` (``name_key``) ва
``apps/documents/registry.py`` (``label_key=f"…{code}.label"``): реестр
КАЛИДИ тарҷума эълон мекунад ва ҳеҷ матни корбарро нигоҳ намедорад. Забон
қарори frontend аст; матни backend-ӣ рӯзи иловашавии забони чорум ба ду
манбаи ҳақиқат табдил меёфт.

*** ЧАРО КОДИ НОМАЪЛУМ ХАТО НЕСТ ***

``audit.record`` аз ҳар роҳи ҳассос даъват мешавад ва 56 ҷои код феълро дар
вақти ИҶРО аз ``status``/``decision`` месозад (``f"{ENTITY}.{to_status}"``).
Реестре, ки коди ношиносро мепартояд, аудити амали воқеиро вайрон мекард —
яъне аудит худаш сабаби нокомии амал мешуд, ки ``services._fit`` маҳз барои
пешгирии он навишта шудааст. Аз ин рӯ ``is_known_action`` танҳо БОЛУ-ПОЁН
аст: ``unknown_actions`` рӯйхати номаълумро барои ОГОҲӢ бармегардонад ва
endpoint коди номаълумро низ бо ``known=false`` мебарорад — интихобкунанда
ҳеҷ гоҳ сатри ВОҚЕИИ пойгоҳро пинҳон намекунад.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Final

#: Префикси калидҳои i18n. Худи матн дар
#: ``frontend/packages/i18n/src/audit/`` зиндагӣ мекунад.
_LABEL_PREFIX: Final[str] = "audit.action."
_OBJECT_PREFIX: Final[str] = "audit.object."
_VERB_PREFIX: Final[str] = "audit.verb."
_MODULE_PREFIX: Final[str] = "audit.module."


@dataclass(frozen=True)
class AuditActionDefinition:
    """Як коди амал дар реестр.

    ``label_key`` калиди ибораи ПУРРА аст («Тамос сохта шуд»), вале барои ҳар
    533 код ибораи тайёр вуҷуд НАДОРАД. Аз ин рӯ ``object_key``/``verb_key``
    низ дода мешаванд: ёвари frontend аввал ибораи пурраро меҷӯяд ва танҳо
    баъд ба таркиби «объект + феъл» мегузарад. Ҳар се калид аз ҳамон як код
    сохта мешаванд — имлои дастӣ дар ду ҷо ғайриимкон аст.
    """

    code: str
    object: str
    verb: str
    module: str
    label_key: str
    object_key: str
    verb_key: str


#: Реестр: ``(модул, ((объект, феълҳо), …))``.
#:
#: Тартиби модулҳо маънои НАМОИШ дорад — интихобкунанда маҳз бо ҳамин тартиб
#: гурӯҳбандӣ мешавад (аз дастрасӣ ва система ба доменҳои корӣ).
#:
#: Ин рӯйхат аз ДУ манбаи ченшуда сохта шуд: 442 коди ягонаи пойгоҳи зинда ва
#: 300 коде, ки аз ``audit.record`` дар худи сарчашма гирифта шуд (собитҳои
#: ``ENTITY`` ҳал карда шуданд). Иттиҳоди онҳо 533 код аст.
_REGISTRY: Final[tuple[tuple[str, tuple[tuple[str, tuple[str, ...]], ...]], ...]] = (
    (
        "access",
        (
            ("audit", ("viewed",)),
            (
                "auth",
                (
                    "2fa_disabled",
                    "2fa_enabled",
                    "2fa_setup_started",
                    "login",
                    "login_failed",
                    "logout",
                    "logout_all",
                    "otp_failed",
                    "otp_requested",
                    "otp_verified",
                    "password_changed",
                    "password_reset_completed",
                    "password_reset_failed",
                    "password_reset_requested",
                    "token_reuse_detected",
                ),
            ),
            (
                "branch",
                (
                    "archived",
                    "created",
                    "updated",
                ),
            ),
            (
                "company",
                (
                    "provisioned",
                    "updated",
                ),
            ),
            (
                "membership",
                (
                    "accepted",
                    "activated",
                    "invited",
                    "suspended",
                ),
            ),
            (
                "onboarding",
                (
                    "completed",
                    "step_completed",
                    "step_skipped",
                ),
            ),
            (
                "role",
                (
                    "assigned",
                    "created",
                    "removed",
                    "updated",
                ),
            ),
        ),
    ),
    (
        "system",
        (
            ("document", ("exported",)),
            ("documents.approval_delegation", ("created",)),
            (
                "file",
                (
                    "deleted",
                    "downloaded",
                    "orphan_cleaned",
                    "storage_purged",
                    "upload_completed",
                    "upload_initiated",
                ),
            ),
            ("message", ("bulk_sent",)),
            ("qa", ("masking_regression_probe",)),
        ),
    ),
    (
        "integrations",
        (
            (
                "integration.api_key",
                (
                    "create",
                    "revoke",
                    "rotate",
                ),
            ),
            (
                "integration.connection",
                (
                    "create",
                    "delete",
                    "update",
                ),
            ),
            (
                "integration.webhook",
                (
                    "create",
                    "delete",
                    "replay",
                    "rotate_secret",
                    "update",
                ),
            ),
        ),
    ),
    (
        "platform",
        (
            (
                "platform",
                (
                    "company_reactivated",
                    "company_suspended",
                    "impersonation_ended",
                    "impersonation_started",
                    "login",
                    "login_failed",
                    "logout",
                    "membership_granted",
                    "membership_revoked",
                    "payment_confirmed",
                    "payment_recorded",
                    "plan_archived",
                    "plan_created",
                    "plan_updated",
                    "plans_reordered",
                    "subscription_reactivated",
                    "task_failure_resolved",
                ),
            ),
            (
                "saas",
                (
                    "billing_profile_updated",
                    "checkout_started",
                    "email_verified",
                    "invoice_issued",
                    "invoice_paid",
                    "invoice_voided",
                    "payment_confirmed",
                    "payment_recorded",
                    "payment_refunded",
                    "payment_rejected",
                    "plan_changed",
                    "signup",
                ),
            ),
        ),
    ),
    (
        "compliance",
        (
            (
                "compliance_deletion",
                (
                    "cancelled",
                    "completed",
                    "failed",
                    "requested",
                ),
            ),
            (
                "compliance_export",
                (
                    "completed",
                    "downloaded",
                    "expired",
                    "failed",
                    "requested",
                ),
            ),
        ),
    ),
    (
        "inventory",
        (
            (
                "building",
                (
                    "created",
                    "status_changed",
                    "updated",
                ),
            ),
            (
                "buildings",
                (
                    "public_preview_token_issued",
                    "public_profile_published",
                    "public_profile_unpublished",
                    "public_profile_updated",
                ),
            ),
            ("floor", ("created",)),
            (
                "floors",
                (
                    "public_preview_token_issued",
                    "public_profile_published",
                    "public_profile_unpublished",
                    "public_profile_updated",
                    "public_profiles_hidden",
                    "public_profiles_reordered",
                ),
            ),
            (
                "portfolio",
                (
                    "created",
                    "updated",
                ),
            ),
            (
                "project",
                (
                    "archived",
                    "created",
                    "restored",
                    "status_changed",
                    "updated",
                ),
            ),
            (
                "projects",
                (
                    "public_preview_token_issued",
                    "public_profile_published",
                    "public_profile_unpublished",
                    "public_profile_updated",
                ),
            ),
            (
                "unit",
                (
                    "archived",
                    "bulk_created",
                    "bulk_updated",
                    "created",
                    "price_changed",
                    "status_changed",
                    "updated",
                ),
            ),
            (
                "unit_import",
                (
                    "confirmed",
                    "created",
                ),
            ),
            (
                "units",
                (
                    "public_catalog_preview_token_issued",
                    "public_preview_token_issued",
                    "public_profile_published",
                    "public_profile_unpublished",
                    "public_profile_updated",
                ),
            ),
        ),
    ),
    (
        "public_site",
        (
            (
                "public_site",
                (
                    "content_category_archived",
                    "content_category_created",
                    "content_category_updated",
                    "content_page_archived",
                    "content_page_created",
                    "content_page_published",
                    "content_page_unpublished",
                    "content_page_updated",
                    "content_pages_reordered",
                    "content_preview_token_issued",
                    "domain_added",
                    "domain_removed",
                    "domain_updated",
                    "domain_verify_failed",
                    "homepage_published",
                    "homepage_unpublished",
                    "homepage_updated",
                    "office_created",
                    "office_deleted",
                    "office_published",
                    "office_reordered",
                    "office_translations_updated",
                    "office_unpublished",
                    "office_updated",
                    "preview_token_issued",
                    "published",
                    "section_archived",
                    "section_created",
                    "section_updated",
                    "sections_reordered",
                    "settings_updated",
                    "unpublished",
                ),
            ),
            ("public_site.inquiry", ("created",)),
            ("public_site.reservation_request", ("created",)),
        ),
    ),
    (
        "crm",
        (
            (
                "crm_activity",
                (
                    "created",
                    "overdue",
                    "status_changed",
                ),
            ),
            (
                "crm_attachment",
                (
                    "archived",
                    "downloaded",
                    "orphan_cleaned",
                    "restored",
                    "upload_completed",
                    "upload_requested",
                ),
            ),
            (
                "crm_contact",
                (
                    "archived",
                    "created",
                    "merged",
                    "updated",
                ),
            ),
            ("crm_deal_stage", ("updated",)),
            (
                "crm_export",
                (
                    "completed",
                    "downloaded",
                    "expired",
                    "failed",
                    "requested",
                ),
            ),
            (
                "crm_import",
                (
                    "cancelled",
                    "completed",
                    "confirmed",
                    "created",
                ),
            ),
            (
                "crm_lead",
                (
                    "assigned",
                    "converted",
                    "created",
                    "status_changed",
                ),
            ),
            (
                "crm_lead_source",
                (
                    "created",
                    "updated",
                ),
            ),
            (
                "crm_opportunity",
                (
                    "created",
                    "lost",
                    "stage_changed",
                ),
            ),
            (
                "crm_showing",
                (
                    "created",
                    "status_changed",
                ),
            ),
            (
                "crm_unit_interest",
                (
                    "created",
                    "made_primary",
                    "rejected",
                ),
            ),
        ),
    ),
    (
        "construction",
        (
            ("construction_baseline", ("captured",)),
            (
                "construction_daily_report",
                (
                    "approved",
                    "created",
                    "duplicated",
                    "missing",
                    "rejected",
                    "reopened",
                    "submitted",
                    "updated",
                ),
            ),
            (
                "construction_daily_report_attachment",
                ("downloaded", "removed", "upload_completed", "upload_requested"),
            ),
            (
                "construction_defect",
                (
                    "archived",
                    "assigned",
                    "created",
                    "resolved",
                    "status_changed",
                    "verification_failed",
                    "verified",
                ),
            ),
            (
                "construction_dependency",
                (
                    "created",
                    "deleted",
                ),
            ),
            (
                "construction_document",
                (
                    "archived",
                    "created",
                    "decision_recorded",
                    "issued",
                    "review_requested",
                    "revision_added",
                    "revision_completed",
                    "revision_downloaded",
                ),
            ),
            (
                "construction_inspection",
                (
                    "approved",
                    "cancelled",
                    "created",
                    "reopened",
                    "results_submitted",
                    "scheduled",
                    "started",
                    "updated",
                ),
            ),
            (
                "construction_inspection_evidence",
                ("downloaded", "upload_completed", "upload_requested"),
            ),
            (
                "construction_inspection_template",
                (
                    "archived",
                    "created",
                    "updated",
                ),
            ),
            ("construction_location", ("created",)),
            (
                "construction_milestone",
                (
                    "created",
                    "status_changed",
                ),
            ),
            (
                "construction_quality_certificate",
                (
                    "created",
                    "downloaded",
                    "issued",
                    "revoked",
                    "upload_completed",
                    "upload_requested",
                ),
            ),
            (
                "construction_role_assignment",
                (
                    "created",
                    "removed",
                    "updated",
                ),
            ),
            (
                "construction_schedule",
                (
                    "created",
                    "status_changed",
                    "updated",
                ),
            ),
            (
                "construction_schedule_entry",
                (
                    "created",
                    "updated",
                ),
            ),
            (
                "construction_task",
                (
                    "archived",
                    "assigned",
                    "attachment_requested",
                    "checklist_item_added",
                    "checklist_item_completed",
                    "commented",
                    "created",
                    "overdue",
                    "transitioned",
                    "updated",
                ),
            ),
            (
                "construction_transmittal",
                (
                    "acknowledged",
                    "created",
                    "issued",
                ),
            ),
            (
                "construction_wbs_node",
                (
                    "created",
                    "moved",
                    "reordered",
                    "status_changed",
                ),
            ),
            ("construction_wbs_template", ("applied",)),
            (
                "progress_evidence",
                (
                    "downloaded",
                    "upload_completed",
                    "upload_requested",
                ),
            ),
            (
                "progress_measurement",
                ("approved", "created", "plan_changed", "reversed", "submitted"),
            ),
            (
                "progress_update",
                (
                    "approved",
                    "created",
                    "reversed",
                    "submitted",
                    "updated",
                ),
            ),
            (
                "risk",
                (
                    "assessed",
                    "closed",
                    "created",
                    "updated",
                ),
            ),
            ("risk_mitigation", ("created",)),
        ),
    ),
    (
        "finance",
        (
            ("finance_budget_snapshot", ("created",)),
            (
                "finance_change_order",
                (
                    "applied",
                    "created",
                    "status_changed",
                ),
            ),
            (
                "finance_commitment",
                (
                    "adjusted",
                    "created",
                    "released",
                ),
            ),
            ("finance_cost_category", ("created",)),
            ("finance_cost_code", ("created",)),
            (
                "finance_cost_transaction",
                (
                    "created",
                    "posted",
                    "reversed",
                ),
            ),
            (
                "finance_estimate",
                (
                    "approved",
                    "created",
                    "submitted",
                ),
            ),
            ("finance_forecast_snapshot", ("taken",)),
            (
                "finance_payment_record",
                (
                    "created",
                    "posted",
                ),
            ),
            (
                "finance_project_budget",
                (
                    "approved",
                    "created",
                    "revision_created",
                    "submitted",
                ),
            ),
            (
                "finance_project_contract",
                (
                    "created",
                    "revised",
                    "status_changed",
                ),
            ),
            ("finance_project_forecast", ("created",)),
            ("finance_report", ("exported",)),
            (
                "finance_vendor_invoice",
                (
                    "created",
                    "status_changed",
                ),
            ),
        ),
    ),
    (
        "procurement",
        (
            (
                "goods_receipt",
                (
                    "accrual_skipped",
                    "created",
                    "inspected",
                    "posted",
                    "received",
                ),
            ),
            (
                "goods_receipt_attachment",
                (
                    "downloaded",
                    "upload_completed",
                    "upload_requested",
                ),
            ),
            ("procurement.approval", ("decided",)),
            (
                "procurement_approval_policy",
                (
                    "created",
                    "deleted",
                ),
            ),
            ("procurement_settings", ("updated",)),
            (
                "purchase_order",
                ("amended", "approved", "created", "deleted", "issued", "overdue", "submitted"),
            ),
            (
                "purchase_request",
                ("approved", "closed", "created", "deleted", "sourced", "submitted"),
            ),
            ("purchase_request_line", ("created",)),
            (
                "rfq",
                (
                    "awarded",
                    "created",
                    "issued",
                    "response_recorded",
                ),
            ),
            (
                "supplier",
                ("approved", "archived", "blocked", "created", "pending_review", "suspended"),
            ),
            (
                "supplier_delivery",
                (
                    "created",
                    "deleted",
                ),
            ),
            (
                "supplier_document",
                (
                    "created",
                    "deleted",
                ),
            ),
            ("supplier_quotation", ("created",)),
        ),
    ),
    (
        "warehouse",
        (
            (
                "material",
                (
                    "archived",
                    "created",
                ),
            ),
            ("material_barcode", ("created",)),
            (
                "material_consumption",
                (
                    "approved",
                    "created",
                    "submitted",
                ),
            ),
            (
                "material_issue",
                (
                    "approved",
                    "closed",
                    "created",
                    "issued",
                    "requested",
                ),
            ),
            (
                "material_return",
                (
                    "approved",
                    "created",
                    "received",
                ),
            ),
            (
                "stock_count",
                (
                    "approved",
                    "created",
                    "posted",
                    "started",
                    "submitted",
                ),
            ),
            (
                "stock_movement",
                (
                    "created",
                    "posted",
                    "reversed",
                    # Интиқоли анбор ба анбор ҷуфти ҳаракат месозад ва
                    # ``TransferViewSet`` онро бо ҳамин феъл менависад —
                    # ниг. docstring-и он.
                    "transferred",
                ),
            ),
            (
                "stock_reservation",
                (
                    "created",
                    "released",
                ),
            ),
            (
                "warehouse",
                (
                    "created",
                    "deleted",
                ),
            ),
            (
                "warehouse_location",
                (
                    "created",
                    "deleted",
                ),
            ),
            (
                "warehouse_unit",
                (
                    "created",
                    "updated",
                ),
            ),
            ("warehouse_unit_conversion", ("created",)),
        ),
    ),
    (
        "equipment",
        (
            (
                "equipment",
                (
                    "assigned",
                    "created",
                    "deleted",
                    "maintenance_started",
                    "returned",
                    "usage_logged",
                ),
            ),
            (
                "equipment_category",
                (
                    "created",
                    "deleted",
                ),
            ),
            (
                "equipment_downtime",
                (
                    "opened",
                    "resolved",
                ),
            ),
            (
                "equipment_downtime_attachment",
                ("downloaded", "upload_completed", "upload_requested"),
            ),
            (
                "equipment_maintenance",
                (
                    "completed",
                    "scheduled",
                    "started",
                ),
            ),
            ("equipment_maintenance_plan", ("created",)),
            ("equipment_maintenance_record", ("created",)),
        ),
    ),
    (
        "workforce",
        (
            (
                "attendance_record",
                (
                    "checked_in",
                    "checked_out",
                    "corrected",
                    "potential_absence",
                ),
            ),
            ("certification_type", ("created",)),
            (
                "contractor_worker_link",
                (
                    "created",
                    "ended",
                ),
            ),
            (
                "leave_request",
                (
                    "approved",
                    "cancelled",
                    "created",
                    "submitted",
                ),
            ),
            ("leave_type", ("created",)),
            (
                "overtime_request",
                (
                    "approved",
                    "submitted",
                ),
            ),
            ("safety_induction", ("created",)),
            ("shift_template", ("created",)),
            ("site_access_rule", ("created",)),
            ("skill", ("created",)),
            (
                "team_assignment",
                (
                    "active",
                    "created",
                ),
            ),
            (
                "timesheet",
                (
                    "approved",
                    "created",
                    "generated_from_attendance",
                    "submitted",
                ),
            ),
            ("timesheet_entry", ("created",)),
            ("trade", ("created",)),
            (
                "work_shift",
                (
                    "bulk_scheduled",
                    "scheduled",
                ),
            ),
            (
                "work_team",
                (
                    "created",
                    "leader_set",
                ),
            ),
            (
                "work_team_member",
                (
                    "added",
                    "removed",
                ),
            ),
            (
                "worker",
                (
                    "active",
                    "created",
                    "on_leave",
                    "restored",
                    "suspended",
                    "updated",
                ),
            ),
            (
                "worker_assignment",
                (
                    "active",
                    "cancelled",
                    "completed",
                    "created",
                ),
            ),
            (
                "worker_certification",
                (
                    "created",
                    "verified",
                ),
            ),
            ("worker_document", ("verified",)),
            ("worker_skill", ("created",)),
            (
                "workforce_contractor",
                (
                    "active",
                    "approved",
                    "blocked",
                    "created",
                ),
            ),
            ("workforce_report", ("exported",)),
        ),
    ),
    (
        "executive",
        (
            (
                "executive_alert",
                (
                    "acknowledged",
                    "assigned",
                    "created",
                    "resolved",
                    "updated",
                ),
            ),
            ("executive_report", ("exported",)),
        ),
    ),
    (
        "portal",
        (
            (
                "customer",
                (
                    "activated",
                    "created",
                    "deleted",
                    # Мактуби даъват ПАС аз commit меравад, пас ҷавоби
                    # `invite/` дар бораи таҳвил чизе гуфта наметавонад. То
                    # ин ҷо нокомӣ танҳо дар журнали ХИДМАТӢ буд ва ба худи
                    # ширкат намерасид — менеҷер мутмаин буд, ки муштарӣ
                    # даъватнома гирифт.
                    "invite_delivery_failed",
                    "invited",
                    "portal_status_changed",
                ),
            ),
            (
                "customer_contract",
                ("approval_recorded", "created", "party_added", "status_changed", "versioned"),
            ),
            (
                "customer_document",
                (
                    "attached",
                    "visibility_changed",
                ),
            ),
            (
                "customer_payment",
                (
                    "allocated",
                    "confirmed",
                    "recorded",
                    "rejected",
                    "reversed",
                ),
            ),
            (
                "customer_progress_publication",
                ("created", "media_attached", "published", "unpublished"),
            ),
            (
                "customer_property",
                (
                    "linked",
                    "status_changed",
                ),
            ),
            ("customer_receipt", ("issued",)),
            (
                "customer_request",
                (
                    "assigned",
                    "created",
                    "status_changed",
                ),
            ),
            ("customer_request_message", ("created",)),
            ("handover_checklist_item", ("checked",)),
            (
                "handover_checklist_template",
                ("archived", "created", "deleted", "items_reordered", "restored", "updated"),
            ),
            (
                "handover_checklist_template_item",
                (
                    "created",
                    "deleted",
                    "updated",
                ),
            ),
            ("handover_defect", ("created",)),
            ("handover_document", ("attached",)),
            (
                "installment_plan",
                (
                    "activated",
                    "cancelled",
                    "created",
                    "item_adjusted",
                    "restructured",
                    "schedule_set",
                ),
            ),
            (
                "payment_proof",
                (
                    "reviewed",
                    "submitted",
                ),
            ),
            ("portal", ("login",)),
            (
                "property_handover",
                (
                    "accepted",
                    "created",
                    "scheduled",
                    "status_changed",
                ),
            ),
            (
                "reservation",
                ("confirmed", "converted_to_contract", "expired", "hold_created", "released"),
            ),
            ("warranty_period", ("created",)),
            (
                "warranty_request",
                (
                    "created",
                    "evidence_added",
                    "status_changed",
                ),
            ),
        ),
    ),
)


def _build() -> tuple[AuditActionDefinition, ...]:
    """Реестрро ба кортеж табдил медиҳад ва такрорро дарҳол мекушад.

    Такрори код дар ду модул хомӯшона мегузашт ва интихобкунанда ҳамон як
    сатрро ду бор нишон медод; ``RuntimeError`` ҳангоми import онро дар CI
    мекушад, на дар браузери корбар.
    """
    seen: dict[str, str] = {}
    out: list[AuditActionDefinition] = []
    for module, groups in _REGISTRY:
        for obj, verbs in groups:
            if not verbs:
                raise RuntimeError(f"Объекти аудити «{obj}» бе феъл эълон шуд.")
            for verb in verbs:
                code = f"{obj}.{verb}"
                if code in seen:
                    raise RuntimeError(
                        f"Коди такрории аудит «{code}»: ҳам дар модули "
                        f"«{seen[code]}» ва ҳам дар «{module}»."
                    )
                seen[code] = module
                out.append(
                    AuditActionDefinition(
                        code=code,
                        object=obj,
                        verb=verb,
                        module=module,
                        label_key=f"{_LABEL_PREFIX}{code}",
                        object_key=f"{_OBJECT_PREFIX}{obj}",
                        verb_key=f"{_VERB_PREFIX}{verb}",
                    )
                )
    return tuple(sorted(out, key=lambda item: item.code))


#: Ҳамаи амалҳои маълум, бо код мураттаб.
AUDIT_ACTIONS: Final[tuple[AuditActionDefinition, ...]] = _build()

#: Ҷадвали ҷустуҷӯ бо код.
ACTION_INDEX: Final[dict[str, AuditActionDefinition]] = {item.code: item for item in AUDIT_ACTIONS}

#: Кодҳои маълум — барои санҷиши тез.
KNOWN_ACTION_CODES: Final[frozenset[str]] = frozenset(ACTION_INDEX)

#: Модулҳо бо тартиби ЭЪЛОН (на алифбоӣ) — ҳамон тартиби намоиш.
ACTION_MODULES: Final[tuple[str, ...]] = tuple(module for module, _ in _REGISTRY)

#: Объектҳо ва феълҳо — сарчашмаи луғати fallback-и frontend.
ACTION_OBJECTS: Final[frozenset[str]] = frozenset(item.object for item in AUDIT_ACTIONS)
ACTION_VERBS: Final[frozenset[str]] = frozenset(item.verb for item in AUDIT_ACTIONS)

#: Модули кодҳои берун аз реестр. Сатри ҶУДО, то интихобкунанда онҳоро дар
#: гурӯҳи алоҳида ҷамъ кунад ва оператор фарқи «маълум»/«номаълум»-ро бинад.
UNKNOWN_MODULE: Final[str] = "unknown"


def split_action(code: str) -> tuple[str, str]:
    """``"integration.webhook.create"`` -> ``("integration.webhook", "create")``.

    Порчаи ОХИРИН феъл аст, на якум: кодҳои сепорча (``integration.*``,
    ``public_site.inquiry.created``, ``documents.approval_delegation.created``)
    объекти дупорчагӣ доранд. ``code.split(".")`` маҳз ҳамон 15 кодро нодуруст
    тақсим мекард.

    Коди бе нуқта феъл НАДОРАД — сатри холӣ бармегардад, на хато: ин ҷо
    маҳалли қарор нест.
    """
    obj, sep, verb = code.rpartition(".")
    if not sep:
        return code, ""
    return obj, verb


def is_known_action(code: str) -> bool:
    """Оё код дар реестр ҳаст."""
    return code in KNOWN_ACTION_CODES


def unknown_actions(codes: Iterable[str]) -> tuple[str, ...]:
    """Кодҳои берун аз реестр — бо тартиби устувор, БЕ хато.

    Ин ҷои ОГОҲӢ аст: даъваткунанда (тест, вазифаи даврӣ) қарор мегирад, ки бо
    рӯйхат чӣ кунад. Худи реестр ҳеҷ гоҳ намемирад.
    """
    return tuple(sorted({code for code in codes if code not in KNOWN_ACTION_CODES}))


def describe_action(code: str) -> AuditActionDefinition:
    """Тавсифи код — барои коди НОМАЪЛУМ низ.

    Коди номаълум ҳамон сохторро мегирад (``module="unknown"``), то сарҳад
    шакли ЯГОНА дошта бошад ва frontend ду роҳи ҷудогона насозад.
    """
    known = ACTION_INDEX.get(code)
    if known is not None:
        return known
    obj, verb = split_action(code)
    return AuditActionDefinition(
        code=code,
        object=obj,
        verb=verb,
        module=UNKNOWN_MODULE,
        label_key=f"{_LABEL_PREFIX}{code}",
        object_key=f"{_OBJECT_PREFIX}{obj}",
        verb_key=f"{_VERB_PREFIX}{verb}" if verb else "",
    )


def module_label_key(module: str) -> str:
    """Калиди номи модул барои сарлавҳаи гурӯҳи интихобкунанда."""
    return f"{_MODULE_PREFIX}{module}"
