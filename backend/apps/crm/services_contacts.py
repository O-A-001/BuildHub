"""Қабати service-и контактҳои CRM: дубликат, муттаҳидсозӣ, бойгонӣ.

Ин модул се масъулияти ҷудогона дорад:

1. **Ошкор ва пешгирии дубликат.** Ҳама вуруд аввал нормализатсия мешавад
   (``apps.crm.normalizers``), баъд аз рӯи майдони НОРМАЛИЗАТСИЯшуда ҷустуҷӯ
   мешавад. Дубликат ба таври пешфарз хатои 409 медиҳад; онро танҳо соҳиби
   иҷозати мувофиқ бо ``force=True`` убур карда метавонад.
2. **Муттаҳидсозии контактҳо (merge).** Амали хатарнок ва бебозгашт барои
   корбар, бинобар ин: ҳарду сатр қулф мешаванд, ҳамаи пайвандҳо кӯчонида
   мешаванд, манбаъ soft-archive мешавад (ҲЕҶ ГОҲ delete), ва ҳамааш дар як
   transaction иҷро мешавад — ё пурра, ё тамоман не.
3. **Бойгонӣ/барқарорсозӣ** бо ``expected_version``-и ҳатмӣ.

**Маълумоти ҳассос.** ``document_reference``, ``primary_phone``, ``email`` ва
``notes`` ҳеҷ гоҳ ба таври хом ба журнали аудит намераванд — ``mask_contact``
онҳоро пеш аз сабт ниқоб мекунад. Журнали аудит одатан ба доираи васеътари
корбарон дастрас аст, бинобар ин ниқобкунӣ маҳз дар ҳамин ҷо, дар манбаъ,
иҷро мешавад, на дар қабати намоиш.

**Таърих.** Барои контакт модели таърихи append-only вуҷуд надорад (бар хилофи
``Lead``/``Opportunity``, ки ҳолат иваз мекунанд) — сатри таърихи тағйирот
маҳз ``audit.record`` аст. Ҳар mutation-и ин модул онро ҳатман менависад.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import Q, QuerySet
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from .models import (
    ContactEmail,
    ContactPhone,
    CRMActivity,
    CRMContact,
    CRMNote,
    Lead,
    Opportunity,
    PropertyShowing,
    UnitInterest,
)
from .normalizers import build_display_name, normalize_email, normalize_phone

#: Slug-и entity барои ``lock_and_check`` ва аудит.
ENTITY = "crm_contact"

#: Иҷозате, ки сохтани контакти БОШУУРОНА такрориро иҷозат медиҳад. Маҳз
#: ``merge`` интихоб шудааст: касе, ки ҳуқуқи баъдтар муттаҳид кардани ду
#: сабтро дорад, метавонад бо масъулият сабти дуюмро низ созад. Агенти оддӣ
#: ин ҳуқуқро надорад — вагарна «force» ба тугмаи ҳаррӯза табдил меёфт.
FORCE_DUPLICATE_PERMISSION = "crm_contact.merge"

#: Майдонҳои ҳассос — на дар аудит ва на дар рӯйхат ба таври хом намераванд.
SENSITIVE_FIELDS: tuple[str, ...] = ("document_reference", "primary_phone", "email", "notes")

#: Майдонҳое, ки ҳангоми merge аз рӯи ``field_choices`` интихоб мешаванд.
MERGEABLE_FIELDS: tuple[str, ...] = (
    "contact_type",
    "first_name",
    "last_name",
    "middle_name",
    "organization_name",
    "tax_id",
    "registration_number",
    "primary_phone",
    "secondary_phone",
    "email",
    "preferred_language",
    "country",
    "region",
    "city",
    "district",
    "address",
    "birth_date",
    "gender",
    "document_reference",
    "notes",
    "marketing_consent",
    "personal_data_consent",
    "consent_source",
    "consent_at",
    "is_vip",
    "is_blacklisted",
    "blacklist_reason",
    "assigned_to",
)

#: Майдонҳои FK дар ``MERGEABLE_FIELDS`` — бо ``*_id`` кор мекунем, то ҳар
#: интихоб як SELECT-и иловагӣ насозад.
_FK_MERGE_FIELDS: frozenset[str] = frozenset({"assigned_to"})

#: Майдонҳои дар сатҳи база ЯГОНА (partial unique index). Ҳангоми merge онҳо
#: НУСХА карда намешаванд, балки КӮЧОНИДА мешаванд: аввал дар манбаъ холӣ
#: мешаванд, баъд дар ҳадаф гузошта мешаванд — вагарна ду сатри зинда бо як
#: қимат мемонанд ва база ``IntegrityError`` медиҳад.
_UNIQUE_CONTACT_FIELDS: tuple[str, ...] = ("primary_phone", "email")


# --- Ниқобкунии маълумоти ҳассос --------------------------------------------
def mask_phone(value: str | None) -> str:
    """Рақамро ниқоб мекунад, вале коди кишвар ва 4 рақами охирро мемонад.

    Оператор бояд битавонад «ҳамон рақам-мӣ?»-ро тасдиқ кунад ва дар айни ҳол
    рақами пурраро нусхабардорӣ карда натавонад. Мисол::

        mask_phone("992446006161") == "+992•••••6161"
    """
    digits = (value or "").strip()
    if not digits:
        return ""
    if len(digits) <= 6:
        # Рақами кӯтоҳ (дохилӣ) — танҳо ду рақами охир мемонад.
        return "•" * max(len(digits) - 2, 1) + digits[-2:]
    head, tail = digits[:3], digits[-4:]
    return f"+{head}{'•' * (len(digits) - 7)}{tail}"


def mask_email(value: str | None) -> str:
    """Email-ро ниқоб мекунад: ҳарфи аввали local + домен пурра.

    Домен ниқоб намешавад — он маълумоти шахсӣ нест ва барои фарқ кардани ду
    контакт («@gmail» ё «@corp») зарур аст.
    """
    text = (value or "").strip()
    if not text:
        return ""
    local, _, domain = text.partition("@")
    if not domain:
        return "•••"
    return f"{local[:1]}•••@{domain}" if local else f"•••@{domain}"


def mask_text(value: str | None, *, keep: int = 4) -> str:
    """Матни ҳассосро ниқоб мекунад ва танҳо ``keep`` аломати охирро мемонад."""
    text = (value or "").strip()
    if not text:
        return ""
    if len(text) <= keep:
        return "•" * len(text)
    return "•••" + text[-keep:]


def mask_contact_value(field: str, value: Any) -> Any:
    """Як майдонро мувофиқи навъи ҳассосии он ниқоб мекунад."""
    if field == "primary_phone":
        return mask_phone(value)
    if field == "email":
        return mask_email(value)
    if field == "document_reference":
        return mask_text(value)
    if field == "notes":
        # Матни ёддошт метавонад ҳама чизро дар бар гирад — танҳо мавҷудияти
        # он ошкор мешавад, на мазмунаш.
        return "•••" if (value or "").strip() else ""
    return value


def mask_contact(values: dict[str, Any] | None) -> dict[str, Any] | None:
    """Ҳамаи майдонҳои ҳассоси dict-ро ниқоб мекунад (барои аудит)."""
    if values is None:
        return None
    return {
        key: (mask_contact_value(key, value) if key in SENSITIVE_FIELDS else value)
        for key, value in values.items()
    }


def contact_snapshot(contact: CRMContact) -> dict[str, Any]:
    """Аксбардории ниқобшудаи контакт барои old/new-и аудит."""
    return (
        mask_contact(
            {
                "id": str(contact.pk),
                "contact_type": contact.contact_type,
                "display_name": contact.display_name,
                "organization_name": contact.organization_name,
                "primary_phone": contact.primary_phone,
                "secondary_phone": contact.secondary_phone,
                "email": contact.email,
                "document_reference": contact.document_reference,
                "notes": contact.notes,
                "city": contact.city,
                "assigned_to": str(contact.assigned_to_id) if contact.assigned_to_id else None,
                "is_vip": contact.is_vip,
                "is_blacklisted": contact.is_blacklisted,
                "is_active": contact.is_active,
                "archived_at": contact.archived_at.isoformat() if contact.archived_at else None,
                "row_version": contact.row_version,
            }
        )
        or {}
    )


# --- Ошкор кардани дубликат ---------------------------------------------------
def find_duplicates(
    company,
    *,
    phone: str | None = None,
    email: str | None = None,
    exclude_pk: Any = None,
) -> QuerySet[CRMContact]:
    """Контактҳои эҳтимолан такрориро аз рӯи майдони НОРМАЛИЗАТСИЯшуда меёбад.

    Ҷустуҷӯ аз constraint-и база ФАРОХТАР аст ва ин қасдан аст: база танҳо
    ``primary_phone``-и контактро ягона нигоҳ медорад, вале ҳамон рақам
    метавонад ҳамчун телефони дуюм ё ҳамчун сатри ``ContactPhone`` дар
    контакти дигар нишаста бошад. Барои оператор ин ҳам ҳамон дубликат аст.
    """
    phone_normalized = normalize_phone(phone)
    email_normalized = normalize_email(email)

    condition = Q()
    if phone_normalized:
        condition |= (
            Q(primary_phone=phone_normalized)
            | Q(secondary_phone=phone_normalized)
            | Q(phones__phone_normalized=phone_normalized, phones__deleted_at__isnull=True)
        )
    if email_normalized:
        condition |= Q(email=email_normalized) | Q(
            emails__email_normalized=email_normalized, emails__deleted_at__isnull=True
        )
    if not condition:
        return CRMContact.objects.none()

    queryset = CRMContact.objects.for_company(company).filter(condition).distinct()
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset


def _match_reasons(contact: CRMContact, *, phone: str, email: str) -> list[str]:
    """Аз рӯи кадом майдон ин контакт такрорӣ ҳисоб шуд (барои ``details``)."""
    reasons: list[str] = []
    if (phone and (contact.primary_phone == phone or contact.secondary_phone == phone)) or (
        phone and contact.phones.filter(phone_normalized=phone).exists()
    ):
        reasons.append("phone")
    if (email and contact.email == email) or (
        email and contact.emails.filter(email_normalized=email).exists()
    ):
        reasons.append("email")
    return reasons


def assert_no_duplicate(
    company,
    *,
    phone: str | None = None,
    email: str | None = None,
    exclude_pk: Any = None,
    force: bool = False,
    has_permission: Callable[[str], bool] | None = None,
) -> list[CRMContact]:
    """Дубликатро месанҷад ва мувофиқи ``force`` қарор мебарорад.

    Бе ``force`` — 409 ``duplicate_contact`` бо ID-и дубликат(ҳо). Бо ``force``
    — иҷозати ``crm_contact.merge`` ҳатмист, вагарна 403. Санҷиши иҷозат маҳз
    дар ҳамин ҷост, то ҳеҷ ҷои даъват онро аз ёд набарорад.
    """
    phone_normalized = normalize_phone(phone)
    email_normalized = normalize_email(email)
    duplicates = list(
        find_duplicates(
            company, phone=phone_normalized, email=email_normalized, exclude_pk=exclude_pk
        )[:10]
    )
    if not duplicates:
        return []

    details = {
        "reason": "duplicate_contact",
        "duplicate_ids": [str(item.pk) for item in duplicates],
        "duplicates": [
            {
                "id": str(item.pk),
                "display_name": item.display_name,
                "matched_on": _match_reasons(item, phone=phone_normalized, email=email_normalized),
            }
            for item in duplicates
        ],
        "force_permission": FORCE_DUPLICATE_PERMISSION,
    }
    if not force:
        raise err.DuplicateContact(details=details)
    if has_permission is None or not has_permission(FORCE_DUPLICATE_PERMISSION):
        raise err.PermissionDenied(
            "Барои сохтани контакти такрорӣ иҷозати алоҳида лозим аст.",
            details={"required_permission": FORCE_DUPLICATE_PERMISSION, **details},
        )
    return duplicates


def normalize_contact_data(data: dict[str, Any]) -> dict[str, Any]:
    """Майдонҳои муқоисаро нормализатсия мекунад ва ``display_name`` месозад.

    Дар ҳар ду роҳи вуруд (сохтан ва навсозӣ) ҳамин як функсия истифода
    мешавад — вагарна ду роҳ ду шакли гуногуни нигоҳдорӣ медоданд.
    """
    values = dict(data)
    for field in ("primary_phone", "secondary_phone"):
        if field in values:
            values[field] = normalize_phone(values.get(field))
    if "email" in values:
        values["email"] = normalize_email(values.get("email"))
    return values


def _duplicate_from_integrity_error(exc: IntegrityError) -> err.DuplicateContact:
    """``IntegrityError``-и constraint-и ягонагиро ба хатои тозаи 409 табдил медиҳад.

    Constraint-и база ҳимояи ОХИРИН аст: ду дархости ҳамзамон ҳарду метавонанд
    санҷиши Python-ро гузаранд (ҳеҷ кадоме сатри дигареро то commit намебинад),
    ва танҳо unique index сатри дуюмро рад мекунад. Корбар набояд 500 бинад.
    """
    text = str(exc)
    field = "primary_phone" if "phone" in text else "email" if "email" in text else ""
    return err.DuplicateContact(
        details={"reason": "unique_constraint", "field": field, "constraint": text[:200]}
    )


def create_contact(
    *,
    company,
    data: dict[str, Any],
    actor=None,
    force: bool = False,
    has_permission: Callable[[str], bool] | None = None,
) -> CRMContact:
    """Контакти нав месозад: нормализатсия -> санҷиши дубликат -> сабт.

    ``force=True`` танҳо санҷиши ҚАБАТИ SERVICE-ро убур мекунад. Инварианти
    сатҳи базаро (як ``primary_phone`` ба як контакти зинда) ҳеҷ парчам убур
    карда наметавонад — дар он ҳолат ҳамон 409 бо ``reason=unique_constraint``
    бармегардад. Ин қасдан аст: parчами клиент набояд инварианти маълумотро
    вайрон карда тавонад.
    """
    values = normalize_contact_data(data)
    values["display_name"] = values.get("display_name") or build_display_name(
        values.get("contact_type") or CRMContact.ContactType.PERSON,
        first_name=values.get("first_name", ""),
        last_name=values.get("last_name", ""),
        middle_name=values.get("middle_name", ""),
        organization_name=values.get("organization_name", ""),
    )

    assert_no_duplicate(
        company,
        phone=values.get("primary_phone"),
        email=values.get("email"),
        force=force,
        has_permission=has_permission,
    )

    try:
        with transaction.atomic():
            contact = CRMContact.objects.create(
                company=company,
                created_by=actor,
                updated_by=actor,
                **values,
            )
    except IntegrityError as exc:
        raise _duplicate_from_integrity_error(exc) from exc
    return contact


# --- Бойгонӣ ва барқарорсозӣ --------------------------------------------------
def archive_contact(
    contact: CRMContact,
    *,
    expected_version: int,
    actor=None,
    reason: str = "",
) -> CRMContact:
    """Контактро ба бойгонӣ мебарад (soft) — сатр НЕСТ карда намешавад.

    Тартиб: transaction -> қулфи сатр + санҷиши version -> санҷиши ҳолат ->
    навишт + ``row_version += 1``. Санҷиши «аллакай дар бойгонӣ» маҳз ДАР
    ДОХИЛИ қулф аст, вагарна ду дархости ҳамзамон ҳарду муваффақ мешуданд.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CRMContact,
            pk=contact.pk,
            company=contact.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is not None:
            raise err.Conflict(
                "Контакт аллакай дар бойгонӣ аст.",
                details={"reason": "already_archived", "contact_id": str(locked.pk)},
            )
        locked.archived_at = timezone.now()
        locked.is_active = False
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["archived_at", "is_active", "updated_by", "row_version", "updated_at"]
        )
    return locked


