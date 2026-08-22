"""
Error code registry (machine-readable ``code`` values).

SOURCE OF TRUTH for the envelope shape is 06-api/errors.md. This module is the
code registry referenced there; new codes are added here (the sanctioned "add
to §6" mechanism). Phase-1 codes from the implementation brief are reconciled
onto the registry (see implementation-reports/PHASE_1_ARCHITECTURE_REVIEW.md §5).
"""

from __future__ import annotations


class ErrorCode:
    # generic / transport
    VALIDATION_ERROR = "validation_error"
    PARSE_ERROR = "parse_error"
    AUTHENTICATION_REQUIRED = "authentication_required"
    PERMISSION_DENIED = "permission_denied"
    NOT_FOUND = "not_found"
    METHOD_NOT_ALLOWED = "method_not_allowed"
    NOT_ACCEPTABLE = "not_acceptable"
    CONFLICT = "conflict"
    # Optimistic locking (Phase 1-2 completion): version-и интизорӣ ҳатмист.
    EXPECTED_VERSION_REQUIRED = "expected_version_required"
    INVALID_EXPECTED_VERSION = "invalid_expected_version"
    STALE_VERSION = "stale_version"
    UNSUPPORTED_MEDIA_TYPE = "unsupported_media_type"
    RATE_LIMITED = "rate_limited"
    INTERNAL_ERROR = "internal_error"
    SERVICE_UNAVAILABLE = "service_unavailable"

    # auth / tenant / membership
    INVALID_CREDENTIALS = "invalid_credentials"
    ACCOUNT_INACTIVE = "account_inactive"
    COMPANY_REQUIRED = "company_required"
    COMPANY_INACTIVE = "company_inactive"
    MEMBERSHIP_REQUIRED = "membership_required"
    MEMBERSHIP_INACTIVE = "membership_inactive"
    SCOPE_DENIED = "scope_denied"
    TENANT_MISMATCH = "tenant_mismatch"

    # otp / mfa / tokens
    OTP_INVALID = "otp_invalid"
    OTP_EXPIRED = "otp_expired"
    OTP_BLOCKED = "otp_blocked"
    OTP_RATE_LIMITED = "otp_rate_limited"
    MFA_REQUIRED = "mfa_required"
    TOKEN_REFRESH_REUSE = "token_refresh_reuse"

    # invitations
    INVITATION_INVALID = "invitation_invalid"
    INVITATION_EXPIRED = "invitation_expired"
    # Даъватнома дуруст аст, вале ба email-и он аллакай ҳисоб мувофиқат мекунад
    # ва даъватшаванда парол фиристод. Он парол на гузошта мешавад (ин
    # рабудани ҳисоб мебуд) ва на хомӯшона партофта мешавад.
    INVITATION_ACCOUNT_EXISTS = "invitation_account_exists"

    # idempotency
    IDEMPOTENCY_KEY_MISSING = "idempotency_key_missing"
    IDEMPOTENCY_KEY_CONFLICT = "idempotency_key_conflict"
    IDEMPOTENCY_IN_PROGRESS = "idempotency_in_progress"

    # domain / business
    BUSINESS_RULE_VIOLATION = "business_rule_violation"
    INVALID_STATE_TRANSITION = "invalid_state_transition"
    IMMUTABLE_RECORD = "immutable_record"

    # files
    FILE_NOT_FOUND = "file_not_found"
    FILE_ACCESS_DENIED = "file_access_denied"
    FILE_TOO_LARGE = "file_too_large"
    FILE_TYPE_NOT_ALLOWED = "file_type_not_allowed"

    # property inventory (Phase 2)
    PROJECT_NOT_FOUND = "project_not_found"
    BUILDING_NOT_FOUND = "building_not_found"
    HIERARCHY_MISMATCH = "hierarchy_mismatch"
    CROSS_TENANT_REFERENCE = "cross_tenant_reference"
    DUPLICATE_UNIT = "duplicate_unit"
    INVALID_STATUS_TRANSITION = "invalid_status_transition"
    INVALID_PRICE = "invalid_price"
    DISCOUNT_OUT_OF_RANGE = "discount_out_of_range"
    BULK_LIMIT_EXCEEDED = "bulk_limit_exceeded"
    IMPORT_INVALID_FILE = "import_invalid_file"
    IMPORT_INVALID_HEADERS = "import_invalid_headers"
    IMPORT_NOT_READY = "import_not_ready"
    IMPORT_ALREADY_CONFIRMED = "import_already_confirmed"
    MEDIA_UPLOAD_INVALID = "media_upload_invalid"

    # CRM — контактҳо (Phase 2 CRM)
    DUPLICATE_CONTACT = "duplicate_contact"
    CONTACT_MERGE_CONFLICT = "contact_merge_conflict"

    # CRM: lead ва opportunity (Phase 3)
    #: Гузариши ҳолати lead ба матритсаи иҷозатдодашуда мувофиқ нест.
    INVALID_LEAD_TRANSITION = "invalid_lead_transition"
    #: Lead аллакай ба deal табдил ёфтааст — амали такрорӣ ҳолатро тағйир намедиҳад.
    LEAD_ALREADY_CONVERTED = "lead_already_converted"
    #: Ҳаракати марҳилаи deal иҷозат дода намешавад (масалан deal хотима ёфтааст).
    INVALID_DEAL_STAGE_TRANSITION = "invalid_deal_stage_transition"
    #: Марҳилаи ҳадаф талаботи худро дорад ва онҳо ҳанӯз иҷро нашудаанд.
    MISSING_STAGE_REQUIREMENTS = "missing_stage_requirements"
    #: Дар як deal ҳамон объект аллакай таваҷҷуҳи ФАЪОЛ дорад.
    DUPLICATE_UNIT_INTEREST = "duplicate_unit_interest"

    # CRM: фаъолият ва ёддошт (Phase 3)
    #: Гузариши ҳолати фаъолият ба матритсаи иҷозатдодашуда мувофиқ нест.
    INVALID_ACTIVITY_TRANSITION = "invalid_activity_transition"
    #: Вақти нави фаъолият бо фаъолияти дигари ҳамон иҷрокунанда мепайвандад.
    ACTIVITY_SCHEDULE_CONFLICT = "activity_schedule_conflict"
    #: Ревизия танҳо аз сатри ҶОРИИ занҷири ёддошт сохта мешавад.
    NOTE_NOT_CURRENT = "note_not_current"

    # банди объект (Phase 3 — reservations)
    UNIT_NOT_AVAILABLE = "unit_not_available"
    UNIT_ALREADY_RESERVED = "unit_already_reserved"
    RESERVATION_EXPIRED = "reservation_expired"
    RESERVATION_CONFLICT = "reservation_conflict"
    RESERVATION_NOT_ACTIVE = "reservation_not_active"
    # ДИҚҚАТ (аудити Phase 3, қарори Варианти A — нигоҳ доштан):
    # ``confirm``-и такрорӣ ин кодро ҲЕҶ ГОҲ намедиҳад — confirm_reservation
    # қасдан идемпотент аст (200, ҳамон сатр, row_version бетағйир; ниг.
    # apps/reservations/services.py::confirm_reservation). Код бо ду сабаб
    # нигоҳ дошта мешавад: (1) вай қисми қарордоди оммавӣ аст — frontend
    # (packages/i18n, калиди crm.errors.reservation_already_confirmed) онро
    # тарҷума мекунад ва хориҷкунӣ шикасти бесабаби клиентҳо мебуд; (2) вай
    # воқеан аз extend_hold партофта мешавад (409), вақте клиент банди аллакай
    # тасдиқшударо дароз карданӣ мешавад. Хориҷ накунед; тестҳо дар
    # tests/test_reservations_confirm_code.py ҳарду тарафи қарорро месанҷанд.
    RESERVATION_ALREADY_CONFIRMED = "reservation_already_confirmed"
    INVALID_HOLD_DURATION = "invalid_hold_duration"

    # Вебсайти оммавӣ (Phase 4.1 — public_site)
    #: Аз host/subdomain/slug-и дархост ягон tenant ёфт нашуд.
    TENANT_NOT_FOUND = "tenant_not_found"
    #: Tenant ҳаст, вале сайт publish нашудааст ё хомӯш аст (is_enabled=False).
    SITE_NOT_PUBLISHED = "site_not_published"
    #: Ширкат боздошта/ғайрифаъол аст — сайт нишон дода намешавад.
    COMPANY_SUSPENDED = "company_suspended"
    #: Locale-и дархостшуда дар supported_locales-и сайт нест.
    LOCALE_NOT_SUPPORTED = "locale_not_supported"

    # Каталоги оммавии квартираҳо (Phase 4.5 — public apartment catalog)
    #: Қимати ягон филтри каталог нодуруст аст (``details.field`` майдонро
    #: нишон медиҳад, ``details.reason`` сабаби дақиқро).
    APARTMENT_CATALOG_INVALID_FILTER = "apartment_catalog_invalid_filter"
    #: ``sort`` берун аз allowlist-и қарордод (§6).
    APARTMENT_CATALOG_INVALID_SORT = "apartment_catalog_invalid_sort"
    #: ``page`` аз шумораи саҳифаҳои мавҷуда зиёд аст.
    APARTMENT_CATALOG_PAGE_OUT_OF_RANGE = "apartment_catalog_page_out_of_range"
    #: Квартира ҳаст, вале нашр нашудааст (ё аз нашр гирифта шуд).
    APARTMENT_NOT_PUBLIC = "apartment_not_public"
    #: Квартира ба tenant-и дигар тааллуқ дорад — дар сарҳади оммавӣ ҳамчун
    #: 404 намоён мешавад, то мавҷудияти он ошкор нашавад.
    APARTMENT_WRONG_TENANT = "apartment_wrong_tenant"
    #: Лоиҳа/бино/ошёнаи волидайн нашр нашудааст.
    APARTMENT_PARENT_NOT_PUBLIC = "apartment_parent_not_public"
    #: Нархи объект барои сарҳади оммавӣ нодуруст аст (сифр/манфӣ/валютаи ноаён).
    APARTMENT_PRICE_INVALID = "apartment_price_invalid"
    #: Медиаи интихобшуда оммавӣ нест (private, ширкати дигар ё формати нораво).
    APARTMENT_MEDIA_NOT_PUBLIC = "apartment_media_not_public"
    #: Токени пешнамоиш нодуруст/ҷаълӣ ё иҷозати он гирифта шудааст.
    APARTMENT_PREVIEW_INVALID = "apartment_preview_invalid"
    #: Мӯҳлати токени пешнамоиш гузаштааст.
    APARTMENT_PREVIEW_EXPIRED = "apartment_preview_expired"
    #: Нашри квартира аз санҷиши волидайн/нарх/матн нагузашт.
    APARTMENT_PUBLISH_VALIDATION_FAILED = "apartment_publish_validation_failed"
    #: ``expected_version`` кӯҳна аст — сатрро корбари дигар тағйир додааст.
    APARTMENT_STALE_VERSION = "apartment_stale_version"
    #: Амалиёти оммавӣ (bulk) аз санҷиш нагузашт; ``details`` хатои сатриро дорад.
    APARTMENT_BULK_VALIDATION_FAILED = "apartment_bulk_validation_failed"

    # --- Phase 5: идоракунии сохтмон -------------------------------------
    #: Лоиҳа барои модули сохтмон танзим нашудааст ё дида намешавад.
    CONSTRUCTION_PROJECT_NOT_FOUND = "construction_project_not_found"
    #: Гиреҳи WBS вуҷуд надорад (ё ба tenant-и дигар тааллуқ дорад).
    WBS_NODE_NOT_FOUND = "wbs_node_not_found"
    #: Ҷойивазкунӣ давра (cycle) месозад — гиреҳ ба насли худ намегузарад.
    WBS_CYCLE_DETECTED = "wbs_cycle_detected"
    #: Ҷойивазкунӣ қоидаи навъ/умқ/лоиҳаро вайрон мекунад.
    WBS_MOVE_INVALID = "wbs_move_invalid"
    #: Санаҳо нодурустанд (end < start, ё сана берун аз тақвим).
    SCHEDULE_DATE_INVALID = "schedule_date_invalid"
    #: Вобастагӣ давра месозад.
    DEPENDENCY_CYCLE_DETECTED = "dependency_cycle_detected"
    #: Вобастагӣ байни ду лоиҳаи гуногун манъ аст.
    DEPENDENCY_CROSS_PROJECT = "dependency_cross_project"
    #: Гузариши ҳолати milestone иҷозат дода намешавад.
    MILESTONE_TRANSITION_INVALID = "milestone_transition_invalid"
    #: Гузариши ҳолати вазифа иҷозат дода намешавад.
    TASK_TRANSITION_INVALID = "task_transition_invalid"
    #: Вазифа бо вобастагии иҷронашуда баста аст.
    TASK_BLOCKED_BY_DEPENDENCY = "task_blocked_by_dependency"
    #: Бандҳои ҳатмии рӯйхати санҷиш пур нашудаанд.
    TASK_CHECKLIST_INCOMPLETE = "task_checklist_incomplete"
    #: ``expected_version``-и вазифа кӯҳна аст.
    TASK_STALE_VERSION = "task_stale_version"
    #: Барои ҳамон лоиҳа/сана/баст ҳисобот аллакай ҳаст.
    DAILY_REPORT_ALREADY_EXISTS = "daily_report_already_exists"
    #: Гузариши ҳолати ҳисоботи рӯзона иҷозат дода намешавад.
    DAILY_REPORT_TRANSITION_INVALID = "daily_report_transition_invalid"
    #: Ченкунии пешрафт нодуруст аст (миқдори манфӣ, воҳиди номувофиқ).
    PROGRESS_MEASUREMENT_INVALID = "progress_measurement_invalid"
    #: Ҷамъи ченкунӣ аз миқдори нақшавӣ мегузарад.
    PROGRESS_EXCEEDS_PLAN = "progress_exceeds_plan"
    #: Натиҷаи санҷиш нопурра аст — ҳар банд бояд ҷавоб дошта бошад.
    INSPECTION_RESULT_INCOMPLETE = "inspection_result_incomplete"
    #: Банди критикӣ афтод — санҷиш «гузашт» шуда наметавонад.
    INSPECTION_CRITICAL_FAILURE = "inspection_critical_failure"
    #: Гузариши ҳолати нуқс иҷозат дода намешавад.
    DEFECT_TRANSITION_INVALID = "defect_transition_invalid"
    #: Бастани нуқс бидуни тасдиқи ҷудогона манъ аст.
    DEFECT_VERIFICATION_REQUIRED = "defect_verification_required"
    #: Ревизияи ҳуҷҷат бо ревизияи мавҷуда бархӯрд мекунад.
    DOCUMENT_REVISION_CONFLICT = "document_revision_conflict"
    #: Амал ҳуҷҷати тасдиқшударо талаб мекунад.
    DOCUMENT_NOT_APPROVED = "document_not_approved"
    #: Захира ба tenant-и дигар тааллуқ дорад.
    CONSTRUCTION_WRONG_TENANT = "construction_wrong_tenant"
    #: Ҷойгиршавӣ ба ҳамин лоиҳа тааллуқ надорад ё сохтори он нодуруст аст.
    CONSTRUCTION_LOCATION_INVALID = "construction_location_invalid"

    # --- Phase 6: таъминот, анбор ва таҷҳизот --------------------------------
    #: Таъминкунанда ёфт нашуд (ё аз tenant-и дигар аст).
    SUPPLIER_NOT_FOUND = "supplier_not_found"
    #: Таъминкунандаи блокшуда ҳуҷҷати нав гирифта наметавонад.
    SUPPLIER_BLOCKED = "supplier_blocked"
    #: Таъминкунанда бо ҳамин РМА/ном аллакай мавҷуд аст.
    SUPPLIER_DUPLICATE = "supplier_duplicate"
    #: Мавод ёфт нашуд.
    MATERIAL_NOT_FOUND = "material_not_found"
    #: Воҳид ба ин мавод мувофиқ нест.
    MATERIAL_UNIT_INVALID = "material_unit_invalid"
    #: Табдили воҳидҳо номумкин ё давра дорад.
    UNIT_CONVERSION_INVALID = "unit_conversion_invalid"
    #: Анбор ёфт нашуд.
    WAREHOUSE_NOT_FOUND = "warehouse_not_found"
    #: Ҷойгири анбор нодуруст (анбори дигар, ғайрифаъол ё давра).
    WAREHOUSE_LOCATION_INVALID = "warehouse_location_invalid"
    #: Захираи дастрас барои ин амал намерасад.
    STOCK_INSUFFICIENT = "stock_insufficient"
    #: Захираи манфӣ бо сиёсати ҷорӣ манъ аст.
    STOCK_NEGATIVE_NOT_ALLOWED = "stock_negative_not_allowed"
    #: Ҳаракат аллакай пост шудааст — таҳрир ё пости такрорӣ манъ.
    STOCK_MOVEMENT_ALREADY_POSTED = "stock_movement_already_posted"
    #: Reversal-и ин ҳаракат номумкин (аллакай reversed ё пост нашудааст).
    STOCK_MOVEMENT_REVERSAL_INVALID = "stock_movement_reversal_invalid"
    #: Интиқол нодуруст (ҳамон анбор, tenant-и дигар ё ҳолати нодуруст).
    STOCK_TRANSFER_INVALID = "stock_transfer_invalid"
    #: Барӯйхатгирӣ аллакай пост шудааст.
    STOCK_COUNT_ALREADY_POSTED = "stock_count_already_posted"
    #: Гузариши ҳолати дархости харид нодуруст.
    PURCHASE_REQUEST_TRANSITION_INVALID = "purchase_request_transition_invalid"
    #: Дархости харид тасдиқро талаб мекунад.
    PURCHASE_REQUEST_APPROVAL_REQUIRED = "purchase_request_approval_required"
    #: Гузариши ҳолати RFQ нодуруст.
    RFQ_TRANSITION_INVALID = "rfq_transition_invalid"
    #: Нархнома нодуруст ё мӯҳлаташ гузаштааст.
    QUOTATION_INVALID = "quotation_invalid"
    #: Award-и нархнома номумкин (аз ҳаҷм зиёд, ҳолати нодуруст).
    QUOTATION_AWARD_INVALID = "quotation_award_invalid"
    #: Гузариши ҳолати фармоиши харид нодуруст.
    PURCHASE_ORDER_TRANSITION_INVALID = "purchase_order_transition_invalid"
    #: Ҷамъи сатрҳо бо ҷамъи ҳуҷҷат мувофиқ нест (ҳисоб танҳо дар сервер).
    PURCHASE_ORDER_TOTAL_MISMATCH = "purchase_order_total_mismatch"
    #: Қабул аз миқдори фармоиш + tolerance зиёд аст.
    GOODS_RECEIPT_OVER_RECEIPT = "goods_receipt_over_receipt"
    #: Қабул аллакай пост шудааст.
    GOODS_RECEIPT_ALREADY_POSTED = "goods_receipt_already_posted"
    #: Санҷиши қабул ноком — мавод ба захираи дастрас намедарояд.
    RECEIVING_INSPECTION_FAILED = "receiving_inspection_failed"
    #: Захира барои додани мавод намерасад.
    MATERIAL_ISSUE_INSUFFICIENT_STOCK = "material_issue_insufficient_stock"
    #: Истеъмол аз миқдори додашуда (минус баргардонида) зиёд аст.
    MATERIAL_CONSUMPTION_EXCEEDS_ISSUED = "material_consumption_exceeds_issued"
    #: Баргардонӣ нодуруст (аз миқдори додашуда зиёд ё ҳолати нодуруст).
    MATERIAL_RETURN_INVALID = "material_return_invalid"
    #: Таҷҳизот дастрас нест (таъмир, банд ё аз кор баромада).
    EQUIPMENT_NOT_AVAILABLE = "equipment_not_available"
    #: Таҷҳизот аллакай ба лоиҳаи дигар таъин шудааст.
    EQUIPMENT_ALREADY_ASSIGNED = "equipment_already_assigned"
    #: Мӯҳлати хизматрасонии таҷҳизот расидааст — таъин манъ.
    EQUIPMENT_MAINTENANCE_DUE = "equipment_maintenance_due"
    #: Объекти таъминот ба tenant-и дигар тааллуқ дорад.
    PROCUREMENT_WRONG_TENANT = "procurement_wrong_tenant"
    #: Объекти анбор ба tenant-и дигар тааллуқ дорад.
    WAREHOUSE_WRONG_TENANT = "warehouse_wrong_tenant"

    # --- Phase 7: молияи лоиҳа -----------------------------------------------
    #: Объекти молиявӣ ба tenant-и дигар тааллуқ дорад.
    FINANCE_WRONG_TENANT = "finance_wrong_tenant"
    #: Коди хароҷот ёфт нашуд.
    COST_CODE_NOT_FOUND = "cost_code_not_found"
    #: Дарахти кодҳои хароҷот давра месозад.
    COST_CODE_CYCLE = "cost_code_cycle"
    #: Буҷет ёфт нашуд.
    BUDGET_NOT_FOUND = "budget_not_found"
    #: Буҷети тасдиқшуда таҳрир намешавад — версияи нав созед.
    BUDGET_ALREADY_APPROVED = "budget_already_approved"
    #: Бархӯрди версияи буҷет (ду версияи фаъол).
    BUDGET_VERSION_CONFLICT = "budget_version_conflict"
    #: Ҷамъи буҷет бо сатрҳо мувофиқ нест.
    BUDGET_TOTAL_INVALID = "budget_total_invalid"
    #: Амал буҷети тасдиқшударо талаб мекунад.
    BUDGET_APPROVAL_REQUIRED = "budget_approval_required"
    #: Смета ёфт нашуд.
    ESTIMATE_NOT_FOUND = "estimate_not_found"
    #: Версияи смета нодуруст ё кӯҳна аст.
    ESTIMATE_VERSION_INVALID = "estimate_version_invalid"
    #: Шартнома ёфт нашуд.
    CONTRACT_NOT_FOUND = "contract_not_found"
    #: Маблағи шартнома нодуруст аст.
    CONTRACT_VALUE_INVALID = "contract_value_invalid"
    #: Ҳадди шартнома аз ҳад гузашт.
    CONTRACT_LIMIT_EXCEEDED = "contract_limit_exceeded"
    #: Барои ин манбаъ ӯҳдадорӣ аллакай мавҷуд аст.
    COMMITMENT_DUPLICATE = "commitment_duplicate"
    #: Ӯҳдадорӣ нодуруст (манбаи ношинос ё ҳолати нодуруст).
    COMMITMENT_INVALID = "commitment_invalid"
    #: Ҳисобнома ёфт нашуд.
    INVOICE_NOT_FOUND = "invoice_not_found"
    #: Ҳисобнома бо ҳамин рақами таъминкунанда аллакай ҳаст.
    INVOICE_DUPLICATE = "invoice_duplicate"
    #: Ҷамъи ҳисобнома бо сатрҳо мувофиқ нест.
    INVOICE_TOTAL_INVALID = "invoice_total_invalid"
    #: Ҳисобнома аз миқдор/нархи фармоиш зиёд аст.
    INVOICE_OVER_PO = "invoice_over_po"
    #: Мутобиқати сеҷониба (PO/GRN/Invoice) ноком шуд.
    INVOICE_MATCH_FAILED = "invoice_match_failed"
    #: Ҳисобнома аллакай пурра пардохт шудааст.
    INVOICE_ALREADY_PAID = "invoice_already_paid"
    #: Пардохт нодуруст аст.
    PAYMENT_INVALID = "payment_invalid"
    #: Пардохт аз қарзи боқимонда зиёд аст.
    PAYMENT_EXCEEDS_OUTSTANDING = "payment_exceeds_outstanding"
    #: Пардохт аллакай бекор карда шудааст.
    PAYMENT_ALREADY_REVERSED = "payment_already_reversed"
    #: Тақсими хароҷот нодуруст (ҷамъ ба манбаъ баробар нест).
    COST_ALLOCATION_INVALID = "cost_allocation_invalid"
    #: Хатари ҳисоби дукарата — ҳамон манбаъ ду бор ба хароҷот меравад.
    COST_DOUBLE_COUNT = "cost_double_count"
    #: Интиқоли хароҷот нодуруст аст.
    COST_TRANSFER_INVALID = "cost_transfer_invalid"
    #: Пешбинӣ нодуруст (усул ё қимати номумкин).
    FORECAST_INVALID = "forecast_invalid"
    #: Фармоиши тағйирот ёфт нашуд.
    CHANGE_ORDER_NOT_FOUND = "change_order_not_found"
    #: Фармоиши тағйирот аллакай татбиқ шудааст.
    CHANGE_ORDER_ALREADY_APPLIED = "change_order_already_applied"
    #: Давраи молиявӣ баста аст — тағйирот дар давраи нав сабт шавад.
    FINANCE_PERIOD_LOCKED = "finance_period_locked"

    # --- Phase 8: workforce --------------------------------------------------
    #: Корманд ёфт нашуд.
    WORKER_NOT_FOUND = "worker_not_found"
    #: Корманд ёфт нашуд.
    WORKER_WRONG_TENANT = "worker_wrong_tenant"
    #: Корманд фаъол нест.
    WORKER_NOT_ACTIVE = "worker_not_active"
    #: Корманд аллакай аз кор озод шудааст.
    WORKER_ALREADY_TERMINATED = "worker_already_terminated"
    #: Рақами корманд банд аст.
    WORKER_NUMBER_CONFLICT = "worker_number_conflict"
    #: Касб ёфт нашуд.
    TRADE_NOT_FOUND = "trade_not_found"
    #: Малака ёфт нашуд.
    SKILL_NOT_FOUND = "skill_not_found"
    #: Мӯҳлати сертификат гузаштааст.
    CERTIFICATION_EXPIRED = "certification_expired"
    #: Сертификати зарурӣ мавҷуд нест.
    CERTIFICATION_REQUIRED = "certification_required"
    #: Сертификат нодуруст аст.
    CERTIFICATION_INVALID = "certification_invalid"
    #: Пудратчӣ ёфт нашуд.
    CONTRACTOR_NOT_FOUND = "contractor_not_found"
    #: Пудратчии блокшуда таъиноти нав гирифта наметавонад.
    CONTRACTOR_BLOCKED = "contractor_blocked"
    #: Даста ёфт нашуд.
    TEAM_NOT_FOUND = "team_not_found"
    #: Корманд аллакай узви фаъоли ин даста аст.
    TEAM_MEMBER_DUPLICATE = "team_member_duplicate"
    #: Таъинот нодуруст аст.
    ASSIGNMENT_INVALID = "assignment_invalid"
    #: Таъинот бо таъиноти дигар мепайвандад.
    ASSIGNMENT_OVERLAP = "assignment_overlap"
    #: Ҷамъи таъинот аз 100% мегузарад.
    ASSIGNMENT_CAPACITY_EXCEEDED = "assignment_capacity_exceeded"
    #: Корманд тахассуси заруриро надорад.
    ASSIGNMENT_QUALIFICATION_MISSING = "assignment_qualification_missing"
    #: Баст ёфт нашуд.
    SHIFT_NOT_FOUND = "shift_not_found"
    #: Баст бо басти дигар мепайвандад.
    SHIFT_OVERLAP = "shift_overlap"
    #: Корманд аллакай check-in кардааст.
    ATTENDANCE_ALREADY_CHECKED_IN = "attendance_already_checked_in"
    #: Корманд ҳанӯз check-in накардааст.
    ATTENDANCE_NOT_CHECKED_IN = "attendance_not_checked_in"
    #: Корманд аллакай check-out кардааст.
    ATTENDANCE_ALREADY_CHECKED_OUT = "attendance_already_checked_out"
    #: Вақти ҳозирӣ нодуруст аст.
    ATTENDANCE_TIME_INVALID = "attendance_time_invalid"
    #: Varaqaи корвақт ёфт нашуд.
    TIMESHEET_NOT_FOUND = "timesheet_not_found"
    #: Varaqaи корвақт қулф шудааст.
    TIMESHEET_ALREADY_LOCKED = "timesheet_already_locked"
    #: Сатрҳои корвақт мепайванданд.
    TIMESHEET_OVERLAP = "timesheet_overlap"
    #: Дархости изофакорӣ нодуруст аст.
    OVERTIME_INVALID = "overtime_invalid"
    #: Рухсатӣ бо рухсатии дигар мепайвандад.
    LEAVE_OVERLAP = "leave_overlap"
    #: Гузариши ҳолати рухсатӣ нодуруст аст.
    LEAVE_TRANSITION_INVALID = "leave_transition_invalid"
    #: Мӯҳлати ҳуҷҷати корманд гузаштааст.
    WORKER_DOCUMENT_EXPIRED = "worker_document_expired"
    #: Дастрасӣ ба объект манъ аст.
    SITE_ACCESS_DENIED = "site_access_denied"

    # --- Phase 9: customer portal ---------------------------------------------
    #: Муштарӣ ёфт нашуд (ё аз tenant-и дигар аст).
    CUSTOMER_NOT_FOUND = "customer_not_found"
    #: Дастрасии портал барои ин муштарӣ хомӯш карда шудааст.
    CUSTOMER_PORTAL_DISABLED = "customer_portal_disabled"
    #: Даъватномаи муштарӣ нодуруст ё аллакай истифода шудааст.
    CUSTOMER_INVITATION_INVALID = "customer_invitation_invalid"
    #: Мӯҳлати даъватномаи муштарӣ гузаштааст.
    CUSTOMER_INVITATION_EXPIRED = "customer_invitation_expired"
    #: Объекти муштарӣ ёфт нашуд.
    CUSTOMER_PROPERTY_NOT_FOUND = "customer_property_not_found"
    #: Ин объект ба муштарии ҷорӣ тааллуқ надорад.
    CUSTOMER_PROPERTY_ACCESS_DENIED = "customer_property_access_denied"
    #: Шартномаи муштарӣ ёфт нашуд.
    CUSTOMER_CONTRACT_NOT_FOUND = "customer_contract_not_found"
    #: Шартнома ҳанӯз ба портал дастрас нашудааст (нашр нашуда/имзо нашуда).
    CUSTOMER_CONTRACT_NOT_AVAILABLE = "customer_contract_not_available"
    #: Нақшаи қистҳо ёфт нашуд.
    INSTALLMENT_PLAN_NOT_FOUND = "installment_plan_not_found"
    #: Ҷадвали қистҳо нодуруст аст (ҷамъ, санаҳо ё шумораи қистҳо).
    INSTALLMENT_SCHEDULE_INVALID = "installment_schedule_invalid"
    #: Қист аллакай пурра пардохт шудааст.
    INSTALLMENT_ALREADY_PAID = "installment_already_paid"
    #: Пардохт аз маблағи боқимондаи қист зиёд аст.
    INSTALLMENT_OVERPAYMENT = "installment_overpayment"
    #: Пардохти муштарӣ ёфт нашуд.
    CUSTOMER_PAYMENT_NOT_FOUND = "customer_payment_not_found"
    #: Пардохти муштарӣ нодуруст аст.
    CUSTOMER_PAYMENT_INVALID = "customer_payment_invalid"
    #: Пардохт аллакай бекор карда шудааст.
    CUSTOMER_PAYMENT_ALREADY_REVERSED = "customer_payment_already_reversed"
    #: Далели пардохт (расид/скриншот) нодуруст ё нохоно аст.
    PAYMENT_PROOF_INVALID = "payment_proof_invalid"
    #: Ҳуҷҷати муштарӣ ёфт нашуд.
    CUSTOMER_DOCUMENT_NOT_FOUND = "customer_document_not_found"
    #: Дархости муштарӣ ёфт нашуд.
    CUSTOMER_REQUEST_NOT_FOUND = "customer_request_not_found"
    #: Гузариши ҳолати дархости муштарӣ иҷозат дода намешавад.
    CUSTOMER_REQUEST_TRANSITION_INVALID = "customer_request_transition_invalid"
    #: Объект ба супоридан омода нест (нуқс, санҷиш ё қарзи кушода).
    HANDOVER_NOT_READY = "handover_not_ready"
    #: Санади супоридан ёфт нашуд.
    HANDOVER_NOT_FOUND = "handover_not_found"
    #: Гузариши ҳолати супоридан иҷозат дода намешавад.
    HANDOVER_TRANSITION_INVALID = "handover_transition_invalid"
    #: Мӯҳлати кафолат гузаштааст.
    WARRANTY_EXPIRED = "warranty_expired"
    #: Дархости кафолат нодуруст аст.
    WARRANTY_REQUEST_INVALID = "warranty_request_invalid"
    #: Объекти портал ба tenant-и дигар тааллуқ дорад.
    CUSTOMER_WRONG_TENANT = "customer_wrong_tenant"
    #: ``expected_version`` кӯҳна аст — сатрро корбари дигар тағйир додааст.
    CUSTOMER_STALE_VERSION = "customer_stale_version"
    #: Дарвозаи ``member_type``: узвияти муштарӣ ба API-и дохилӣ (ё корманд ба
    #: портали муштарӣ) роҳ надорад — ниг. ``apps/common/permissions_drf.py``.
    CUSTOMER_ACCESS_DENIED = "customer_access_denied"
    #: Муштарӣ аллакай дастрасии фаъоли портал дорад.
    CUSTOMER_ALREADY_ACTIVE = "customer_already_active"
    #: Нақшаи қистҳо дигар таҳрир намешавад (тасдиқшуда/пардохт оғозшуда).
    CUSTOMER_PLAN_NOT_EDITABLE = "customer_plan_not_editable"
    #: Пешрафти сохтмон барои ин объект ҳанӯз нашр нашудааст.
    CUSTOMER_PROGRESS_NOT_PUBLISHED = "customer_progress_not_published"
    #: Санади супоридан аллакай қабул шудааст — амали такрорӣ манъ.
    CUSTOMER_HANDOVER_ALREADY_ACCEPTED = "customer_handover_already_accepted"
    #: Муштарӣ аз ҳадди дархостҳои иҷозатдодашуда гузашт.
    CUSTOMER_REQUEST_RATE_LIMITED = "customer_request_rate_limited"

    # --- Phase 10: executive control center ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи Phase 9: блоки нав
    # ҳамеша ба ПОЁН илова мешавад ва анкери он айнан такрор мешавад — ҳам дар
    # ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``. Тести contract-и мизоҷ
    # (``frontend/packages/api-client``) маҳз аз ҳамин ду анкер марзи блокро
    # мебурад.
    #: Корбар ба Маркази назорати роҳбарият роҳ надорад.
    EXECUTIVE_ACCESS_DENIED = "executive_access_denied"
    #: Лоиҳа дар доираи дастрасии Марказ ёфт нашуд (нест ё берун аз scope).
    EXECUTIVE_PROJECT_NOT_FOUND = "executive_project_not_found"
    #: Портфели лоиҳаҳо ёфт нашуд.
    EXECUTIVE_PORTFOLIO_NOT_FOUND = "executive_portfolio_not_found"
    #: Чунин KPI дар реестр вуҷуд надорад.
    KPI_NOT_FOUND = "kpi_not_found"
    #: Ҳадафи KPI нодуруст аст (ҳадҳо, давра ё KPI-и маълумотӣ).
    KPI_TARGET_INVALID = "kpi_target_invalid"
    #: Таркиби портфел нодуруст аст (лоиҳаи бегона ё такрорӣ).
    PORTFOLIO_MEMBERSHIP_INVALID = "portfolio_membership_invalid"
    #: Сатри хатар ёфт нашуд.
    RISK_NOT_FOUND = "risk_not_found"
    #: Гузариши ҳолати хатар иҷозат дода намешавад.
    RISK_TRANSITION_INVALID = "risk_transition_invalid"
    #: Баҳогузории хатар нодуруст аст (эҳтимол/таъсир берун аз ҳудуд).
    RISK_ASSESSMENT_INVALID = "risk_assessment_invalid"
    #: Огоҳии роҳбарият ёфт нашуд.
    ALERT_NOT_FOUND = "alert_not_found"
    #: Гузариши ҳолати огоҳӣ иҷозат дода намешавад.
    ALERT_TRANSITION_INVALID = "alert_transition_invalid"
    #: Огоҳӣ аллакай ҳал шудааст — амали такрорӣ манъ.
    ALERT_ALREADY_RESOLVED = "alert_already_resolved"
    #: Давраи дархостшуда нодуруст аст (аз > то, ё берун аз ҳудуди иҷозат).
    EXECUTIVE_DATE_RANGE_INVALID = "executive_date_range_invalid"
    #: Объекти Марказ ба ширкати дигар тааллуқ дорад.
    EXECUTIVE_WRONG_TENANT = "executive_wrong_tenant"
    #: ``expected_version`` кӯҳна аст — сатрро корбари дигар тағйир додааст.
    EXECUTIVE_STALE_VERSION = "executive_stale_version"
    #: Снапшоти ҳисоботӣ барои давраи дархостшуда ёфт нашуд.
    EXECUTIVE_SNAPSHOT_NOT_FOUND = "executive_snapshot_not_found"
    #: Намуди нигоҳдошташуда ёфт нашуд (ё ба корбари дигар тааллуқ дорад).
    EXECUTIVE_SAVED_VIEW_NOT_FOUND = "executive_saved_view_not_found"

    # --- Phase 11: saas platform ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи Phase 9/10: блоки нав
    # ҳамеша ба ПОЁН илова мешавад ва анкери он айнан такрор мешавад — ҳам дар
    # ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``. Тестҳои contract-и мизоҷ
    # (``frontend/packages/api-client``) маҳз аз ҳамин ду анкер марзи блокро
    # мебуранд; блоки Phase 10 акнун маҳз ҳамин сатрро ҳамчун марзи ПОЁНИ худ
    # мегирад (пештар `# Default HTTP status per code` буд).
    #: План бо чунин код вуҷуд надорад (ё архив шудааст).
    PLAN_NOT_FOUND = "plan_not_found"
    #: Ҳадди плани ҷорӣ пур шуд — ``details`` сохти
    #: ``{resource, current, limit, upgrade_required}`` дорад.
    PLAN_LIMIT_REACHED = "plan_limit_reached"
    #: Ин имконият дар плани ҷории ширкат фаъол нест.
    FEATURE_NOT_AVAILABLE = "feature_not_available"
    #: Амал обунаи фаъолро талаб мекунад, вале ширкат обуна надорад.
    SUBSCRIPTION_REQUIRED = "subscription_required"
    #: Мӯҳлати обуна гузаштааст (ё давраи имтиёзӣ ба охир расид).
    SUBSCRIPTION_EXPIRED = "subscription_expired"
    #: Обунаи ширкат ёфт нашуд.
    SUBSCRIPTION_NOT_FOUND = "subscription_not_found"
    #: Мӯҳлати санҷишӣ (trial) ба охир расид — интихоби план лозим аст.
    TRIAL_EXPIRED = "trial_expired"
    #: Гузариши план иҷозат дода намешавад (плани ҳамон, архившуда ё ноаён).
    INVALID_PLAN_CHANGE = "invalid_plan_change"
    #: Пасткунии план номумкин: истифодаи ҷорӣ аз ҳадди плани нав зиёд аст.
    DOWNGRADE_USAGE_EXCEEDED = "downgrade_usage_exceeded"
    #: Чунин метрикаи истифода дар реестр вуҷуд надорад.
    USAGE_METRIC_UNKNOWN = "usage_metric_unknown"
    #: Объекти SaaS ба ширкати дигар тааллуқ дорад.
    SAAS_WRONG_TENANT = "saas_wrong_tenant"
    #: ``expected_version`` кӯҳна аст — сатрро корбари дигар тағйир додааст.
    SAAS_STALE_VERSION = "saas_stale_version"

    # --- Phase 11.2–11.3: бақайдгирӣ ва онбординг ---
    # 【ЧАРО ҲАМИН БЛОК, НА БЛОКИ НАВ】Анкери `# --- Phase 11: saas platform ---`
    # марзи қарордоди мизоҷро мебандад; кодҳои зерин ҳамон домени SaaS-анд
    # (роҳи «меҳмон → ширкати кории тайёр»), бинобар ин ба ҲАМИН блок мераванд
    # ва анкери нав насохта мешавад.
    #: Email дар система аллакай ҳаст — бақайдгирии такрорӣ.
    SIGNUP_EMAIL_TAKEN = "signup_email_taken"
    #: Slug-и корфазо банд аст.
    SIGNUP_SLUG_TAKEN = "signup_slug_taken"
    #: `plan_code` вуҷуд надорад ё плани оммавӣ нест.
    SIGNUP_PLAN_INVALID = "signup_plan_invalid"
    #: Амал тасдиқи email-ро талаб мекунад (дарвозаи мулоими §11.2).
    EMAIL_VERIFICATION_REQUIRED = "email_verification_required"
    #: Токен/рамзи тасдиқи email нодуруст аст.
    EMAIL_VERIFICATION_INVALID = "email_verification_invalid"
    #: Токен/рамзи тасдиқи email мӯҳлаташ гузашт.
    EMAIL_VERIFICATION_EXPIRED = "email_verification_expired"
    #: Қадами онбординг шарти ВОҚЕИИ худро қонеъ намекунад.
    ONBOARDING_STEP_INVALID = "onboarding_step_invalid"
    #: Онбординг аллакай хотима ёфтааст — амали такрорӣ манъ.
    ONBOARDING_ALREADY_COMPLETED = "onboarding_already_completed"

    # --- Phase 11.4–11.6: панели платформа (админи SaaS) ---
    # 【ЧАРО ИН ҶО, НА ДАР `apps.platform_admin`】Реестри кодҳо ЯГОНА аст: ҳар
    # коди нав бояд дар ``ErrorCode`` + ``DEFAULT_HTTP_STATUS`` + синфи
    # ``AppError`` бошад, вагарна handler статуси пешфарзи 500-ро мегирад ва
    # мизоҷ коди устувор намебинад. Аз ин рӯ онҳо дар ҳамин файли муштарак
    # эълон мешаванд, ҳатто агар танҳо `apps.platform_admin` онҳоро партояд.
    #: Корбар ба панели платформа дастрасӣ надорад.
    PLATFORM_ACCESS_DENIED = "platform_access_denied"
    #: Нақши платформавии дархостшуда вуҷуд надорад ё ба ин амал рост намеояд.
    PLATFORM_ROLE_INVALID = "platform_role_invalid"
    #: Панели платформа MFA-и тасдиқшударо талаб мекунад.
    PLATFORM_MFA_REQUIRED = "platform_mfa_required"
    #: Боздоштани ширкат бе сабаби ошкор манъ аст.
    COMPANY_SUSPENSION_REASON_REQUIRED = "company_suspension_reason_required"
    #: Ширкат аллакай боздошта шудааст.
    COMPANY_ALREADY_SUSPENDED = "company_already_suspended"
    #: Ширкат боздошта нашудааст — барқарорсозӣ маъно надорад.
    COMPANY_NOT_SUSPENDED = "company_not_suspended"
    #: Воридшавӣ ба номи муштарӣ (impersonation) иҷозат дода намешавад.
    IMPERSONATION_NOT_ALLOWED = "impersonation_not_allowed"
    #: Сессияи impersonation мӯҳлаташ гузашт.
    IMPERSONATION_SESSION_EXPIRED = "impersonation_session_expired"
    #: Сессияи impersonation танҳо-хониш аст — навиштан манъ.
    IMPERSONATION_READ_ONLY = "impersonation_read_only"
    #: Сессияи дастгирӣ доираи маҳдуд дорад ва ин ресурсро намепӯшонад.
    SUPPORT_SESSION_RESTRICTED = "support_session_restricted"

    # --- Phase 11.7–11.10: биллинги ПЛАТФОРМА ва давраи ҳаёти обуна ---
    # 【ЧАРО ҲАМАИ КОДҲО ПРЕФИКСИ `BILLING_` ДОРАНД】
    # Ин ягона тағйири ошкор нисбат ба номҳои дар нақша навишташуда
    # (`INVOICE_NOT_FOUND`, `INVOICE_ALREADY_PAID`, `PAYMENT_ALREADY_PROCESSED`,
    # `PAYMENT_PROVIDER_UNKNOWN`, `WEBHOOK_SIGNATURE_INVALID`) аст ва он
    # МАҶБУРӢ буд: `INVOICE_NOT_FOUND` (404) ва `INVOICE_ALREADY_PAID` (422)
    # аз Phase 6 дар ҳамин реестр МАВҶУДАНД ва ба ҳисобномаи ТАЪМИНОТЧӢ
    # (`apps/procurement`) тааллуқ доранд. Ду узви ҳамном дар як `Enum`
    # умуман имконнопазир аст, ва ҳатто агар мебуд — мизоҷ бо дидани
    # `invoice_already_paid` намедонист, ки ин ҳисобномаи таъминотчӣ (422) аст
    # ё ҳисобномаи ПЛАТФОРМА (409). §10 ҷудоии ПУРРАИ ин ду доменро талаб
    # мекунад, бинобар ин ҷудоӣ маҳз дар НОМ низ ошкор карда мешавад.
    #: Амали биллинг профили ҳисобро талаб мекунад, вале он пур нашудааст.
    BILLING_PROFILE_REQUIRED = "billing_profile_required"
    #: Ҳисобномаи ПЛАТФОРМА ёфт нашуд (ё ба ширкати дигар тааллуқ дорад).
    BILLING_INVOICE_NOT_FOUND = "billing_invoice_not_found"
    #: Ҳисобномаи пардохтшуда тағйирнопазир аст.
    BILLING_INVOICE_ALREADY_PAID = "billing_invoice_already_paid"
    #: Ҳолати ҷории ҳисобнома пардохтро қабул намекунад (`draft`/`void`).
    BILLING_INVOICE_NOT_PAYABLE = "billing_invoice_not_payable"
    #: Ҳамон `external_id`-и provider аллакай коркард шудааст (replay).
    BILLING_PAYMENT_ALREADY_PROCESSED = "billing_payment_already_processed"
    #: Provider-и пардохт бо чунин код сабт нашудааст.
    BILLING_PAYMENT_PROVIDER_UNKNOWN = "billing_payment_provider_unknown"
    #: Имзои webhook тасдиқ нашуд — payload қабул карда намешавад.
    BILLING_WEBHOOK_SIGNATURE_INVALID = "billing_webhook_signature_invalid"
    #: Кушодани сессияи дастгирӣ бе сабаби ошкор манъ аст.
    SUPPORT_SESSION_REASON_REQUIRED = "support_session_reason_required"
    #: Мӯҳлати (TTL) сессияи дастгирӣ нодуруст ё аз ҳад берун аст.
    SUPPORT_SESSION_TTL_INVALID = "support_session_ttl_invalid"

    # --- Phase 11.18/11.32: идораи планҳо ва аналитикаи истифода ---
    # 【ЧАРО ДУ КОДИ НАВ, НА `validation_error`-и УМУМӢ】
    # Ҳарду ҳолат аз хатои ШАКЛ фарқ мекунанд: JSON комилан дуруст аст, вале
    # МАЗМУНи он ба реестри КОД рост намеояд. `validation_error` (400) ба
    # мизоҷ мегӯяд «бадани дархостро дуруст кун», дар ҳоле ки ин ҷо ҷавоби
    # дуруст «калиди дигарро аз реестр интихоб кун» аст — ва маҳз рӯйхати
    # калидҳои эътирофшуда дар `details` меояд. 422 ҳамин фарқро сабт мекунад.
    #: Калиди `entitlements`/`limits`-и план дар реестри КОД нест.
    PLAN_FEATURE_UNKNOWN = "plan_feature_unknown"
    #: Тирезаи (`window`) таърихи истифода эътироф намешавад.
    USAGE_WINDOW_INVALID = "usage_window_invalid"

    # --- Phase 12: интегратсияҳо ва API ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи Phase 9/10/11: блоки
    # нав ҳамеша ба ПОЁН илова мешавад ва анкери он айнан такрор мешавад — ҳам
    # дар ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``. Тестҳои contract-и
    # мизоҷ (``frontend/packages/api-client``) маҳз аз ҳамин ду анкер марзи
    # блокро мебуранд; блоки Phase 11.18/11.32 акнун ҳамин сатрро ҳамчун марзи
    # ПОЁНИИ худ мегирад.
    #: Калиди API бо чунин ID вуҷуд надорад (ё ба ширкати дигар тааллуқ дорад).
    API_KEY_NOT_FOUND = "api_key_not_found"
    #: Сарлавҳаи ``Authorization: ApiKey …`` ба ҳеҷ калиди зинда рост намеояд.
    API_KEY_INVALID = "api_key_invalid"
    #: Мӯҳлати калид гузаштааст.
    API_KEY_EXPIRED = "api_key_expired"
    #: Калид бекор карда шудааст (revoke/rotate).
    API_KEY_REVOKED = "api_key_revoked"
    #: Калид зинда аст, вале scope-и заруриро надорад —
    #: ``details.required_scopes`` рӯйхати зарурӣ ва ``details.scopes`` доираи
    #: ҷории калидро нишон медиҳад.
    API_SCOPE_DENIED = "api_scope_denied"
    #: Ҳангоми сохтани калид scope-и берун аз реестр дархост шуд.
    API_SCOPE_UNKNOWN = "api_scope_unknown"
    #: Ҳадди моҳонаи ``api_requests_month``-и плани ширкат пур шуд.
    API_RATE_LIMIT_EXCEEDED = "api_rate_limit_exceeded"
    #: Интегратсия/webhook бо чунин ID ёфт нашуд.
    INTEGRATION_NOT_FOUND = "integration_not_found"
    #: Интегратсия хомӯш карда шудааст — амал қабул намешавад.
    INTEGRATION_DISABLED = "integration_disabled"
    #: Объекти интегратсия ба ширкати дигар тааллуқ дорад.
    INTEGRATION_WRONG_TENANT = "integration_wrong_tenant"
    #: ``expected_version`` кӯҳна аст — сатрро корбари дигар тағйир додааст.
    INTEGRATION_STALE_VERSION = "integration_stale_version"
    #: Webhook-endpoint бо чунин ID нест (ё ба ширкати дигар тааллуқ дорад).
    #:
    #: 【ЧАРО КОДИ ҶУДО АЗ `INTEGRATION_NOT_FOUND`】Мизоҷ дар як саҳифа ҳам
    #: калид, ҳам webhook-ро идора мекунад. Бо як коди умумӣ UI намедонист,
    #: кадом рӯйхатро аз нав бор кунад — ва аз ҳама бадтар, скрипти
    #: интегратсия «endpoint нест»-ро аз «интегратсия нест» фарқ карда
    #: наметавонист.
    WEBHOOK_NOT_FOUND = "webhook_not_found"
    #: Суроғаи webhook аз дарвозаи SSRF нагузашт — ``details.reason`` сабабро
    #: мегӯяд (``scheme``/``loopback``/``private_ip``/``dns_failed``/…).
    #: 422, на 400: сохти URL комилан дуруст аст, вале ҲАДАФи он мамнӯъ аст.
    WEBHOOK_URL_FORBIDDEN = "webhook_url_forbidden"
    #: Обуна ба коди рӯйдоде, ки дар ``EVENT_CATALOG`` нест.
    WEBHOOK_EVENT_UNKNOWN = "webhook_event_unknown"
    #: Endpoint ``paused``/``disabled_by_failures`` аст — амал қабул намешавад.
    WEBHOOK_DISABLED = "webhook_disabled"
    #: Сатри журнали таҳвил ёфт нашуд.
    WEBHOOK_DELIVERY_NOT_FOUND = "webhook_delivery_not_found"
    #: Таҳвили мазкур такрор (replay) шуда наметавонад — масалан он ҳанӯз дар
    #: навбат аст ё endpoint-и он хомӯш шудааст.
    WEBHOOK_REPLAY_NOT_ALLOWED = "webhook_replay_not_allowed"
    #: Ротатсияи сирри webhook иҷро нашуд (хатои рамзгузорӣ). 500 аст ва на
    #: 422: ин камбудии МО аст, на дархости мизоҷ — калиди ``WEBHOOK_ENCRYPTION_KEY``
    #: нодуруст ё дастнорас аст.
    WEBHOOK_SECRET_ROTATION_FAILED = "webhook_secret_rotation_failed"

    # --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи Phase 9/10/11/12:
    # блоки нав ҳамеша ба ПОЁН илова мешавад ва анкери он айнан такрор мешавад —
    # ҳам дар ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``, ҳам дар синфҳои
    # ``apps/common/exceptions.py``. Блоки Phase 12 акнун ҳамин сатрро ҳамчун
    # марзи ПОЁНИИ худ мегирад.
    #: Коди навъи ҳуҷҷат дар ``apps.documents.registry.DOCUMENT_KINDS`` нест.
    #: 422, на 400: сохти дархост дуруст аст, вале мазмуни он ба реестри КОД
    #: рост намеояд — ҳамон мантиқи ``PLAN_FEATURE_UNKNOWN``/``API_SCOPE_UNKNOWN``.
    DOCUMENT_KIND_UNKNOWN = "document_kind_unknown"
    #: Сатри реестр (ё объекти аслии он) ёфт нашуд.
    DOCUMENT_NOT_FOUND = "document_not_found"
    #: Навъ маълум аст, вале корбар иҷозати ВОҚЕИИ ҳамон навъро надорад
    #: (``DocumentKind.view_permission`` ё ``confidential_permission``).
    #: ``details.required_permission`` калиди дақиқро мегӯяд.
    DOCUMENT_ACCESS_DENIED = "document_access_denied"
    #: Сатри индекс аз объекти аслӣ ақиб мондааст (объект нест ё дигар шудааст).
    #: 409, на 404: сатр ҲАСТ, вале ба ҳақиқат рост намеояд ва ҷавоби дуруст
    #: «аз нав индекс кун», на «нест».
    DOCUMENT_INDEX_STALE = "document_index_stale"
    #: Делегатсияи тасдиқ қоидаи худро вайрон мекунад (сана, доира, худдиҳӣ).
    APPROVAL_DELEGATION_INVALID = "approval_delegation_invalid"
    #: Занҷири делегатсия ҳалқа месозад (A→B→A).
    APPROVAL_DELEGATION_CYCLE = "approval_delegation_cycle"
    #: Қадами тасдиқ дар ҳолати ``pending`` нест — қарор қабул намешавад.
    APPROVAL_NOT_PENDING = "approval_not_pending"
    #: Муаллифи ҳуҷҷат наметавонад ҳуҷҷати худро тасдиқ кунад. 403, на 422:
    #: ин маҳдудияти ҲУҚУҚ аст (ҷудокунии вазифаҳо), на нодурустии дархост.
    APPROVAL_SELF_DECISION = "approval_self_decision"

    # --- Phase 14: маркази иртибот ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи Phase 9/10/11/12/13:
    # блоки нав ҳамеша ба ПОЁН илова мешавад ва анкери он айнан такрор мешавад —
    # ҳам дар ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``, ҳам дар синфҳои
    # ``apps/common/exceptions.py``. Блоки Phase 13 акнун ҳамин сатрро ҳамчун
    # марзи ПОЁНИИ худ мегирад.
    #: Паём (ё партияи паём) ёфт нашуд ё ба ширкати дигар тааллуқ дорад.
    MESSAGE_NOT_FOUND = "message_not_found"
    #: Канали дархостшуда дар ИН насб кор намекунад — ``ConsoleSmsAdapter``,
    #: почтаи консолӣ дар истеҳсол. ``details.channel`` кодро мегӯяд ва
    #: ``details.available`` рӯйхати каналҳои воқеан кориро.
    #: 422, на 503: сохти дархост дуруст аст, вале қимати ``channel`` ба
    #: ҳолати ВОҚЕИИ система рост намеояд — ҳамон мантиқи
    #: ``api_scope_unknown``/``document_kind_unknown``. 503 маънои «баъдтар
    #: кӯшиш кун»-ро медод, дар ҳоле ки ин ҷо такрор ҳеҷ гоҳ кӯмак намекунад.
    MESSAGE_CHANNEL_UNAVAILABLE = "message_channel_unavailable"
    #: Гиранда розигии заруриро надодааст (ё обунаро бекор кардааст).
    #: 403, на 422: ин манъи ҲУҚУҚИСТ — ҳамон зинаи ``approval_self_decision``.
    #: Мизоҷ бадани дархостро ислоҳ карда наметавонад; ягона роҳ гирифтани
    #: розигии ошкор аст.
    MESSAGE_CONSENT_REQUIRED = "message_consent_required"
    #: Ҳозир тирезаи соатҳои хомӯшии гиранда аст. ``details.retry_after``
    #: лаҳзаи иҷозатро мегӯяд. 422, на 429: 429 маънои «шумо аз ҳад зиёд
    #: фиристодед» дорад ва мизоҷ такрорро мепазируд; ин ҷо бошад маҳдудият
    #: на ба ФИРИСТАНДА, балки ба ГИРАНДА тааллуқ дорад ва такрори фаврӣ
    #: ҳамон ҷавобро медиҳад.
    MESSAGE_QUIET_HOURS = "message_quiet_hours"
    #: Партия аз ҳадди гирандагони як фиристодан гузашт. ``details`` сохти
    #: ``{limit, requested}`` дорад — ҳамон қарордоди ``bulk_limit_exceeded``-и
    #: Phase 2, вале коди ҶУДО: он ҷо сухан дар бораи сатрҳои БАЗА меравад ва
    #: ин ҷо дар бораи гирандагони ВОҚЕӢ. Бо як код мизоҷ намедонист, кадом
    #: ҳадро кам кунад.
    MESSAGE_BULK_LIMIT_EXCEEDED = "message_bulk_limit_exceeded"
    #: Коди қолаб дар ``apps.notifications.templates.TEMPLATE_REGISTRY`` нест.
    TEMPLATE_NOT_FOUND = "template_not_found"
    #: Қолаб ҳаст, вале render нашуд (калиди контексти вайрон, қимати
    #: серияликунонинашаванда). ``details.template_code`` кодро мегӯяд.
    #: 422, на 500: сабаби маъмулӣ контексти НОДУРУСТИ даъваткунанда аст, на
    #: камбудии сервер.
    TEMPLATE_RENDER_FAILED = "template_render_failed"
    #: Қоидаи автоматизатсия ёфт нашуд.
    AUTOMATION_NOT_FOUND = "automation_not_found"
    #: Триггери дархостшуда дар каталоги рӯйдод нест ё ба ин қоида рост
    #: намеояд. ``details.known`` рӯйхати триггерҳои эътирофшударо мебарад —
    #: ҳамон қарордоди ``webhook_event_unknown``.
    AUTOMATION_INVALID_TRIGGER = "automation_invalid_trigger"

    # --- Phase 17: амалиёти платформа ва provider-и воқеии пардохт ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи Phase 9…14: блоки нав
    # ҳамеша ба ПОЁН илова мешавад ва анкери он айнан такрор мешавад — ҳам дар
    # ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``. Тестҳои contract-и мизоҷ
    # маҳз аз ҳамин ду анкер марзи блокро мебуранд.
    #
    # 【ЧАРО КОДҲОИ ҶУДО, НА `service_unavailable`/`conflict`-и УМУМӢ】
    # Ҳамаи чор ҳолат ба мизоҷ қарори ГУНОГУН медиҳанд, ва коди умумӣ он
    # қарорро нест мекунад:
    #   * provider дастрас нест → «баъдтар такрор кун», амал ҳанӯз имконпазир;
    #   * provider РАД кард → такрор бефоида, корбар бояд корти дигар диҳад;
    #   * пардохт баргардониданашаванда → тугмаро умуман нишон надеҳ;
    #   * асъор дастгирӣ намешавад → роҳи дигари пардохтро пешниҳод кун.
    # Бо `service_unavailable`-и умумӣ мизоҷ ҳар чорро якхела — «баъдтар кӯшиш
    # кун» — коркард мекард, ки барои се ҳолати охирин ДУРӮҒ аст.
    #: Provider-и пардохт ҷавоб надод ё хатои муваққатӣ дод.
    BILLING_PROVIDER_UNAVAILABLE = "billing_provider_unavailable"
    #: Provider амалро ОШКОРО рад кард (корт, лимит, қоидаи худи он).
    BILLING_PROVIDER_REJECTED = "billing_provider_rejected"
    #: Ҳолати пардохт баргардонидан (refund)-ро қабул намекунад.
    BILLING_PAYMENT_NOT_REFUNDABLE = "billing_payment_not_refundable"
    #: Асъори ҳисобнома аз ҷониби ин provider дастгирӣ намешавад.
    BILLING_PROVIDER_CURRENCY_UNSUPPORTED = "billing_provider_currency_unsupported"

    # --- Phase 17.5: риояи қонун ---
    # 【ЧАРО СЕ КОДИ ҶУДО БАРОИ АРХИВИ НОДАСТРАС】`not_ready`, `expired` ва
    # `failed` барои мизоҷ се ҚАРОРи гуногунанд: интизор шав, аз нав дархост
    # кун, ё ба дастгирӣ муроҷиат кун. Бо як коди умумӣ UI ҳар серо якхела
    # «хатои боргирӣ» нишон медод.
    #: Архиви содирот ҳанӯз тайёр нест (job дар `pending`/`processing`).
    COMPLIANCE_EXPORT_NOT_READY = "compliance_export_not_ready"
    #: Мӯҳлати архив гузашт — файл аллакай нест карда шудааст.
    COMPLIANCE_EXPORT_EXPIRED = "compliance_export_expired"
    #: Job-и содирот ноком шуд — файл вуҷуд надорад.
    COMPLIANCE_EXPORT_FAILED = "compliance_export_failed"
    #: Архив аз ҳадди андоза гузашт. Job ОШКОРО меафтад: содироти нопурра, ки
    #: худро пурра нишон медиҳад, аз хатои ошкор бадтар аст — корбар онро
    #: ҳамчун нусхаи комил нигоҳ медорад.
    COMPLIANCE_EXPORT_TOO_LARGE = "compliance_export_too_large"
    #: Барои ин ҳисоб аллакай дархости кушодаи несткунӣ ҳаст.
    COMPLIANCE_DELETION_EXISTS = "compliance_deletion_exists"
    #: Дархост дигар бекор карда намешавад (иҷро оғоз ёфт ё хотима).
    COMPLIANCE_DELETION_NOT_CANCELLABLE = "compliance_deletion_not_cancellable"
    #: Ягона аъзои фаъол — ба ҷои ҳисоби ХУД ҳисоби ШИРКАТ нест карда шавад.
    COMPLIANCE_LAST_MEMBER = "compliance_last_member"

    # --- W2-B: ҳимояи давраи ҳаёти файл ---
    # 【ЧАРО БЛОК ДАР ОХИР ВА БО АНКЕРИ ДАҚИҚ】Ҳамон қоидаи блокҳои болоӣ:
    # анкер айнан ҳам дар ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``.
    #
    # 【ЧАРО КОДИ ҶУДО, НА `conflict`-и УМУМӢ】Мизоҷ бояд фарқи «файл нест»
    # (``file_not_found``, 404) ва «файл ҳаст, вале ҳанӯз кор мекунад»-ро
    # бидонад: дар ҳолати дуюм роҳи ҳал ЯГОНА ва мушаххас аст — аввал пайванди
    # домениро бардор (расми муқова, замима), баъд файлро нест кун. Бо
    # `conflict`-и умумӣ UI ин дастурро дода наметавонист.
    #: Файл ҳанӯз аз ҷониби объекти домен истифода мешавад — аввал пайванд бардошта шавад.
    FILE_IN_USE = "file_in_use"

    # --- W2-C: дарвозаи пардохти давраи ҳаёти обуна ---
    # 【ЧАРО БЛОКИ НАВ, НА ИЛОВА БА `# --- Phase 11: saas platform ---`】
    # Анкери блоки Phase 11 марзи ҚАРОРДОДи мизоҷ аст: тести contract-и
    # `frontend/packages/api-client` (`saas/__tests__/contract.test.ts`) айнан
    # 12 коди он блокро бо рӯйхати САХТ муқоиса мекунад. Коди 13-ум дар он ҷо
    # ҳамон тестро мешикаст — бинобар ин блоки НАВ бо анкери ХУДаш меояд, ҳамон
    # қоидаи ҳамаи блокҳои болоӣ.
    #
    # 【ЧАРО ДУ КОДИ ҶУДО, НА ЯК `invalid_plan_change`-и УМУМӢ】Ҳарду ҳолат ба
    # корбар ду ҚАРОРи гуногун мегӯянд: якум «ҳисобномаро пардохт кун ва боз
    # кӯшиш кун», дуюм «ин тугма обунаи хомӯшшударо умуман барнамегардонад —
    # роҳи ягона пардохт аст». Бо як коди умумӣ UI ҳарду-ро «амал иҷозат дода
    # намешавад» нишон медод ва муштарӣ намедонист, ки чӣ кор кунад.
    #: Барқарорсозии обуна бо ҳисобномаи ПАРДОХТНАШУДА манъ аст. ``details``
    #: сохти ``{"count": N, "invoices": [...]}`` дорад.
    SUBSCRIPTION_UNPAID_INVOICES = "subscription_unpaid_invoices"
    #: Обунаи ``suspended`` танҳо бо пардохти ВОҚЕӢ зинда мешавад — даъвати
    #: мустақими ``reactivate`` онро барнамегардонад.
    SUBSCRIPTION_PAYMENT_REQUIRED = "subscription_payment_required"

    # --- W2-D: дарвозаи асъори пардохт ---
    # 【ЧАРО БЛОКИ НАВ БО АНКЕРИ ХУД】Ҳамон қоидаи ҳамаи блокҳои болоӣ: анкер
    # айнан ҳам дар ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS``, ҳам дар
    # ``exceptions``. Блоки Phase 11 марзи қарордоди мизоҷ аст ва иловаи коди
    # 13-ум дар он ҷо тести contract-и `frontend/packages/api-client`-ро
    # мешикаст.
    #
    # 【ЧАРО КОДИ ҶУДО, НА `validation_error`-и УМУМӢ】Номувофиқии асъор ХАТОИ
    # МАЙДОН нест: сохти дархост дуруст аст ва мизоҷ майдонро «ислоҳ карда»
    # наметавонад — пардохт бо асъори ДИГАР ба ин ҳисобнома умуман нафорад.
    # Оператор бояд онро аз хатои чопии оддӣ фарқ кунад, зеро роҳи ҳал дигар
    # аст: ҳисобномаи нав ба ҳамон асъор, на таҳрири варақа.
    #: Асъори пардохт ба асъори ҳисобнома баробар нест ё умуман дастгирӣ
    #: намешавад. ``details``: ``{"invoice_currency": ..., "payment_currency":
    #: ..., "supported": [...]}``.
    BILLING_CURRENCY_MISMATCH = "billing_currency_mismatch"

    # --- W2-E: ҳимояи сирр дар сабти идемпотентӣ ---
    # 【ЧАРО БЛОКИ НАВ БО АНКЕРИ ХУД】Ҳамон қоидаи ҳамаи блокҳои болоӣ: анкер
    # айнан ҳам дар ``ErrorCode``, ҳам дар ``DEFAULT_HTTP_STATUS`` такрор
    # мешавад ва блоки нав ҳамеша ба ПОЁН илова мешавад.
    #
    # 【ЧАРО КОДИ ҶУДО, НА `idempotency_in_progress`】Ин ҳолат КОМИЛАН дигар
    # аст: амал МУВАФФАҚ шудааст ва такрор кардани он лозим НЕСТ. Танҳо ҷавоб
    # такрор дода намешавад, зеро он сирри ЯКДАФЪАИНА дошт (калиди API, сирри
    # webhook, токени дастрасӣ). `idempotency_in_progress` ба мизоҷ мегӯяд
    # «интизор шав ва такрор фирист» — маҳз рафтори нодуруст: такрор ҳеҷ гоҳ
    # сирри аз даст рафтаро барнамегардонад ва мизоҷ дар ҳалқа мемонад.
    #: Дархост қаблан бо ҳамин ``Idempotency-Key`` муваффақ иҷро шудааст, вале
    #: ҷавоби он сирри якдафъаина дошт ва барои ҳамин нигоҳ дошта нашуд.
    #: ``details``: ``{"fields": [...]}`` — номи майдонҳои сиррӣ.
    IDEMPOTENCY_SECRET_NOT_REPLAYABLE = "idempotency_secret_not_replayable"


