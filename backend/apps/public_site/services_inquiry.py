"""Қабули дархостҳои оммавӣ ва васли онҳо ба CRM (Phase 4.9).

Ин модул сарҳади байни меҳмони БЕНОМ ва CRM-и Phase 3 аст. Ду вазифаи он:

1. вуруди беэътимодро ба сатри тозаи ``PublicInquiry`` /
   ``PublicReservationRequest`` табдил додан;
2. аз он занҷири CRM сохтан: ``CRMContact`` → ``Lead`` → ``UnitInterest`` →
   ``CRMActivity`` — ҳама дар ЯК транзаксия ва бо audit.

**Чаро сервиси системавӣ, на bypass-и иҷозат.** Меҳмон корбар нест ва ҳеҷ
membership надорад, бинобар ин ҳеҷ ``has_permission`` вуҷуд надорад, ки онро
«гузарондан» лозим бошад. Ба ҷои он ҳамаи қоидаҳои доменӣ (дубликати контакт,
изолятсияи tenant, сиёсати ҳолати объект) МАҲЗ ҳамон хидматҳои CRM иҷро
мекунанд, ки dashboard истифода мебарад: ``services_contacts.create_contact``,
``services_interests.create_interest``, ``services_activities.create_activity``.
Ҳеҷ ҷо ``force=True`` дода намешавад ва ҳеҷ ҷо санҷиш хомӯш карда намешавад —
``actor=None`` ва ``source=system`` танҳо маънои «ин сатр аз ҷараёни системавӣ
омад»-ро доранд, на «ин сатр аз санҷиш озод аст».

**Изолятсияи tenant.** Ҳар объекти истинодшуда (лоиҳа, квартира) ТАНҲО аз
доираи оммавии ҲАМОН ширкат аз рӯи ``public_slug`` ҳал мешавад. ID-и хом ҳеҷ
гоҳ қабул намешавад: бе ин, меҳмон бо тахмини UUID метавонист ба объекти
ширкати дигар истинод созад.

**Ҳеҷ маълумоти ҳассос дар ҷавоб.** Агар квартира аллакай фурӯхта ё банд
бошад, дархост ҳамоно қабул мешавад ва ҳамон паёми муваффақият бармегардад.
Гуфтани «ин квартира банд аст» ба меҳмони беном ҳолати воқеии инвентарро
ошкор мекунад — ҳамон маълумоте, ки каталог қасдан пинҳон карда метавонад
(``show_status=False``).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.crm import services_activities, services_contacts, services_interests
from apps.crm.models import (
    ActivityType,
    CRMContact,
    CRMHistorySource,
    Lead,
    LeadSource,
)
from apps.public_site import antispam
from apps.public_site.models_inquiry import (
    PublicInquiry,
    PublicRequestKind,
    PublicRequestLanguage,
    PublicRequestNumberSequence,
    PublicRequestStatus,
    PublicReservationRequest,
)

log = logging.getLogger("buildhub.public_inquiry")

#: Коди луғати ``LeadSource`` барои ҳама чизе, ки аз сайти оммавӣ меояд.
WEBSITE_SOURCE_CODE = "website"

#: Ҳолатҳое, ки аз онҳо гузаштан мумкин аст. ``converted`` ва ``rejected``
#: ТЕРМИНАЛӢ ҳастанд: дархости табдилёфта банди воқеӣ дорад ва «баргардонидан»-и
#: он ҳолати ду объектро аз ҳам ҷудо мекард.
REQUEST_TRANSITIONS: dict[str, frozenset[str]] = {
    PublicRequestStatus.NEW: frozenset(
        {PublicRequestStatus.REVIEWED, PublicRequestStatus.CONVERTED, PublicRequestStatus.REJECTED}
    ),
    PublicRequestStatus.REVIEWED: frozenset(
        {PublicRequestStatus.CONVERTED, PublicRequestStatus.REJECTED}
    ),
    PublicRequestStatus.CONVERTED: frozenset(),
    PublicRequestStatus.REJECTED: frozenset(),
}


@dataclass(frozen=True)
class SubmissionResult:
    """Натиҷаи қабули форма — маҳз он чи ба меҳмон бармегардад.

    ``record`` метавонад ``None`` бошад: ҳамин ҳолат вақте рӯй медиҳад, ки дом
    (honeypot) пур шудааст. Дар он ҳолат ``reference`` низ ``None`` аст — рақами
    сохта ҳеҷ гоҳ бармегардад, вагарна корбари воқеӣ (масалан бо васлкунаки
    браузер, ки майдони пинҳонро пур кард) бовар мекард, ки паёми ӯ расид.

    ``created`` фарқи «сатри нав» ва «ҳамон сатри пештара» (идемпотентӣ)-ро
    нишон медиҳад ва дар view ба 201/200 табдил меёбад.
    """

    record: Any
    created: bool
    reference: str | None
    silent: bool = False


# --- Ҳисобкунаки рақами истинод ----------------------------------------------
#: Префикси рақами истинод барои ҳар навъ. Луғат БЕ fallback истифода мешавад:
#: агар навъи нав илова шаваду ин ҷо фаромӯш гардад, ``KeyError`` ошкоро
#: мебарояд ва рақами «беном» ба муштарӣ намеравад.
_PREFIX: dict[str, str] = {
    PublicRequestKind.INQUIRY.value: "INQ",
    PublicRequestKind.RESERVATION.value: "REQ",
}


def next_reference(company, *, kind: str, now=None) -> str:
    """Рақами навбатии истинод: ``INQ-2026-000001`` / ``REQ-2026-000001``.

    Ҳамон намунаи ``reservations.next_reservation_number``: сатри ҳисобкунак бо
    ``SELECT ... FOR UPDATE`` қулф мешавад, бинобар ин ду форма ҳеҷ гоҳ як
    рақамро намегиранд.
    """
    moment = now or timezone.now()
    year = moment.year
    with transaction.atomic():
        PublicRequestNumberSequence.objects.get_or_create(company=company, kind=kind, year=year)
        sequence = PublicRequestNumberSequence.objects.select_for_update().get(
            company=company, kind=kind, year=year
        )
        sequence.last_number += 1
        sequence.save(update_fields=["last_number", "updated_at"])
        return f"{_PREFIX[kind]}-{year}-{sequence.last_number:06d}"


# --- Ҳалли объектҳои истинодшуда ---------------------------------------------
def _resolve_unit(company, slug: str, *, required: bool):
    """Квартираро аз ``public_slug``-и НАШРШУДА дар доираи ҳамон tenant меёбад.

    Манбаъ ҳамон ``published_queryset``-и каталог аст, бинобар ин объекте, ки
    дар каталог намебарояд (нашрнашуда, волидайни нашрнашуда, ширкати дигар),
    ин ҷо низ вуҷуд надорад. Ҳамаи нокомиҳо ЯК хатои 404 медиҳанд — фарқи
    «нест» ва «аз они ширкати дигар» худаш маълумот медод.
    """
    from apps.properties import public_catalog

    normalized = (slug or "").strip().lower()
    if not normalized:
        if required:
            raise err.ValidationError(
                "Квартира зикр нашудааст.",
                details={"field": "apartment", "reason": "apartment_required"},
            )
        return None

    profile = (
        public_catalog.published_queryset(company)
        .select_related("unit")
        .filter(public_slug__iexact=normalized)
        .first()
    )
    if profile is None:
        if required:
            raise err.NotFound(
                "Квартира ёфт нашуд.",
                code=ErrorCode.APARTMENT_NOT_PUBLIC,
                details={"field": "apartment", "reason": "apartment_not_public"},
            )
        # Барои муроҷиати оддӣ истиноди номаълум ХОМӮШОНА партофта мешавад:
        # ҳаволаи кӯҳна ё slug-и иваз шуда набояд паёми муштариро гум кунад.
        return None
    return profile.unit


def _resolve_project(company, slug: str):
    """Лоиҳаро аз ``public_slug``-и нашршуда меёбад (ихтиёрӣ)."""
    from apps.projects.models import ProjectPublicProfile

    normalized = (slug or "").strip().lower()
    if not normalized:
        return None
    profile = (
        ProjectPublicProfile.objects.for_company(company)
        .select_related("project")
        .filter(public_slug__iexact=normalized, publication_status="published")
        .first()
    )
    if profile is None:
        return None
    project = profile.project
    if project.deleted_at is not None or not project.is_active:
        return None
    return project


# --- Луғатҳои CRM -------------------------------------------------------------
def resolve_website_source(company) -> LeadSource:
    """``LeadSource``-и ``website`` барои ин ширкат.

    Тартиб: сатри ФАЪОЛИ ширкат → сатри ФАЪОЛИ глобалӣ → сохтани сатри ширкат.
    Сохтан ``get_or_create`` аст ва бинобар ин идемпотент: ду форма дар як
    лаҳза ду луғат намесозанд.
    """
    own = LeadSource.objects.filter(
        company=company, code=WEBSITE_SOURCE_CODE, is_active=True
    ).first()
    if own is not None:
        return own
    shared = LeadSource.objects.filter(
        company__isnull=True, code=WEBSITE_SOURCE_CODE, is_active=True
    ).first()
    if shared is not None:
        return shared
    source, _created = LeadSource.objects.get_or_create(
        company=company,
        code=WEBSITE_SOURCE_CODE,
        defaults={
            "name": "Вебсайт",
            "source_type": LeadSource.SourceType.WEBSITE,
            "is_active": True,
        },
    )
    return source


def resolve_message_activity_type(company) -> ActivityType:
    """``ActivityType``-и ``message`` — навъи фаъолияти «паёми вуруда»."""
    code = ActivityType.Code.MESSAGE
    own = ActivityType.objects.filter(company=company, code=code, is_active=True).first()
    if own is not None:
        return own
    shared = ActivityType.objects.filter(company__isnull=True, code=code, is_active=True).first()
    if shared is not None:
        return shared
    activity_type, _created = ActivityType.objects.get_or_create(
        company=company,
        code=code,
        defaults={"name": "Паём", "is_active": True},
    )
    return activity_type


# --- Контакт ------------------------------------------------------------------
def resolve_contact(
    company,
    *,
    full_name: str,
    phone: str,
    email: str,
    language: str,
    marketing_consent: bool,
    now,
) -> tuple[CRMContact, bool]:
    """Контакти мавҷударо меёбад ё нав месозад. ``(contact, created)``.

    Ҷустуҷӯ бо ``services_contacts.find_duplicates`` меравад — ҳамон функсияе,
    ки dashboard истифода мебарад, бинобар ин рақами «+992 44 …» аз сайт ва
    «0 44 …» аз дафтар як контакт мешаванд.

    **Контакти мавҷуда ҲЕҶ ГОҲ таҳрир намешавад.** Меҳмони беном танҳо бояд
    рақами телефонро донад, то формаро пур кунад; агар форма контактро
    навсозӣ мекард, ҳар кас метавонист email ё номи муштарии VIP-ро иваз
    кунад. Маълумоти нав дар худи ``PublicInquiry`` ва дар ``Lead`` мемонад ва
    менеҷер қарор мекунад, ки онро ба контакт кӯчонад ё не.
    """
    existing = (
        services_contacts.find_duplicates(company, phone=phone, email=email)
        .order_by("created_at", "id")
        .first()
    )
    if existing is not None:
        return existing, False

    data = {
        "contact_type": CRMContact.ContactType.PERSON,
        "display_name": full_name,
        "primary_phone": phone,
        "email": email,
        "preferred_language": language,
        "personal_data_consent": True,
        "marketing_consent": bool(marketing_consent),
        "consent_source": "public_site",
        "consent_at": now,
    }
    try:
        contact = services_contacts.create_contact(company=company, data=data, actor=None)
    except err.DuplicateContact:
        # Мусобиқа: контакт маҳз байни ҷустуҷӯ ва INSERT сохта шуд.
        raced = (
            services_contacts.find_duplicates(company, phone=phone, email=email)
            .order_by("created_at", "id")
            .first()
        )
        if raced is None:
            raise
        return raced, False
    return contact, True


# --- Занҷири CRM --------------------------------------------------------------
def _lead_title(*, reference: str, unit, project) -> str:
    """Сарлавҳаи lead — бе PII (ном ва телефон дар худи контакт ҳастанд)."""
    if unit is not None:
        return f"{reference}: {unit.number}"
    if project is not None:
        return f"{reference}: {project.name}"
    return reference


def _create_lead(
    *,
    company,
    contact,
    reference: str,
    source_page: str,
    campaign_reference: str,
    unit,
    project,
    financing_type: str | None = None,
) -> Lead:
    """``Lead``-и нав дар ҳолати ``new`` бо манбаи ``website``.

    ``Lead`` мустақим сохта мешавад, на тавассути хидмат: ``services_leads``
    танҳо ГУЗАРИШҲО-ро идора мекунад (``change_status``, ``convert``), сохтан
    дар қабати serializer-и dashboard аст ва он ба корбари воридшуда вобаста
    аст. Ҳамаи қоидаҳои муҳими сохтан ин ҷо такрор шудаанд: tenant, манбаъ,
    ҳолати оғоз ва бидуни ``assigned_to`` (таъинот кори менеҷер аст).
    """
    preferred_project = project
    if preferred_project is None and unit is not None:
        preferred_project = unit.project

    values: dict[str, Any] = {
        "company": company,
        "contact": contact,
        "title": _lead_title(reference=reference, unit=unit, project=project),
        "source": resolve_website_source(company),
        "source_detail": source_page[:255],
        "campaign_reference": campaign_reference[:128],
        "status": Lead.Status.NEW,
        "temperature": Lead.Temperature.WARM,
        "preferred_project": preferred_project,
    }
    if financing_type:
        values["financing_type"] = financing_type
    if unit is not None:
        values["preferred_unit_type"] = unit.unit_type
        values["preferred_rooms_min"] = unit.rooms
        values["preferred_rooms_max"] = unit.rooms
        values["currency"] = unit.currency
    return Lead.objects.create(**values)


def _create_interest(*, company, contact, lead, unit, reference: str):
    """``UnitInterest`` барои квартираи зикршуда (``None`` агар нашавад).

    Хидмати CRM барои объекти ``sold``/``archived`` хато мепартояд — ва ин
    дуруст аст. Вале дар сарҳади оммавӣ он хато набояд БА БЕРУН барояд: ҷавоби
    «наметавонам, зеро ин квартира фурӯхта шудааст» ҳолати воқеии инвентарро
    ошкор мекунад. Бинобар ин хато дар ҳамин ҷо гирифта мешавад, дархост ва
    lead ҳамоно сохта мешаванд, ва менеҷер вазъро дар CRM мебинад.

    ``opportunity`` қасдан ``None`` аст: deal аз муроҷиати вебсайт худ ба худ
    таваллуд намешавад — он қарори менеҷер аст (Phase 3, ``convert_lead``).
    """
    try:
        interest, _warnings = services_interests.create_interest(
            company=company,
            contact=contact,
            unit=unit,
            lead=lead,
            actor=None,
            note=reference,
            source=CRMHistorySource.SYSTEM,
        )
    except err.AppError as exc:
        log.info(
            "public_inquiry_interest_skipped",
            extra={
                "event": "public_inquiry_interest_skipped",
                "reference": reference,
                "code": exc.code,
            },
        )
        return None
    return interest


def _create_activity(*, company, contact, lead, subject: str, description: str):
    """Фаъолияти дохилӣ — ҳамин ҷо «огоҳии дохилӣ»-и қарордод аст.

    Фаъолият дар ҳолати ``planned`` ва БЕ ``assigned_to`` сохта мешавад:
    таъиноти масъул қоидаи бизнесии ширкат аст ва набояд аз шакли форма
    вобаста бошад. Он дар рӯйхати «таъиннашуда»-и CRM пайдо мешавад.
    """
    return services_activities.create_activity(
        company=company,
        activity_type=resolve_message_activity_type(company),
        contact=contact,
        lead=lead,
        subject=subject[:255],
        description=description,
        source=CRMHistorySource.SYSTEM,
        actor=None,
    )


# --- Идемпотентӣ --------------------------------------------------------------
def _find_existing(model, *, company, idempotency_key: str, fingerprint: str, now):
    """Сатри пештараи ҳамон форма (агар бошад).

    Ду роҳ:

    1. **Калиди ошкорои клиент** — ҳамеша, бе тиреза. Клиент ошкоро гуфт, ки ин
       ҳамон дархост аст, ва ҷавоби якхела бояд ҳамеша баргардад.
    2. **Нақши мазмун** — танҳо дар тирезаи кӯтоҳ (пешфарз 15 дақиқа). Бе тиреза
       корбар пас аз як ҳафта ҳамон саволро дода наметавонист.
    """
    queryset = model.objects.for_company(company)
    if idempotency_key:
        row = queryset.filter(idempotency_key=idempotency_key).first()
        if row is not None:
            return row
    if fingerprint:
        since = now - timedelta(seconds=antispam.dedupe_seconds())
        return queryset.filter(fingerprint=fingerprint, created_at__gte=since).first()
    return None


# --- Тозакунии вуруд ----------------------------------------------------------
@dataclass(frozen=True)
class _CommonInput:
    full_name: str
    phone: str
    phone_display: str
    email: str
    language: str
    message: str
    source_page: str
    source_locale: str
    campaign_reference: str
    marketing_consent: bool
    idempotency_key: str


def _clean_common(payload: dict[str, Any], *, locale: str) -> _CommonInput:
    """Ҳамаи майдонҳои муштаракро тоза ва тасдиқ мекунад.

    Тартиб муҳим аст: ризоият АВВАЛ санҷида мешавад. Бе он ҳатто нигоҳ доштани
    рақами телефон дар хотираи раванд ғайриқонунист.
    """
    antispam.validate_consent(payload.get("consent"))
    phone, phone_display = antispam.validate_phone(payload.get("phone"))
    language = str(payload.get("preferred_language") or locale or "").strip().lower()
    if language not in PublicRequestLanguage.values:
        language = PublicRequestLanguage.TG
    return _CommonInput(
        full_name=antispam.validate_name(payload.get("full_name")),
        phone=phone,
        phone_display=phone_display,
        email=antispam.validate_email(payload.get("email")),
        language=language,
        message=antispam.validate_message(payload.get("message")),
        source_page=antispam.clean_source_page(payload.get("source_page")),
        source_locale=locale if locale in PublicRequestLanguage.values else "",
        campaign_reference=antispam.clean_text(payload.get("campaign"), limit=128),
        marketing_consent=payload.get("marketing_consent") is True,
        idempotency_key=antispam.normalize_idempotency_key(payload.get("idempotency_key")),
    )


def _audit_submission(record, *, action: str, company, request) -> None:
    """Сатри audit БЕ ягон PII.

    Ном, телефон, email ва матни паём ба audit намеафтанд: сатри audit дар
    ҳисобот, export ва log-и мутамарказ пайдо мешавад ва он ҷо доираи
    хонандагон аз худи CRM фарохтар аст. Барои таҳқиқ ``reference`` ва
    ``ip_hash`` кофист — ҳарду ба сатри худи дархост мебаранд.
    """
    audit.record(
        action,
        company=company,
        actor=None,
        entity_type=record._meta.model_name,
        entity_id=record.pk,
        entity_label=record.reference,
        new_values={
            "reference": record.reference,
            "status": record.status,
            "has_email": bool(record.email),
            "has_message": bool(record.message),
            "source_page": record.source_page,
            "ip_hash": record.ip_hash,
            "contact_created": record.contact_id is not None,
            "lead_id": str(record.lead_id) if record.lead_id else None,
        },
        category="public_site",
        source="public_site",
        request=request,
    )


# --- A) Муроҷиати оммавӣ ------------------------------------------------------
def submit_inquiry(
    *, company, site, locale: str, payload: dict[str, Any], request=None
) -> SubmissionResult:
    """Формаи муроҷиатро қабул мекунад ва занҷири CRM-ро месозад."""
    if antispam.is_honeypot_filled(payload):
        return _silent_drop(company, request=request, kind=PublicRequestKind.INQUIRY)

    data = _clean_common(payload, locale=locale)
    now = timezone.now()
    ip = antispam.client_ip(request)
    antispam.enforce_rate_limits(company=company, ip=ip, phone=data.phone)

    unit = _resolve_unit(company, str(payload.get("apartment") or ""), required=False)
    project = _resolve_project(company, str(payload.get("project") or ""))
    if project is None and unit is not None:
        project = unit.project

    topic = str(payload.get("topic") or "").strip().lower()
    if topic not in PublicInquiry.Topic.values:
        # Мавзӯъ аз контекст бармеояд — ин фолбэки маънодор аст, на пешфарзи
        # тасодуфӣ: форма дар саҳифаи квартира ҳамеша «квартира» аст.
        topic = (
            PublicInquiry.Topic.APARTMENT
            if unit is not None
            else PublicInquiry.Topic.PROJECT
            if project is not None
            else PublicInquiry.Topic.GENERAL
        )

    fingerprint = antispam.fingerprint(
        company=company,
        kind=PublicRequestKind.INQUIRY,
        phone=data.phone,
        email=data.email,
        message=data.message,
        target=str(unit.pk) if unit is not None else str(project.pk) if project else topic,
    )
    existing = _find_existing(
        PublicInquiry,
        company=company,
        idempotency_key=data.idempotency_key,
        fingerprint=fingerprint,
        now=now,
    )
    if existing is not None:
        return SubmissionResult(record=existing, created=False, reference=existing.reference)

    with transaction.atomic():
        reference = next_reference(company, kind=PublicRequestKind.INQUIRY, now=now)
        try:
            inquiry = PublicInquiry.objects.create(
                company=company,
                reference=reference,
                status=PublicRequestStatus.NEW,
                topic=topic,
                project=project,
                unit=unit,
                full_name=data.full_name,
                phone=data.phone,
                phone_display=data.phone_display,
                email=data.email,
                preferred_language=data.language,
                message=data.message,
                source_page=data.source_page,
                source_locale=data.source_locale,
                campaign_reference=data.campaign_reference,
                consent_given=True,
                consent_at=now,
                consent_source="public_site.inquiry",
                marketing_consent=data.marketing_consent,
                ip_hash=antispam.hash_value(ip, salt="ip"),
                user_agent=antispam.user_agent(request),
                fingerprint=fingerprint,
                idempotency_key=data.idempotency_key,
            )
        except IntegrityError:
            # Ду дархости ҳамзамон бо ҳамон калиди идемпотентӣ: constraint
            # дуюмашро рад мекард ва корбар 500 медид. Ҷавоби дуруст — ҳамон
            # сатри аввал.
            duplicate = _find_existing(
                PublicInquiry,
                company=company,
                idempotency_key=data.idempotency_key,
                fingerprint=fingerprint,
                now=now,
            )
            if duplicate is None:
                raise
            return SubmissionResult(record=duplicate, created=False, reference=duplicate.reference)

        _attach_crm(
            inquiry,
            company=company,
            unit=unit,
            project=project,
            subject=f"{reference} — муроҷиат аз сайт",
        )
        _audit_submission(
            inquiry, action="public_site.inquiry.created", company=company, request=request
        )

    return SubmissionResult(record=inquiry, created=True, reference=inquiry.reference)


# --- B) Дархости банд ---------------------------------------------------------
def submit_reservation_request(
    *, company, site, locale: str, payload: dict[str, Any], request=None
) -> SubmissionResult:
    """Дархости банди квартираро қабул мекунад.

    Ин ҷо ҲЕҶ банд сохта намешавад ва ҳолати квартира тағйир намеёбад — ниг.
    docstring-и модул ва ``PublicReservationRequest``.
    """
    if antispam.is_honeypot_filled(payload):
        return _silent_drop(company, request=request, kind=PublicRequestKind.RESERVATION)

    data = _clean_common(payload, locale=locale)
    now = timezone.now()
    ip = antispam.client_ip(request)
    antispam.enforce_rate_limits(company=company, ip=ip, phone=data.phone)

    unit = _resolve_unit(company, str(payload.get("apartment") or ""), required=True)

    financing = str(payload.get("financing_type") or "").strip().lower()
    if financing not in PublicReservationRequest.FinancingType.values:
        financing = PublicReservationRequest.FinancingType.UNKNOWN
    contact_time = str(payload.get("preferred_contact_time") or "").strip().lower()
    if contact_time not in PublicReservationRequest.ContactTime.values:
        contact_time = PublicReservationRequest.ContactTime.ANY

    fingerprint = antispam.fingerprint(
        company=company,
        kind=PublicRequestKind.RESERVATION,
        phone=data.phone,
        email=data.email,
        message=data.message,
        target=str(unit.pk),
    )
    existing = _find_existing(
        PublicReservationRequest,
        company=company,
        idempotency_key=data.idempotency_key,
        fingerprint=fingerprint,
        now=now,
    )
    if existing is not None:
        return SubmissionResult(record=existing, created=False, reference=existing.reference)

    with transaction.atomic():
        reference = next_reference(company, kind=PublicRequestKind.RESERVATION, now=now)
        try:
            record = PublicReservationRequest.objects.create(
                company=company,
                reference=reference,
                status=PublicRequestStatus.NEW,
                unit=unit,
                financing_type=financing,
                preferred_contact_time=contact_time,
                full_name=data.full_name,
                phone=data.phone,
                phone_display=data.phone_display,
                email=data.email,
                preferred_language=data.language,
                message=data.message,
                source_page=data.source_page,
                source_locale=data.source_locale,
                campaign_reference=data.campaign_reference,
                consent_given=True,
                consent_at=now,
                consent_source="public_site.reservation_request",
                marketing_consent=data.marketing_consent,
                ip_hash=antispam.hash_value(ip, salt="ip"),
                user_agent=antispam.user_agent(request),
                fingerprint=fingerprint,
                idempotency_key=data.idempotency_key,
            )
        except IntegrityError:
            duplicate = _find_existing(
                PublicReservationRequest,
                company=company,
                idempotency_key=data.idempotency_key,
                fingerprint=fingerprint,
                now=now,
            )
            if duplicate is None:
                raise
            return SubmissionResult(record=duplicate, created=False, reference=duplicate.reference)

        _attach_crm(
            record,
            company=company,
            unit=unit,
            project=unit.project,
            subject=f"{reference} — дархости банд аз сайт",
            financing_type=financing,
        )
        _audit_submission(
            record,
            action="public_site.reservation_request.created",
            company=company,
            request=request,
        )

    return SubmissionResult(record=record, created=True, reference=record.reference)


def _attach_crm(
    record,
    *,
    company,
    unit,
    project,
    subject: str,
    financing_type: str | None = None,
) -> None:
    """Занҷири CRM-ро месозад ва ба сатри дархост мепайвандад.

    Тартиб муҳим аст: контакт → lead → таваҷҷуҳ → фаъолият. Ҳар қадами баъдӣ
    ба қадами пеш истинод дорад, ва ҳама дар ҳамон транзаксияи дархостанд:
    агар яке аз онҳо ноком шавад, ҳеҷ сатри «нимкора» намемонад.
    """
    contact, _created = resolve_contact(
        company,
        full_name=record.full_name,
        phone=record.phone,
        email=record.email,
        language=record.preferred_language,
        marketing_consent=record.marketing_consent,
        now=record.consent_at,
    )
    lead = _create_lead(
        company=company,
        contact=contact,
        reference=record.reference,
        source_page=record.source_page,
        campaign_reference=record.campaign_reference,
        unit=unit,
        project=project,
        financing_type=financing_type,
    )
    interest = (
        _create_interest(
            company=company,
            contact=contact,
            lead=lead,
            unit=unit,
            reference=record.reference,
        )
        if unit is not None
        else None
    )
    activity = _create_activity(
        company=company,
        contact=contact,
        lead=lead,
        subject=subject,
        description=record.message,
    )

    record.contact = contact
    record.lead = lead
    record.unit_interest = interest
    record.activity = activity
    record.save(update_fields=["contact", "lead", "unit_interest", "activity", "updated_at"])


def _silent_drop(company, *, request, kind: str) -> SubmissionResult:
    """Дархости боти эҳтимолӣ: ҳеҷ сатр, ҳеҷ рақам, ҳеҷ PII дар log."""
    log.warning(
        "public_inquiry_honeypot",
        extra={
            "event": "public_inquiry_honeypot",
            "kind": kind,
            "company_id": str(getattr(company, "pk", "")),
            "ip_hash": antispam.hash_value(antispam.client_ip(request), salt="ip"),
        },
    )
    return SubmissionResult(record=None, created=False, reference=None, silent=True)


# --- C) Гузаришҳои ҳолат (қабати дохилӣ) --------------------------------------
def _guard_transition(record, to_status: str) -> None:
    allowed = REQUEST_TRANSITIONS.get(record.status, frozenset())
    if to_status not in allowed:
        raise err.AppError(
            "Ин гузариши ҳолат иҷозат нест.",
            code=ErrorCode.INVALID_STATE_TRANSITION,
            details={
                "from": record.status,
                "to": to_status,
                "allowed": sorted(allowed),
            },
        )


def _set_status(record, *, to_status: str, actor, request=None, **fields: Any) -> Any:
    """Гузариши ҳолати дархост бо матритса ва audit.

    Ҳамаи гузаришҳо аз ҳамин як функсия мегузаранд, бинобар ин ягон роҳи
    «ором» иваз кардани ҳолат вуҷуд надорад ва ҳар тағйир сатри audit дорад.
    """
    _guard_transition(record, to_status)
    before = record.status
    record.status = to_status
    record.processed_at = timezone.now()
    record.processed_by = actor
    for key, value in fields.items():
        setattr(record, key, value)
    record.bump_version()
    record.save(
        update_fields=[
            "status",
            "processed_at",
            "processed_by",
            "row_version",
            "updated_at",
            *fields.keys(),
        ]
    )
    audit.record(
        f"public_site.{record._meta.model_name}.status_changed",
        company=record.company,
        actor=actor,
        entity_type=record._meta.model_name,
        entity_id=record.pk,
        entity_label=record.reference,
        old_values={"status": before},
        new_values={"status": to_status},
        category="public_site",
        request=request,
    )
    return record


def mark_reviewed(record, *, actor, internal_note: str = "", request=None):
    """Менеҷер дархостро дид ва кор карда истодааст."""
    return _set_status(
        record,
        to_status=PublicRequestStatus.REVIEWED,
        actor=actor,
        request=request,
        internal_note=(internal_note or record.internal_note)[:512],
    )


def reject_request(record, *, actor, reason: str, request=None):
    """Дархост рад шуд. Сабаб ҲАТМИСТ — ҳолати терминалӣ бе шарҳ намемонад."""
    text = (reason or "").strip()
    if not text:
        raise err.ValidationError(
            "Сабаби рад ҳатмист.",
            details={"field": "reason", "reason": "reason_required"},
        )
    return _set_status(
        record,
        to_status=PublicRequestStatus.REJECTED,
        actor=actor,
        request=request,
        rejection_reason=text[:255],
    )


def convert_reservation_request(
    record: PublicReservationRequest,
    *,
    actor,
    expected_unit_version: int,
    duration_hours: Any = None,
    assigned_to=None,
    membership=None,
    request=None,
) -> PublicReservationRequest:
    """Тасдиқи менеҷер: аз дархост банди ВОҚЕИИ дохилӣ сохта мешавад.

    Банд тавассути ``reservations.services.create_hold`` сохта мешавад — ҳамон
    хидмате, ки dashboard истифода мебарад. Пас ҳамаи қоидаҳо (қулфи объект,
    ``expected_unit_version``, матритсаи ҳолат, таърих, audit) бетағйир амал
    мекунанд ва сайти оммавӣ ҳеҷ роҳи мустақим ба инвентар надорад.

    ``actor`` ҳатмист: банд ҳамеша соҳиби инсонӣ дорад.
    """
    from apps.reservations import services as reservation_services

    if actor is None:
        raise err.ValidationError(
            "Тасдиқ бе корбар имконнопазир аст.",
            details={"field": "actor", "reason": "actor_required"},
        )
    _guard_transition(record, PublicRequestStatus.CONVERTED)
    if record.contact_id is None:
        raise err.ValidationError(
            "Дархост контакти CRM надорад.",
            details={"field": "contact", "reason": "contact_required"},
        )

    with transaction.atomic():
        reservation = reservation_services.create_hold(
            company=record.company,
            unit=record.unit,
            contact=record.contact,
            actor=actor,
            expected_unit_version=expected_unit_version,
            lead=record.lead,
            duration_hours=duration_hours,
            comment=record.message[:512],
            internal_note=record.reference,
            assigned_to=assigned_to,
            membership=membership,
            request=request,
        )
        return _set_status(
            record,
            to_status=PublicRequestStatus.CONVERTED,
            actor=actor,
            request=request,
            reservation_id=reservation.pk,
        )