def restore_contact(
    contact: CRMContact,
    *,
    expected_version: int,
    actor=None,
    reason: str = "",
) -> CRMContact:
    """Контактро аз бойгонӣ бармегардонад — бо ҳамон қоидаи қулф ва version."""
    with transaction.atomic():
        locked = lock_and_check(
            CRMContact,
            pk=contact.pk,
            company=contact.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is None:
            raise err.Conflict(
                "Танҳо контакти бойгонишударо барқарор кардан мумкин аст.",
                details={"reason": "not_archived", "contact_id": str(locked.pk)},
            )
        locked.archived_at = None
        locked.is_active = True
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["archived_at", "is_active", "updated_by", "row_version", "updated_at"]
        )
    return locked


# --- Муттаҳидсозӣ (merge) -----------------------------------------------------
def _related_links() -> tuple[tuple[Any, str], ...]:
    """Ҳамаи моделҳое, ки ба ``CRMContact`` FK доранд — ҳатман ПУРРА.

    ``reservations.Reservation`` дер (lazy) ворид мешавад: ``apps.reservations``
    аз ``apps.crm`` вобаста аст, ва воридоти сатҳи модул вобастагии даврӣ
    месохт. Агар дар оянда модели нави пайванд илова шавад, он бояд маҳз ба ин
    рӯйхат дохил шавад — вагарна merge сатрҳои «ятим»-и ба контакти
    бойгонишуда пайвастро мемонад.
    """
    from apps.reservations.models import Reservation

    return (
        (Lead, "leads"),
        (Opportunity, "opportunities"),
        (UnitInterest, "unit_interests"),
        (CRMActivity, "activities"),
        (CRMNote, "crm_notes"),
        (PropertyShowing, "showings"),
        (Reservation, "reservations"),
    )