# Default HTTP status per code (used by AppError subclasses / handler fallback).
DEFAULT_HTTP_STATUS = {
    # --- Phase 5 ---
    ErrorCode.CONSTRUCTION_PROJECT_NOT_FOUND: 404,
    ErrorCode.WBS_NODE_NOT_FOUND: 404,
    ErrorCode.WBS_CYCLE_DETECTED: 422,
    ErrorCode.WBS_MOVE_INVALID: 422,
    ErrorCode.SCHEDULE_DATE_INVALID: 422,
    ErrorCode.DEPENDENCY_CYCLE_DETECTED: 422,
    ErrorCode.DEPENDENCY_CROSS_PROJECT: 422,
    ErrorCode.MILESTONE_TRANSITION_INVALID: 422,
    ErrorCode.TASK_TRANSITION_INVALID: 422,
    ErrorCode.TASK_BLOCKED_BY_DEPENDENCY: 422,
    ErrorCode.TASK_CHECKLIST_INCOMPLETE: 422,
    ErrorCode.TASK_STALE_VERSION: 409,
    ErrorCode.DAILY_REPORT_ALREADY_EXISTS: 409,
    ErrorCode.DAILY_REPORT_TRANSITION_INVALID: 422,
    ErrorCode.PROGRESS_MEASUREMENT_INVALID: 422,
    ErrorCode.PROGRESS_EXCEEDS_PLAN: 422,
    ErrorCode.INSPECTION_RESULT_INCOMPLETE: 422,
    ErrorCode.INSPECTION_CRITICAL_FAILURE: 422,
    ErrorCode.DEFECT_TRANSITION_INVALID: 422,
    ErrorCode.DEFECT_VERIFICATION_REQUIRED: 422,
    ErrorCode.DOCUMENT_REVISION_CONFLICT: 409,
    ErrorCode.DOCUMENT_NOT_APPROVED: 422,
    ErrorCode.CONSTRUCTION_WRONG_TENANT: 404,
    ErrorCode.CONSTRUCTION_LOCATION_INVALID: 422,
    # --- Phase 6 ---
    ErrorCode.SUPPLIER_NOT_FOUND: 404,
    ErrorCode.SUPPLIER_BLOCKED: 422,
    ErrorCode.SUPPLIER_DUPLICATE: 409,
    ErrorCode.MATERIAL_NOT_FOUND: 404,
    ErrorCode.MATERIAL_UNIT_INVALID: 422,
    ErrorCode.UNIT_CONVERSION_INVALID: 422,
    ErrorCode.WAREHOUSE_NOT_FOUND: 404,
    ErrorCode.WAREHOUSE_LOCATION_INVALID: 422,
    ErrorCode.STOCK_INSUFFICIENT: 422,
    ErrorCode.STOCK_NEGATIVE_NOT_ALLOWED: 422,
    ErrorCode.STOCK_MOVEMENT_ALREADY_POSTED: 409,
    ErrorCode.STOCK_MOVEMENT_REVERSAL_INVALID: 422,
    ErrorCode.STOCK_TRANSFER_INVALID: 422,
    ErrorCode.STOCK_COUNT_ALREADY_POSTED: 409,
    ErrorCode.PURCHASE_REQUEST_TRANSITION_INVALID: 422,
    ErrorCode.PURCHASE_REQUEST_APPROVAL_REQUIRED: 422,
    ErrorCode.RFQ_TRANSITION_INVALID: 422,
    ErrorCode.QUOTATION_INVALID: 422,
    ErrorCode.QUOTATION_AWARD_INVALID: 422,
    ErrorCode.PURCHASE_ORDER_TRANSITION_INVALID: 422,
    ErrorCode.PURCHASE_ORDER_TOTAL_MISMATCH: 422,
    ErrorCode.GOODS_RECEIPT_OVER_RECEIPT: 422,
    ErrorCode.GOODS_RECEIPT_ALREADY_POSTED: 409,
    ErrorCode.RECEIVING_INSPECTION_FAILED: 422,
    ErrorCode.MATERIAL_ISSUE_INSUFFICIENT_STOCK: 422,
    ErrorCode.MATERIAL_CONSUMPTION_EXCEEDS_ISSUED: 422,
    ErrorCode.MATERIAL_RETURN_INVALID: 422,
    ErrorCode.EQUIPMENT_NOT_AVAILABLE: 422,
    ErrorCode.EQUIPMENT_ALREADY_ASSIGNED: 409,
    ErrorCode.EQUIPMENT_MAINTENANCE_DUE: 422,
    ErrorCode.PROCUREMENT_WRONG_TENANT: 404,
    ErrorCode.WAREHOUSE_WRONG_TENANT: 404,
    # --- Phase 7 ---
    ErrorCode.FINANCE_WRONG_TENANT: 404,
    ErrorCode.COST_CODE_NOT_FOUND: 404,
    ErrorCode.COST_CODE_CYCLE: 422,
    ErrorCode.BUDGET_NOT_FOUND: 404,
    ErrorCode.BUDGET_ALREADY_APPROVED: 422,
    ErrorCode.BUDGET_VERSION_CONFLICT: 409,
    ErrorCode.BUDGET_TOTAL_INVALID: 422,
    ErrorCode.BUDGET_APPROVAL_REQUIRED: 422,
    ErrorCode.ESTIMATE_NOT_FOUND: 404,
    ErrorCode.ESTIMATE_VERSION_INVALID: 422,
    ErrorCode.CONTRACT_NOT_FOUND: 404,
    ErrorCode.CONTRACT_VALUE_INVALID: 422,
    ErrorCode.CONTRACT_LIMIT_EXCEEDED: 422,
    ErrorCode.COMMITMENT_DUPLICATE: 409,
    ErrorCode.COMMITMENT_INVALID: 422,
    ErrorCode.INVOICE_NOT_FOUND: 404,
    ErrorCode.INVOICE_DUPLICATE: 409,
    ErrorCode.INVOICE_TOTAL_INVALID: 422,
    ErrorCode.INVOICE_OVER_PO: 422,
    ErrorCode.INVOICE_MATCH_FAILED: 422,
    ErrorCode.INVOICE_ALREADY_PAID: 422,
    ErrorCode.PAYMENT_INVALID: 422,
    ErrorCode.PAYMENT_EXCEEDS_OUTSTANDING: 422,
    ErrorCode.PAYMENT_ALREADY_REVERSED: 422,
    ErrorCode.COST_ALLOCATION_INVALID: 422,
    ErrorCode.COST_DOUBLE_COUNT: 422,
    ErrorCode.COST_TRANSFER_INVALID: 422,
    ErrorCode.FORECAST_INVALID: 422,
    ErrorCode.CHANGE_ORDER_NOT_FOUND: 404,
    ErrorCode.CHANGE_ORDER_ALREADY_APPLIED: 409,
    ErrorCode.FINANCE_PERIOD_LOCKED: 422,
    # --- Phase 8 ---
    ErrorCode.WORKER_NOT_FOUND: 404,
    ErrorCode.WORKER_WRONG_TENANT: 404,
    ErrorCode.WORKER_NOT_ACTIVE: 422,
    ErrorCode.WORKER_ALREADY_TERMINATED: 422,
    ErrorCode.WORKER_NUMBER_CONFLICT: 409,
    ErrorCode.TRADE_NOT_FOUND: 404,
    ErrorCode.SKILL_NOT_FOUND: 404,
    ErrorCode.CERTIFICATION_EXPIRED: 422,
    ErrorCode.CERTIFICATION_REQUIRED: 422,
    ErrorCode.CERTIFICATION_INVALID: 422,
    ErrorCode.CONTRACTOR_NOT_FOUND: 404,
    ErrorCode.CONTRACTOR_BLOCKED: 422,
    ErrorCode.TEAM_NOT_FOUND: 404,
    ErrorCode.TEAM_MEMBER_DUPLICATE: 409,
    ErrorCode.ASSIGNMENT_INVALID: 422,
    ErrorCode.ASSIGNMENT_OVERLAP: 409,
    ErrorCode.ASSIGNMENT_CAPACITY_EXCEEDED: 422,
    ErrorCode.ASSIGNMENT_QUALIFICATION_MISSING: 422,
    ErrorCode.SHIFT_NOT_FOUND: 404,
    ErrorCode.SHIFT_OVERLAP: 409,
    ErrorCode.ATTENDANCE_ALREADY_CHECKED_IN: 409,
    ErrorCode.ATTENDANCE_NOT_CHECKED_IN: 422,
    ErrorCode.ATTENDANCE_ALREADY_CHECKED_OUT: 409,
    ErrorCode.ATTENDANCE_TIME_INVALID: 422,
    ErrorCode.TIMESHEET_NOT_FOUND: 404,
    ErrorCode.TIMESHEET_ALREADY_LOCKED: 422,
    ErrorCode.TIMESHEET_OVERLAP: 409,
    ErrorCode.OVERTIME_INVALID: 422,
    ErrorCode.LEAVE_OVERLAP: 409,
    ErrorCode.LEAVE_TRANSITION_INVALID: 422,
    ErrorCode.WORKER_DOCUMENT_EXPIRED: 422,
    ErrorCode.SITE_ACCESS_DENIED: 422,
    ErrorCode.VALIDATION_ERROR: 400,
    ErrorCode.PARSE_ERROR: 400,
    ErrorCode.AUTHENTICATION_REQUIRED: 401,
    ErrorCode.PERMISSION_DENIED: 403,
    ErrorCode.NOT_FOUND: 404,
    ErrorCode.METHOD_NOT_ALLOWED: 405,
    ErrorCode.NOT_ACCEPTABLE: 406,
    ErrorCode.CONFLICT: 409,
    ErrorCode.EXPECTED_VERSION_REQUIRED: 400,
    ErrorCode.INVALID_EXPECTED_VERSION: 400,
    ErrorCode.STALE_VERSION: 409,
    ErrorCode.UNSUPPORTED_MEDIA_TYPE: 415,
    ErrorCode.RATE_LIMITED: 429,
    ErrorCode.INTERNAL_ERROR: 500,
    ErrorCode.SERVICE_UNAVAILABLE: 503,
    ErrorCode.INVALID_CREDENTIALS: 401,
    ErrorCode.ACCOUNT_INACTIVE: 403,
    ErrorCode.COMPANY_REQUIRED: 400,
    ErrorCode.COMPANY_INACTIVE: 403,
    ErrorCode.MEMBERSHIP_REQUIRED: 403,
    ErrorCode.MEMBERSHIP_INACTIVE: 403,
    ErrorCode.SCOPE_DENIED: 403,
    ErrorCode.TENANT_MISMATCH: 403,
    ErrorCode.OTP_INVALID: 401,
    ErrorCode.OTP_EXPIRED: 401,
    ErrorCode.OTP_BLOCKED: 429,
    ErrorCode.OTP_RATE_LIMITED: 429,
    ErrorCode.MFA_REQUIRED: 401,
    ErrorCode.TOKEN_REFRESH_REUSE: 401,
    ErrorCode.INVITATION_INVALID: 400,
    ErrorCode.INVITATION_EXPIRED: 409,
    ErrorCode.INVITATION_ACCOUNT_EXISTS: 409,
    ErrorCode.IDEMPOTENCY_KEY_MISSING: 400,
    ErrorCode.IDEMPOTENCY_KEY_CONFLICT: 409,
    ErrorCode.IDEMPOTENCY_IN_PROGRESS: 409,
    ErrorCode.BUSINESS_RULE_VIOLATION: 422,
    ErrorCode.INVALID_STATE_TRANSITION: 409,
    ErrorCode.IMMUTABLE_RECORD: 409,
    ErrorCode.FILE_NOT_FOUND: 404,
    ErrorCode.FILE_ACCESS_DENIED: 403,
    ErrorCode.FILE_TOO_LARGE: 413,
    ErrorCode.FILE_TYPE_NOT_ALLOWED: 415,
    ErrorCode.PROJECT_NOT_FOUND: 404,
    ErrorCode.BUILDING_NOT_FOUND: 404,
    ErrorCode.HIERARCHY_MISMATCH: 400,
    ErrorCode.CROSS_TENANT_REFERENCE: 400,
    ErrorCode.DUPLICATE_UNIT: 409,
    ErrorCode.INVALID_STATUS_TRANSITION: 409,
    ErrorCode.INVALID_PRICE: 422,
    ErrorCode.DISCOUNT_OUT_OF_RANGE: 422,
    ErrorCode.BULK_LIMIT_EXCEEDED: 422,
    ErrorCode.IMPORT_INVALID_FILE: 400,
    ErrorCode.IMPORT_INVALID_HEADERS: 400,
    ErrorCode.IMPORT_NOT_READY: 409,
    ErrorCode.IMPORT_ALREADY_CONFIRMED: 409,
    ErrorCode.MEDIA_UPLOAD_INVALID: 400,
    # Контакти такрорӣ 409 аст, на 400: дархост худ дуруст аст, вале ҳолати
    # ҷории база (контакти мавҷуда бо ҳамон телефон/email) онро қабул
    # намекунад — клиент бояд ё контакти мавҷударо кушояд, ё `force` фиристад.
    ErrorCode.DUPLICATE_CONTACT: 409,
    ErrorCode.CONTACT_MERGE_CONFLICT: 409,
    # Гузаришҳои манъшуда 409-анд (дархост дуруст, вале ҳолати ҷорӣ онро қабул
    # намекунад), вале `missing_stage_requirements` 422 аст: дархост дуруст ва
    # гузариш иҷозатдодашуда мебуд, танҳо шартҳои бизнес ҳанӯз иҷро нашудаанд.
    ErrorCode.INVALID_LEAD_TRANSITION: 409,
    ErrorCode.LEAD_ALREADY_CONVERTED: 409,
    ErrorCode.INVALID_DEAL_STAGE_TRANSITION: 409,
    ErrorCode.MISSING_STAGE_REQUIREMENTS: 422,
    # Такрори таваҷҷуҳ 409 аст, на 400: худи дархост дуруст аст — танҳо ҳолати
    # ҷории база (сатри фаъоли мавҷуда) онро қабул намекунад ва клиент бояд ё
    # сатри мавҷударо кушояд, ё аввал онро рад кунад.
    ErrorCode.DUPLICATE_UNIT_INTEREST: 409,
    # Гузариши манъшуда ва бархӯрди ҷадвал 409-анд: дархост дуруст аст, вале
    # ҳолати ҷории сервер онро қабул намекунад. `note_not_current` бошад 400
    # аст — он хатои худи ДАРХОСТ аст: клиент ID-и сатри кӯҳнаро фиристодааст ва
    # бояд ба сатри ҷорӣ гузарад, на амалро такрор кунад.
    ErrorCode.INVALID_ACTIVITY_TRANSITION: 409,
    ErrorCode.ACTIVITY_SCHEDULE_CONFLICT: 409,
    ErrorCode.NOTE_NOT_CURRENT: 400,
    # Ҳамаи низоъҳои банд 409-анд: дархост дуруст аст, вале ҳолати ҷории
    # сервер онро қабул карда наметавонад — клиент бояд аз нав хонда, қарор
    # барорад. Танҳо мӯҳлати нодуруст 400 аст, зеро он хатои худи payload аст.
    ErrorCode.UNIT_NOT_AVAILABLE: 409,
    ErrorCode.UNIT_ALREADY_RESERVED: 409,
    ErrorCode.RESERVATION_EXPIRED: 409,
    ErrorCode.RESERVATION_CONFLICT: 409,
    ErrorCode.RESERVATION_NOT_ACTIVE: 409,
    ErrorCode.RESERVATION_ALREADY_CONFIRMED: 409,
    ErrorCode.INVALID_HOLD_DURATION: 400,
    # Вебсайти оммавӣ: ҳар се ҳолати «сайт дастнорас» ҚАСДАН 404-и якхелаанд —
    # сарҳади оммавӣ набояд ошкор кунад, ки ширкат вуҷуд дорад, вале боздошта
    # шудааст (маълумоти тиҷоратист). Танҳо коди дохили envelope фарқ мекунад,
    # то frontend-и худи мо саҳифаи мувофиқро нишон диҳад. `locale_not_supported`
    # бошад хатои худи ДАРХОСТ аст (параметри нодуруст) — 400.
    ErrorCode.TENANT_NOT_FOUND: 404,
    ErrorCode.SITE_NOT_PUBLISHED: 404,
    ErrorCode.COMPANY_SUSPENDED: 404,
    ErrorCode.LOCALE_NOT_SUPPORTED: 400,
    # Каталоги квартираҳо: хатои қимати филтр/тартиб хатои худи ДАРХОСТ аст —
    # 400. `page_out_of_range` бошад 404 аст (ҳамон семантикаи «саҳифа нест»-и
    # pagination-и DRF): такрори ҳамон дархост ҳеҷ гоҳ натиҷа намедиҳад, вале
    # худи каталог вуҷуд дорад. Ҳолати «нашр нашуд / tenant-и дигар / волидайн
    # нашр нашуд» ҲАР СЕ 404-и якхелаанд — сарҳади оммавӣ набояд фарқи
    # «мавҷуд нест» ва «мавҷуд аст, вале пинҳон» -ро ошкор кунад. Токени
    # пешнамоиш 401 медиҳад (ҳамон намунаи 4.2/4.4), санҷиши нашр ва bulk 422,
    # ва version-и кӯҳна 409.
    ErrorCode.APARTMENT_CATALOG_INVALID_FILTER: 400,
    ErrorCode.APARTMENT_CATALOG_INVALID_SORT: 400,
    ErrorCode.APARTMENT_CATALOG_PAGE_OUT_OF_RANGE: 404,
    ErrorCode.APARTMENT_NOT_PUBLIC: 404,
    ErrorCode.APARTMENT_WRONG_TENANT: 404,
    ErrorCode.APARTMENT_PARENT_NOT_PUBLIC: 404,
    ErrorCode.APARTMENT_PRICE_INVALID: 422,
    ErrorCode.APARTMENT_MEDIA_NOT_PUBLIC: 400,
    ErrorCode.APARTMENT_PREVIEW_INVALID: 401,
    ErrorCode.APARTMENT_PREVIEW_EXPIRED: 401,
    ErrorCode.APARTMENT_PUBLISH_VALIDATION_FAILED: 422,
    ErrorCode.APARTMENT_STALE_VERSION: 409,
    ErrorCode.APARTMENT_BULK_VALIDATION_FAILED: 422,
    # --- Phase 9: customer portal ---------------------------------------------
    # 【ЧАРО БЛОК ДАР ОХИР】Дар Phase 8 блоки нав дар МИЁНАИ ин луғат гузошта
    # шуд ва тести contract-и молия, ки ба тартиби анкерҳо такя мекард, шикаст.
    # Аз ин рӯ ҳар блоки нав аз ҳамин ҷо ба поён ИЛОВА мешавад ва анкерҳои
    # мавҷуда («Phase N → …») даст нахӯрда мемонанд.
    #
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 404 — «нест ё нодиданӣ». Барои муштарӣ ин ЯГОНА ҷавоби дуруст аст:
    #     сатри ширкати дигар набояд бо 403 мавҷудияти худро ошкор кунад.
    #   * 403 — «ҳаст, вале ту ҳаққи он надорӣ» — танҳо дар ҷойе, ки худи
    #     МУНОСИБАТ маълум аст (портал хомӯш, объекти муштарии ДИГАР, дарвозаи
    #     `member_type`).
    #   * 409 — дархост дуруст, вале ҳолати ҷории сатр онро қабул намекунад.
    #   * 422 — дархост дуруст ва ҳолат мувофиқ, вале қоидаи бизнес монеъ аст.
    #   * 410 — даъватнома вуҷуд дошт ва МӮҲЛАТАШ ГУЗАШТ (аз 400-и «нодуруст»
    #     фарқ мекунад, то UI паёми дурустро нишон диҳад).
    ErrorCode.CUSTOMER_NOT_FOUND: 404,
    ErrorCode.CUSTOMER_PORTAL_DISABLED: 403,
    ErrorCode.CUSTOMER_INVITATION_INVALID: 400,
    ErrorCode.CUSTOMER_INVITATION_EXPIRED: 410,
    ErrorCode.CUSTOMER_PROPERTY_NOT_FOUND: 404,
    ErrorCode.CUSTOMER_PROPERTY_ACCESS_DENIED: 403,
    ErrorCode.CUSTOMER_CONTRACT_NOT_FOUND: 404,
    ErrorCode.CUSTOMER_CONTRACT_NOT_AVAILABLE: 422,
    ErrorCode.INSTALLMENT_PLAN_NOT_FOUND: 404,
    ErrorCode.INSTALLMENT_SCHEDULE_INVALID: 422,
    ErrorCode.INSTALLMENT_ALREADY_PAID: 409,
    ErrorCode.INSTALLMENT_OVERPAYMENT: 422,
    ErrorCode.CUSTOMER_PAYMENT_NOT_FOUND: 404,
    ErrorCode.CUSTOMER_PAYMENT_INVALID: 422,
    ErrorCode.CUSTOMER_PAYMENT_ALREADY_REVERSED: 409,
    ErrorCode.PAYMENT_PROOF_INVALID: 422,
    ErrorCode.CUSTOMER_DOCUMENT_NOT_FOUND: 404,
    ErrorCode.CUSTOMER_REQUEST_NOT_FOUND: 404,
    ErrorCode.CUSTOMER_REQUEST_TRANSITION_INVALID: 422,
    ErrorCode.HANDOVER_NOT_READY: 422,
    ErrorCode.HANDOVER_NOT_FOUND: 404,
    ErrorCode.HANDOVER_TRANSITION_INVALID: 422,
    ErrorCode.WARRANTY_EXPIRED: 422,
    ErrorCode.WARRANTY_REQUEST_INVALID: 422,
    ErrorCode.CUSTOMER_WRONG_TENANT: 403,
    ErrorCode.CUSTOMER_STALE_VERSION: 409,
    ErrorCode.CUSTOMER_ACCESS_DENIED: 403,
    ErrorCode.CUSTOMER_ALREADY_ACTIVE: 409,
    ErrorCode.CUSTOMER_PLAN_NOT_EDITABLE: 422,
    ErrorCode.CUSTOMER_PROGRESS_NOT_PUBLISHED: 404,
    ErrorCode.CUSTOMER_HANDOVER_ALREADY_ACCEPTED: 409,
    ErrorCode.CUSTOMER_REQUEST_RATE_LIMITED: 429,
    # --- Phase 10: executive control center ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 404 — «нест ё нодиданӣ». Дар ин домен 404 боз як вазифа дорад: сатре,
    #     ки БЕРУН аз scope-и лоиҳаи корбар аст, набояд бо 403 мавҷудияти худро
    #     ошкор кунад. Барои ҳамин `executive_project_not_found` 404 аст, на
    #     403 — «лоиҳа ҳаст, вале ту онро надорӣ» худаш маълумоти тиҷоратист.
    #     Ҳамин мантиқ ба `executive_saved_view_not_found` (намуди хусусии каси
    #     дигар) татбиқ мешавад.
    #   * 403 — танҳо он ҷое, ки худи МУНОСИБАТ аллакай маълум аст: дарвозаи
    #     умумии Марказ (`executive_access_denied`) ва tenant-и бегона
    #     (`executive_wrong_tenant`).
    #   * 409 — дархост дуруст, вале ҳолати ҷории сатр онро қабул намекунад
    #     (version-и кӯҳна, огоҳии аллакай ҳалшуда).
    #   * 422 — дархост дуруст ва ҳолат мувофиқ, вале қоидаи бизнес монеъ аст.
    ErrorCode.EXECUTIVE_ACCESS_DENIED: 403,
    ErrorCode.EXECUTIVE_PROJECT_NOT_FOUND: 404,
    ErrorCode.EXECUTIVE_PORTFOLIO_NOT_FOUND: 404,
    ErrorCode.KPI_NOT_FOUND: 404,
    ErrorCode.KPI_TARGET_INVALID: 422,
    ErrorCode.PORTFOLIO_MEMBERSHIP_INVALID: 422,
    ErrorCode.RISK_NOT_FOUND: 404,
    ErrorCode.RISK_TRANSITION_INVALID: 422,
    ErrorCode.RISK_ASSESSMENT_INVALID: 422,
    ErrorCode.ALERT_NOT_FOUND: 404,
    ErrorCode.ALERT_TRANSITION_INVALID: 422,
    ErrorCode.ALERT_ALREADY_RESOLVED: 409,
    ErrorCode.EXECUTIVE_DATE_RANGE_INVALID: 422,
    ErrorCode.EXECUTIVE_WRONG_TENANT: 403,
    ErrorCode.EXECUTIVE_STALE_VERSION: 409,
    ErrorCode.EXECUTIVE_SNAPSHOT_NOT_FOUND: 404,
    ErrorCode.EXECUTIVE_SAVED_VIEW_NOT_FOUND: 404,
    # --- Phase 11: saas platform ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 403 — «дархост дуруст, ҳуҷҷат ҳаст, вале ҲУҚУҚ нест». Ҳамаи дарвозаҳои
    #     обуна маҳз ин ҷоянд: набудани имконият дар план, обунаи гузашта,
    #     trial-и хотимаёфта. Ин ҳолатҳо ба клиент бояд ОШКОР бошанд — вай
    #     саҳифаи upgrade-ро нишон медиҳад, на «ёфт нашуд».
    #   * 404 — «объект нест ё нодиданӣ»: плани ношинос/архившуда ва обунаи
    #     ширкати дигар. Обунаи tenant-и бегона ҲАМЕША 404 мегирад — 403 худ
    #     мавҷудияти ширкатро тасдиқ мекард.
    #   * 409 — дархост дуруст, вале ҳолати ҷории ҳисоб онро қабул намекунад:
    #     ҳадди план пур шуд, пасткунӣ бо истифодаи ҷорӣ мувофиқ нест, версияи
    #     кӯҳна. Ҳамаи ин се ҳолат бо амали КОРБАР ислоҳшавандаанд.
    #   * 422 — дархост дуруст ва ҳолат мувофиқ, вале қоидаи бизнес монеъ аст
    #     (гузариши нораво, метрикаи ношинос).
    ErrorCode.PLAN_NOT_FOUND: 404,
    ErrorCode.PLAN_LIMIT_REACHED: 409,
    ErrorCode.FEATURE_NOT_AVAILABLE: 403,
    ErrorCode.SUBSCRIPTION_REQUIRED: 403,
    ErrorCode.SUBSCRIPTION_EXPIRED: 403,
    ErrorCode.SUBSCRIPTION_NOT_FOUND: 404,
    ErrorCode.TRIAL_EXPIRED: 403,
    ErrorCode.INVALID_PLAN_CHANGE: 422,
    ErrorCode.DOWNGRADE_USAGE_EXCEEDED: 409,
    ErrorCode.USAGE_METRIC_UNKNOWN: 422,
    ErrorCode.SAAS_WRONG_TENANT: 403,
    ErrorCode.SAAS_STALE_VERSION: 409,
    # --- Phase 11.2–11.3: бақайдгирӣ ва онбординг ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 409 — ресурси НОМДОР банд аст (email, slug). Ин ҳолати ҳақиқии
    #     ихтилофи манбаъ аст, на хатои формат: клиент ҳамон форма бо қимати
    #     дигар мефиристад.
    #   * 422 — сохт дуруст, вале қоидаи бизнес монеъ аст: плани ғайриоммавӣ,
    #     қадами онбординг бе шарти воқеӣ.
    #   * 403 — «ҳуҷҷат ҳаст, вале ҳуқуқ ҳанӯз нест»: то тасдиқи email як
    #     ҳалқаи танг (даъвати дигарон) баста мемонад.
    #   * 400 vs 410 барои тасдиқи email ҚАСДАН ҶУДОянд: 400 «рамз нодуруст»
    #     (боз кӯшиш кунед), 410 «рамз буд, вале мурд» — UI бояд тугмаи
    #     «фиристодани такрорӣ»-ро нишон диҳад, на майдони вуруд.
    ErrorCode.SIGNUP_EMAIL_TAKEN: 409,
    ErrorCode.SIGNUP_SLUG_TAKEN: 409,
    ErrorCode.SIGNUP_PLAN_INVALID: 422,
    ErrorCode.EMAIL_VERIFICATION_REQUIRED: 403,
    ErrorCode.EMAIL_VERIFICATION_INVALID: 400,
    ErrorCode.EMAIL_VERIFICATION_EXPIRED: 410,
    ErrorCode.ONBOARDING_STEP_INVALID: 422,
    ErrorCode.ONBOARDING_ALREADY_COMPLETED: 409,
    # --- Phase 11.4–11.6: панели платформа (админи SaaS) ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 403 — дарвозаҳои дастрасии платформа ва маҳдудиятҳои сессияи
    #     дастгирӣ/impersonation. Онҳо бояд ОШКОР бошанд: панел ба оператор
    #     сабабро нишон медиҳад.
    #   * 401 — ТАНҲО барои сессияи impersonation-и мӯҳлаташ гузашта: он
    #     эътимодномаи алоҳида аст ва аз нав гирифта мешавад, бинобар ин
    #     семантикаи «аз нав аутентификатсия кун»-ро мегирад.
    #   * 409 — ҳолати ҷории ширкат амалро қабул намекунад (аллакай боздошта /
    #     боздошта нашуда).
    #   * 422 — қоидаи бизнес: нақши нодуруст, сабаби ҳатмии набуда.
    ErrorCode.PLATFORM_ACCESS_DENIED: 403,
    ErrorCode.PLATFORM_ROLE_INVALID: 422,
    ErrorCode.PLATFORM_MFA_REQUIRED: 403,
    ErrorCode.COMPANY_SUSPENSION_REASON_REQUIRED: 422,
    ErrorCode.COMPANY_ALREADY_SUSPENDED: 409,
    ErrorCode.COMPANY_NOT_SUSPENDED: 409,
    ErrorCode.IMPERSONATION_NOT_ALLOWED: 403,
    ErrorCode.IMPERSONATION_SESSION_EXPIRED: 401,
    ErrorCode.IMPERSONATION_READ_ONLY: 403,
    ErrorCode.SUPPORT_SESSION_RESTRICTED: 403,
    # --- Phase 11.7–11.10: биллинги ПЛАТФОРМА ва давраи ҳаёти обуна ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 404 — ҳисобномаи ширкати БЕГОНА. Маҳз 404, на 403: 403 худ мавҷудияти
    #     ҳисобномаро тасдиқ мекард ва рақами он пайдарпайи ГЛОБАЛӢ аст, яъне
    #     ҳаҷми муомилоти платформаро ошкор мекард.
    #   * 409 — ҳолати ҷории ҳисоб амалро қабул намекунад: ҳисобномаи
    #     пардохтшуда тағйирнопазир аст, пардохти такрории webhook аллакай
    #     коркард шудааст. Ҳарду бо дархости ДУРУСТ рух медиҳанд.
    #   * 422 — қоидаи бизнес: профил нест, ҳисобнома дар ҳолати нопардохтшаванда,
    #     provider-и ношинос, TTL-и нораво.
    #   * 400 — ТАНҲО имзои webhook. Он на қоидаи бизнес, балки ХУДИ дархост
    #     нодуруст аст: фиристанда исбот карда натавонист, ки ӯ provider аст.
    #     Ҳеҷ тафсилот ба ҷавоб намеравад (ниг. `billing_providers`).
    ErrorCode.BILLING_PROFILE_REQUIRED: 422,
    ErrorCode.BILLING_INVOICE_NOT_FOUND: 404,
    ErrorCode.BILLING_INVOICE_ALREADY_PAID: 409,
    ErrorCode.BILLING_INVOICE_NOT_PAYABLE: 422,
    ErrorCode.BILLING_PAYMENT_ALREADY_PROCESSED: 409,
    ErrorCode.BILLING_PAYMENT_PROVIDER_UNKNOWN: 422,
    ErrorCode.BILLING_WEBHOOK_SIGNATURE_INVALID: 400,
    ErrorCode.SUPPORT_SESSION_REASON_REQUIRED: 422,
    ErrorCode.SUPPORT_SESSION_TTL_INVALID: 422,
    # --- Phase 11.18/11.32: идораи планҳо ва аналитикаи истифода ---
    # Ҳарду 422-анд ва на 400: шакли дархост дуруст аст, вале мазмуни он ба
    # реестри КОД рост намеояд — ниг. шарҳи ҳамин ду код дар ``ErrorCode``.
    ErrorCode.PLAN_FEATURE_UNKNOWN: 422,
    ErrorCode.USAGE_WINDOW_INVALID: 422,
    # --- Phase 12: интегратсияҳо ва API ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 401 — эътимоднома ХУДАШ қабул нашуд: калид нест, бекор шуд ё мӯҳлаташ
    #     гузашт. Ҳар се ҳолат ба мизоҷ мегӯянд «калиди дигар гир», на «ҳуқуқ
    #     нест». Се коди ҶУДО лозиманд: интегратсияи мошинӣ бояд битавонад
    #     ротатсияи худкорро (revoked/expired) аз хатои танзимот (invalid) фарқ
    #     кунад — бо як коди умумӣ ҳар ду ба «дубора кӯшиш кун»-и бефоида
    #     мерасиданд.
    #   * 403 — калид зинда аст, вале доира намерасад (``api_scope_denied``) ё
    #     объект ба ширкати дигар тааллуқ дорад. ДИҚҚАТ: дар САРҲАДИ БЕРУНӢ
    #     объекти tenant-и бегона ҳамеша ҳамчун 404 намоён мешавад
    #     (``TenantScopedViewSetMixin``); ``integration_wrong_tenant`` танҳо
    #     барои қабати сервис/дохилист, ки мавҷудияти объект аллакай маълум аст.
    #   * 404 — объект нест ё нодиданӣ.
    #   * 409 — версияи кӯҳна.
    #   * 422 — сохт дуруст, вале мазмун ба реестри КОД рост намеояд
    #     (scope-и ношинос) ё ҳолати интегратсия амалро қабул намекунад.
    #   * 429 — ҳадди ФУРӮХТАШУДАи плани ширкат пур шуд. Ин аз
    #     ``rate_limited``-и умумӣ (сатили лаҳзавии throttle) ҶУДОСТ: он ҷо
    #     «як дақиқа сабр кун» аст, ин ҷо «то моҳи оянда ё то upgrade» —
    #     ду рафтори тамоман гуногуни мизоҷ.
    ErrorCode.API_KEY_NOT_FOUND: 404,
    ErrorCode.API_KEY_INVALID: 401,
    ErrorCode.API_KEY_EXPIRED: 401,
    ErrorCode.API_KEY_REVOKED: 401,
    ErrorCode.API_SCOPE_DENIED: 403,
    ErrorCode.API_SCOPE_UNKNOWN: 422,
    ErrorCode.API_RATE_LIMIT_EXCEEDED: 429,
    ErrorCode.INTEGRATION_NOT_FOUND: 404,
    ErrorCode.INTEGRATION_DISABLED: 422,
    ErrorCode.INTEGRATION_WRONG_TENANT: 403,
    ErrorCode.INTEGRATION_STALE_VERSION: 409,
    #   * 422 барои ``webhook_url_forbidden`` — дарвозаи SSRF. Ин на хатои
    #     ШАКЛ аст (URL комилан дуруст парс мешавад), балки рад кардани ҲАДАФ.
    #   * 500 барои ``webhook_secret_rotation_failed`` — ягона коди 5xx-и ин
    #     блок ва қасдан: он ҳолати нодурусти МО-ро ифода мекунад
    #     (``WEBHOOK_ENCRYPTION_KEY``), на дархости нодурусти мизоҷ. Бо 422
    #     мизоҷ беохир дархостро «ислоҳ» мекард ва ҳеҷ гоҳ ба дастгирӣ
    #     муроҷиат намекард.
    ErrorCode.WEBHOOK_NOT_FOUND: 404,
    ErrorCode.WEBHOOK_URL_FORBIDDEN: 422,
    ErrorCode.WEBHOOK_EVENT_UNKNOWN: 422,
    ErrorCode.WEBHOOK_DISABLED: 422,
    ErrorCode.WEBHOOK_DELIVERY_NOT_FOUND: 404,
    ErrorCode.WEBHOOK_REPLAY_NOT_ALLOWED: 422,
    ErrorCode.WEBHOOK_SECRET_ROTATION_FAILED: 500,
    # --- Phase 13: маркази ҳуҷҷат ва тасдиқ ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 403 — ҳуқуқ намерасад. Ду ҳолат: иҷозати ВОҚЕИИ навъи ҳуҷҷат нест
    #     (``document_access_denied``) ё ҷудокунии вазифаҳо худтасдиқкуниро
    #     манъ мекунад (``approval_self_decision``). Ҳарду «ҳуқуқ»-анд, на
    #     «дархости нодуруст», бинобар ин 422 нестанд.
    #     ДИҚҚАТ: дар РӮЙХАТи федератсияшуда сатри навъи иҷозатнадошта умуман
    #     ФИЛТР мешавад (ҳеҷ 403 намеояд) — ниг. ``apps/documents/registry.py``;
    #     ``document_access_denied`` танҳо дар дархости ЯКТОГӢ маъно дорад, ки
    #     мизоҷ навъро ошкоро номбар кардааст.
    #   * 404 — сатр нест ё ба ширкати дигар тааллуқ дорад (сарҳади tenant
    #     мавҷудиятро ошкор намекунад).
    #   * 409 — индекс аз ҳақиқат ақиб мондааст. Ин на 404 аст: сатр ҲАСТ ва
    #     ҷавоби дуруст «reindex», на «нест». Бо 404 мизоҷ сатрро аз рӯйхати
    #     худ мепартофт ва камбудии индекс хомӯш мемонд.
    #   * 422 — сохт дуруст, вале мазмун ба реестри КОД ё ба ҳолати занҷир
    #     рост намеояд (навъи ношинос, делегатсияи нораво, ҳалқа, қадами
    #     ғайри-``pending``).
    ErrorCode.DOCUMENT_KIND_UNKNOWN: 422,
    ErrorCode.DOCUMENT_NOT_FOUND: 404,
    ErrorCode.DOCUMENT_ACCESS_DENIED: 403,
    ErrorCode.DOCUMENT_INDEX_STALE: 409,
    ErrorCode.APPROVAL_DELEGATION_INVALID: 422,
    ErrorCode.APPROVAL_DELEGATION_CYCLE: 422,
    ErrorCode.APPROVAL_NOT_PENDING: 422,
    ErrorCode.APPROVAL_SELF_DECISION: 403,
    # --- Phase 14: маркази иртибот ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 403 — маҳдудияти ҲУҚУҚ, ки мизоҷ бо таҳрири бадан ислоҳ карда
    #     наметавонад. Ягона ҳолат — набудани розигии гиранда: он на хатои
    #     дархост аст ва на ҳолати гузаранда, балки ҚАРОРи худи гиранда.
    #   * 404 — сатр нест ё ба ширкати дигар тааллуқ дорад (сарҳади tenant
    #     мавҷудиятро ошкор намекунад).
    #   * 422 — сохт дуруст, вале мазмун ба реестри КОД (қолаб, триггер,
    #     канал) ё ба ҳолати ҷории система/гиранда рост намеояд.
    #
    # 【ЧАРО ДАР ИН БЛОК ҲЕҶ 429 НЕСТ, ГАРЧАНДЕ ДУ КОД БА «ҲАД» МОНАНДАНД】
    # ``message_bulk_limit_exceeded`` ва ``message_quiet_hours`` ҳарду 422-анд.
    # 429 дар қарордоди мо маънои ЯГОНА дорад: «сатили throttle-и ШУМО пур
    # шуд, каме сабр кунед» — ва мизоҷ (аз ҷумла скрипти интегратсия) маҳз бо
    # ҳамин фаҳмиш такрор мекунад. Ҳарду коди боло бошанд бо такрор ҲЕҶ ГОҲ
    # ҳал намешаванд: партияи 5000-нафара пас аз як дақиқа ҳам аз ҳад берун
    # мемонад, ва соатҳои хомӯшии гиранда ба фиристанда умуман тааллуқ
    # надоранд. Омехта кардани онҳо бо 429 скриптҳоро ба ҳалқаи беохири
    # такрор мебурд. Ҳадди ВОҚЕИИ throttle кодҳои худро дорад
    # (``rate_limited``, ``api_rate_limit_exceeded``).
    ErrorCode.MESSAGE_NOT_FOUND: 404,
    ErrorCode.MESSAGE_CHANNEL_UNAVAILABLE: 422,
    ErrorCode.MESSAGE_CONSENT_REQUIRED: 403,
    ErrorCode.MESSAGE_QUIET_HOURS: 422,
    ErrorCode.MESSAGE_BULK_LIMIT_EXCEEDED: 422,
    ErrorCode.TEMPLATE_NOT_FOUND: 404,
    ErrorCode.TEMPLATE_RENDER_FAILED: 422,
    ErrorCode.AUTOMATION_NOT_FOUND: 404,
    ErrorCode.AUTOMATION_INVALID_TRIGGER: 422,
    # --- Phase 17: амалиёти платформа ва provider-и воқеии пардохт ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 503 — ягона ҳолати «баъдтар такрор кун». Provider хомӯш аст ё timeout
    #     дод; худи дархост дуруст буд ва такрор маъно дорад.
    #   * 409 — provider ОШКОРО рад кард. Такрори ҳамон дархост боз ҳамон
    #     ҷавобро медиҳад, пас 503 дурӯғ мебуд: корбар бояд чизе иваз кунад.
    #   * 422 — сохти дархост дуруст, вале ҲОЛАТ ё МАЗМУН амалро намегузорад:
    #     пардохти аллакай баргардонидашуда, асъори ношиноси provider. Ҳамон
    #     мантиқи `billing_invoice_not_payable`.
    #
    # Ҳеҷ тафсилоти provider (коди хато, паём, ID-и дохилӣ) ба ҷавоб намеравад —
    # ҳамон қоидаи `billing_providers`: сирр ва сохтори берунӣ ошкор намешавад.
    ErrorCode.BILLING_PROVIDER_UNAVAILABLE: 503,
    ErrorCode.BILLING_PROVIDER_REJECTED: 409,
    ErrorCode.BILLING_PAYMENT_NOT_REFUNDABLE: 422,
    ErrorCode.BILLING_PROVIDER_CURRENCY_UNSUPPORTED: 422,
    # --- Phase 17.5: риояи қонун ---
    # 【МАНТИҚИ СТАТУСҲО】
    #   * 409 — ҳолати ҷорӣ амалро қабул намекунад ва он метавонад ИВАЗ шавад:
    #     архив ҳанӯз сохта мешавад, дархости кушода аллакай ҳаст, дархост ба
    #     иҷро гузашт. Мизоҷ баъдтар такрор карда метавонад.
    #   * 410 — ягона ҳолати БЕБОЗГАШТ: файл нест карда шудааст ва ҳеҷ такрор
    #     онро барнамегардонад. Маҳз 410, на 404: сатри job ҳанӯз ҳаст ва мизоҷ
    #     бояд «буд ва рафт»-ро аз «ҳеҷ гоҳ набуд» фарқ кунад.
    #   * 422 — сохти дархост дуруст, вале натиҷа аз ҳадди сиёсат гузашт.
    ErrorCode.COMPLIANCE_EXPORT_NOT_READY: 409,
    ErrorCode.COMPLIANCE_EXPORT_EXPIRED: 410,
    ErrorCode.COMPLIANCE_EXPORT_FAILED: 409,
    ErrorCode.COMPLIANCE_EXPORT_TOO_LARGE: 422,
    ErrorCode.COMPLIANCE_DELETION_EXISTS: 409,
    ErrorCode.COMPLIANCE_DELETION_NOT_CANCELLABLE: 409,
    ErrorCode.COMPLIANCE_LAST_MEMBER: 409,
    # --- W2-B: ҳимояи давраи ҳаёти файл ---
    # 【МАНТИҚИ СТАТУС】409, на 422: дархост дуруст аст ва ҲОЛАТ метавонад
    # ИВАЗ шавад — ҳамин ки корбар пайванди домениро бардорад, ҳамон дархост
    # муваффақ мешавад. Ҳамон мантиқи `compliance_export_not_ready`.
    ErrorCode.FILE_IN_USE: 409,
    # --- W2-C: дарвозаи пардохти давраи ҳаёти обуна ---
    # 【МАНТИҚИ СТАТУСҲО】Ҳарду 409, на 422: дархост дуруст аст ва ҲОЛАТ
    # метавонад ИВАЗ шавад — ҳамин ки муштарӣ ҳисобномаро пардохт кунад, ҳамон
    # дархост (ё худи пардохт) обунаро зинда мекунад. 422 «қоидаи абадӣ»-ро
    # мефаҳмонд ва UI тугмаро умуман пинҳон мекард.
    ErrorCode.SUBSCRIPTION_UNPAID_INVOICES: 409,
    ErrorCode.SUBSCRIPTION_PAYMENT_REQUIRED: 409,
    # --- W2-D: дарвозаи асъори пардохт ---
    # 【МАНТИҚИ СТАТУС】422, на 409: ҳолати сатр дуруст аст ва интизорӣ ҳеҷ
    # чизро иваз намекунад — МАЗМУНи дархост (асъор) ба ҳуҷҷат нафорад. Ҳамон
    # мантиқи `billing_provider_currency_unsupported`.
    ErrorCode.BILLING_CURRENCY_MISMATCH: 422,
    # --- W2-E: ҳимояи сирр дар сабти идемпотентӣ ---
    # 【МАНТИҚИ СТАТУС】409, на 200 бо бадани холӣ: 200 ба мизоҷ мегуфт «ин
    # ҷавоби ту», дар ҳоле ки майдони сирр гум аст — ва мизоҷ бо сатри холӣ
    # кор мекард, гӯё калид воқеан холӣ бошад. 409 ошкоро мегӯяд, ки амал
    # иҷро шуд, вале ҷавоб такрорнашаванда аст.
    ErrorCode.IDEMPOTENCY_SECRET_NOT_REPLAYABLE: 409,
}