def _validate_field_choices(field_choices: dict[str, str] | None) -> dict[str, str]:
    """``field_choices``-ро тафтиш мекунад: калидҳо ва қиматҳои иҷозатдодашуда."""
    choices = dict(field_choices or {})
    unknown = sorted(set(choices) - set(MERGEABLE_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Майдони номаълум дар field_choices.",
            details={"field": "field_choices", "unknown": unknown},
        )
    invalid = sorted(key for key, value in choices.items() if value not in ("target", "source"))
    if invalid:
        raise err.ValidationError(
            "Қимати field_choices бояд 'target' ё 'source' бошад.",
            details={"field": "field_choices", "invalid": invalid},
        )
    return choices


def _apply_field_choices(target: CRMContact, source: CRMContact, choices: dict[str, str]) -> None:
    """Майдонҳои интихобшударо аз манбаъ ба ҳадаф мегузаронад."""
    for field, owner in choices.items():
        if owner != "source":
            continue
        if field in _FK_MERGE_FIELDS:
            attname = f"{field}_id"
            setattr(target, attname, getattr(source, attname))
        else:
            setattr(target, field, getattr(source, field))


def _ensure_extra_phone(contact: CRMContact, number: str) -> bool:
    """Рақамро ҳамчун телефони иловагии контакт нигоҳ медорад (бе гум кардан).

    Пеш аз сохтан дар доираи ТАМОМИ ширкат санҷида мешавад: ``ContactPhone``
    constraint-и ягонагии худро дорад (``uq_contact_phone_company_number``), ва
    ҳамон рақам метавонад аллакай ба контакти сеюм таъин шуда бошад. Дар он
    ҳолат сатри нав сохта намешавад — маълумот аллакай дар система ҳаст.
    """
    if not number:
        return False
    exists = (
        ContactPhone.objects.for_company(contact.company).filter(phone_normalized=number).exists()
    )
    if exists:
        return False
    ContactPhone.objects.create(
        company=contact.company,
        contact=contact,
        phone_normalized=number,
        phone_display=number,
        phone_type=ContactPhone.PhoneType.OTHER,
        is_primary=False,
    )
    return True


def _ensure_extra_email(contact: CRMContact, address: str) -> bool:
    """Email-ро ҳамчун email-и иловагии контакт нигоҳ медорад (бе гум кардан)."""
    if not address:
        return False
    exists = (
        ContactEmail.objects.for_company(contact.company).filter(email_normalized=address).exists()
    )
    if exists:
        return False
    ContactEmail.objects.create(
        company=contact.company,
        contact=contact,
        email_normalized=address,
        email_display=address,
        email_type=ContactEmail.EmailType.OTHER,
        is_primary=False,
    )
    return True


def _move_child_rows(model, *, company, source, target, value_field: str) -> int:
    """Сатрҳои телефон/email-ро ба ҳадаф мекӯчонад, такрориҳоро soft-delete мекунад.

    Ду контакт метавонанд ҳамон рақамро ҳамчун сатри иловагӣ дошта бошанд.
    Кӯчонидани кӯр-кӯрона ``uq_contact_phone_company_number``-ро вайрон мекард,
    бинобар ин сатри такрории манбаъ ҳазфи мулоим мешавад — маълумот дар ҳадаф
    аллакай мавҷуд аст, ҳеҷ чиз гум намешавад.
    """
    moved = 0
    existing = set(
        model.objects.for_company(company)
        .filter(contact=target)
        .values_list(value_field, flat=True)
    )
    for row in model.objects.for_company(company).filter(contact=source):
        value = getattr(row, value_field)
        if value in existing:
            row.soft_delete()
            continue
        row.contact = target
        # Дар ҳадаф аллакай сатри асосӣ ҳаст — сатри кӯчонидашуда набояд
        # ``uq_contact_*_primary``-ро вайрон кунад.
        row.is_primary = False
        row.save(update_fields=["contact", "is_primary", "updated_at"])
        existing.add(value)
        moved += 1
    return moved


def _merge_identities(target: CRMContact, source: CRMContact) -> dict[str, Any]:
    """Телефон ва email-и ҳарду контактро дар ҳадаф ҷамъ мекунад.

    Қоида: ҳеҷ як роҳи тамос гум намешавад. Он чи ба ``primary_phone``/
    ``email``-и ҳадаф наафтад, ҳамчун сатри иловагии ``ContactPhone``/
    ``ContactEmail`` нигоҳ дошта мешавад. Дар манбаъ майдонҳои ягона холӣ
    мешаванд — сатри бойгонишуда ҳам ҳанӯз зинда аст (``deleted_at IS NULL``)
    ва constraint-и қисмии база онро ба назар мегирад.
    """
    report: dict[str, Any] = {"extra_phones": 0, "extra_emails": 0}

    phones = [
        value
        for value in (source.primary_phone, source.secondary_phone)
        if value and value not in (target.primary_phone, target.secondary_phone)
    ]
    emails = [value for value in (source.email,) if value and value != target.email]

    # Майдонҳои ягонаи манбаъ фавран озод мешаванд, то ҳадаф онҳоро гирифта
    # тавонад ва сатри бойгонишуда рақамро «банд» накунад.
    source.primary_phone = ""
    source.secondary_phone = ""
    source.email = ""

    for number in phones:
        if _ensure_extra_phone(target, number):
            report["extra_phones"] += 1
    for address in emails:
        if _ensure_extra_email(target, address):
            report["extra_emails"] += 1
    return report


def merge_contacts(
    *,
    company,
    target: CRMContact,
    source: CRMContact,
    actor=None,
    expected_target_version: int,
    expected_source_version: int,
    field_choices: dict[str, str] | None = None,
    reason: str = "",
    membership=None,
    request=None,
) -> tuple[CRMContact, CRMContact, dict[str, Any]]:
    """Ду контактро дар яке муттаҳид мекунад; манбаъ бойгонӣ мешавад.

    Тартиби иҷро (ҳамааш дар ЯК ``transaction.atomic``):

    1. ҳарду сатр бо тартиби МУАЙЯН (аз рӯи PK) қулф мешаванд ва
       ``row_version``-и ҳардуяш санҷида мешавад;
    2. майдонҳо аз рӯи ``field_choices`` интихоб мешаванд;
    3. роҳҳои тамос ҷамъ мешаванд (ҳеҷ телефон/email гум намешавад);
    4. ҳамаи пайвандҳо (lead, deal, таваҷҷуҳ, фаъолият, ёддошт, намоиш ва
       банди объект) ба ҳадаф кӯчонида мешаванд;
    5. манбаъ soft-archive мешавад — ҲЕҶ ГОҲ ``delete``, зеро ба он таърих,
       ҳисобот ва журнали аудит истинод мекунанд;
    6. аудит бо old/new-и ҳарду сатр (ниқобшуда) навишта мешавад.

    **Чаро тартиби қулф аз рӯи PK?** Ду оператор метавонанд ҳамзамон A->B ва
    B->A-ро оғоз кунанд. Агар ҳар кадом аввал «худи»-ро қулф кунад, ҳарду
    интизори дигаре мешаванд — deadlock. Тартиби ягонаи глобалӣ (ҳамеша PK-и
    хурдтар аввал) ин ҳолатро тамоман ғайриимкон мекунад.
    """
    if target.pk == source.pk:
        raise err.ContactMergeConflict(
            "Контактро бо худаш муттаҳид кардан мумкин нест.",
            details={"reason": "same_contact", "contact_id": str(target.pk)},
        )
    choices = _validate_field_choices(field_choices)

    expected_by_pk = {target.pk: expected_target_version, source.pk: expected_source_version}
    with transaction.atomic():
        locked_by_pk: dict[Any, CRMContact] = {}
        for pk in sorted(expected_by_pk, key=str):
            locked_by_pk[pk] = lock_and_check(
                CRMContact,
                pk=pk,
                company=company,
                expected_version=expected_by_pk[pk],
                entity_type=ENTITY,
            )
        locked_target = locked_by_pk[target.pk]
        locked_source = locked_by_pk[source.pk]

        if locked_target.archived_at is not None:
            raise err.ContactMergeConflict(
                "Контакти бойгонишуда ҳадафи муттаҳидсозӣ шуда наметавонад.",
                details={"reason": "target_archived", "contact_id": str(locked_target.pk)},
            )
        if locked_source.archived_at is not None:
            raise err.ContactMergeConflict(
                "Контакти манбаъ аллакай дар бойгонӣ аст.",
                details={"reason": "source_archived", "contact_id": str(locked_source.pk)},
            )

        old_target = contact_snapshot(locked_target)
        old_source = contact_snapshot(locked_source)

        _apply_field_choices(locked_target, locked_source, choices)
        identities = _merge_identities(locked_target, locked_source)

        # Манбаъ АВВАЛ сабт мешавад: маҳз ҳамин сабт майдонҳои ягонаро озод
        # мекунад. Агар аввал ҳадаф сабт мешуд, unique index сатри дуюмро рад
        # мекард ва тамоми transaction барбод мерафт.
        locked_source.archived_at = timezone.now()
        locked_source.is_active = False
        locked_source.updated_by = actor
        locked_source.row_version += 1
        locked_source.save(
            update_fields=[
                *_UNIQUE_CONTACT_FIELDS,
                "secondary_phone",
                "archived_at",
                "is_active",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

        locked_target.display_name = locked_target.display_name or build_display_name(
            locked_target.contact_type,
            first_name=locked_target.first_name,
            last_name=locked_target.last_name,
            middle_name=locked_target.middle_name,
            organization_name=locked_target.organization_name,
        )
        locked_target.updated_by = actor
        locked_target.row_version += 1
        try:
            locked_target.save()
        except IntegrityError as exc:  # pragma: no cover - ҳимояи охирини база
            raise _duplicate_from_integrity_error(exc) from exc

        moved: dict[str, int] = {}
        for model, label in _related_links():
            moved[label] = (
                model.objects.for_company(company)
                .filter(contact=locked_source)
                .update(contact=locked_target)
            )
        moved["phones"] = _move_child_rows(
            ContactPhone,
            company=company,
            source=locked_source,
            target=locked_target,
            value_field="phone_normalized",
        )
        moved["emails"] = _move_child_rows(
            ContactEmail,
            company=company,
            source=locked_source,
            target=locked_target,
            value_field="email_normalized",
        )

        report: dict[str, Any] = {
            "target_id": str(locked_target.pk),
            "source_id": str(locked_source.pk),
            "moved": moved,
            "field_choices": choices,
            **identities,
        }
        # Аудит ҲАТМАН дар дохили ҳамон transaction навишта мешавад: агар
        # муттаҳидсозӣ rollback шавад, сабти дурӯғ дар журнал намемонад.
        audit.record(
            "crm_contact.merged",
            company=company,
            actor=actor,
            membership=membership,
            entity_type=ENTITY,
            entity_id=locked_target.pk,
            entity_label=str(locked_target)[:255],
            old_values={"target": old_target, "source": old_source},
            new_values={
                "target": contact_snapshot(locked_target),
                "source": contact_snapshot(locked_source),
                "merge": report,
            },
            reason=reason,
            severity="warning",
            request=request,
        )
    return locked_target, locked_source, report


def notify_merge(target: CRMContact, source: CRMContact, *, actor=None) -> None:
    """Масъули контактҳоро аз муттаҳидсозӣ огоҳ мекунад (best-effort).

    Берун аз transaction даъват мешавад: огоҳинома ҳодисаи иловагист ва набояд
    сабаби rollback-и худи муттаҳидсозӣ шавад.
    """
    from apps.notifications import services as notifications

    actor_id = getattr(actor, "id", None)
    recipients = {
        contact.assigned_to
        for contact in (target, source)
        if contact.assigned_to_id and contact.assigned_to_id != actor_id
    }
    for recipient in recipients:
        notifications.notify(
            company=target.company,
            recipient=recipient,
            type="crm_contact.merged",
            title="Контактҳо муттаҳид шуданд",
            body=f"«{source.display_name}» ба «{target.display_name}» кӯчонида шуд.",
            data={"target_id": str(target.pk), "source_id": str(source.pk)},
        )
