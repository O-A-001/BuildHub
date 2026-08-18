"""Реестри ОШКОРи анонимизатсия: кадом майдон дар кадом модел пок мешавад.

*** ЧАРО АНОНИМИЗАТСИЯ, НА ҲАЗФ — ХУЛОСА ***

Тафсили пурра дар docstring-и ``models.py``. Кӯтоҳ: сатри МОЛИЯВӢ ва АУДИТӢ
мемонад (қонун ва занҷири муҳосибӣ онро талаб мекунад), майдони ШИНОСОӢ
меравад. Ҳисобнома бо маблағ ва сана боқӣ мемонад — вале дигар ҳеҷ ном,
телефон, почта, суроға, рақами ҳуҷҷат ё ҳисоби бонкӣ ба он пайваст нест.

*** ДУ АМАЛ ВА ФАРҚИ ОНҲО ***

``UPDATE`` — майдонҳои шиносоӣ ба қимати холӣ мераванд, САТР мемонад. Ин
пешфарз аст: сатр метавонад ба ҳуҷҷати молиявӣ ишора кунад ва ҳазфи он
занҷирро мешикаст.

``DELETE`` — тамоми сатр меравад. Танҳо барои ҷадвалҳои ПОКИ PII, ки ба ҳеҷ
ҳуҷҷати молиявӣ/ҳуқуқӣ ишора надоранд ва мазмуни дигар надоранд (телефони
иловагии контакт, суроғаи корманд, тамоси фавқулодда). Барои онҳо ``update``
хатои техникӣ медод: сутунҳои онҳо маҳдудияти ``unique`` доранд ва ду сатри
холӣ якдигарро мебастанд.

*** ЧАРО ``queryset.update()``, НА ``save()`` ***

``update()`` ба база ЯК дархост мефиристад, ``save()``-и модел ва сигналҳоро
даъват НАМЕКУНАД. Ин маҳз он чизест, ки лозим аст: ``CRMContact.save()``
``display_name``-ро аз ном аз нав месозад ва аз ин рӯ номро дарҳол
БАРМЕГАРДОНД; сигналҳо бошад индекси ҷустуҷӯ ва огоҳиномаро ба кор меандохтанд
— яъне PII-и «нестшуда» ба ҷадвали дигар кӯчонида мешуд.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from importlib import import_module
from typing import Any

__all__ = ["ANONYMIZE_RULES", "RETAINED_NOTES", "AnonymizeRule", "rules_for", "validate"]

UPDATE = "update"
DELETE = "delete"

COMPANY = "company"
USER = "user"


@dataclass(frozen=True)
class AnonymizeRule:
    """Як қадами анонимизатсия.

    ``company_path`` — роҳи ORM то ``Company``. ҲАМЕША татбиқ мегардад: маҳз
    ин кафолат медиҳад, ки анонимизатсия ба сатри ширкати ДИГАР намерасад.
    Ҳамаи моделҳои реестр ``company``-и МУСТАҚИМ доранд (``validate()`` инро
    месанҷад) — бинобар ин ``UPDATE``/``DELETE`` бе join мераванд. Барои модели
    бе ``company`` роҳи ғайримустақим (``"contact__company"``) низ дастгирӣ
    мешавад.

    ``subject_path`` — роҳи ORM то корбар-соҳиб. Танҳо агар он ҳаст, қоида дар
    scope-и ``user`` иштирок карда метавонад.
    """

    key: str
    model_path: str
    action: str = UPDATE
    updates: dict[str, Any] = field(default_factory=dict)
    company_path: str = "company"
    subject_path: str = ""
    scopes: tuple[str, ...] = (COMPANY,)
    note: str = ""

    def model(self) -> Any:
        module_path, _, class_name = self.model_path.rpartition(".")
        return getattr(import_module(module_path), class_name)


def _r(key: str, model_path: str, **kwargs: Any) -> AnonymizeRule:
    return AnonymizeRule(key=key, model_path=model_path, **kwargs)


#: Қоидаҳо бо ТАРТИБ иҷро мешаванд. Тартиб муҳим аст: ҷадвалҳои фарзанд пеш аз
#: волидайн, вагарна ``DELETE``-и волид фарзандро бо худ мебурд ва ҳисоби
#: ҳисобот нодуруст мешуд.
ANONYMIZE_RULES: tuple[AnonymizeRule, ...] = (
    # --- CRM: манбаи асосии PII-и муштарӣ --------------------------------
    _r(
        "crm_contact_phones",
        "apps.crm.models.ContactPhone",
        action=DELETE,
        subject_path="contact__portal_profile__user",
        scopes=(COMPANY, USER),
        note="Телефони иловагӣ — сатри ПОКИ PII, ҳеҷ ҳуҷҷат ба он ишора надорад.",
    ),
    _r(
        "crm_contact_emails",
        "apps.crm.models.ContactEmail",
        action=DELETE,
        subject_path="contact__portal_profile__user",
        scopes=(COMPANY, USER),
        note="Почтаи иловагӣ — ҳамон сабаби `crm_contact_phones`.",
    ),
    _r(
        "crm_contacts",
        "apps.crm.models.CRMContact",
        subject_path="portal_profile__user",
        scopes=(COMPANY, USER),
        updates={
            "first_name": "",
            "last_name": "",
            "middle_name": "",
            "display_name": "",
            "organization_name": "",
            "tax_id": "",
            "registration_number": "",
            "primary_phone": "",
            "secondary_phone": "",
            "email": "",
            "address": "",
            "birth_date": None,
            "document_reference": "",
            "notes": "",
            "blacklist_reason": "",
            "marketing_consent": False,
        },
        note=(
            "Сатр МЕМОНАД: банд, deal ва шартномаи муштарӣ ба он ишора мекунанд. "
            "`primary_phone`/`email` маҳдудияти ҚИСМИИ unique доранд (`~Q(...='')`), "
            "бинобар ин сатри холӣ якдигарро намебандад."
        ),
    ),
    # --- қувваи корӣ ------------------------------------------------------
    _r(
        "worker_addresses",
        "apps.workforce.models_worker.WorkerAddress",
        action=DELETE,
        subject_path="worker__user",
        scopes=(COMPANY, USER),
        note="Ҳамаи майдонҳои ин ҷадвал PII-анд — сатр маънои дигар надорад.",
    ),
    _r(
        "worker_emergency_contacts",
        "apps.workforce.models_worker.WorkerEmergencyContact",
        action=DELETE,
        subject_path="worker__user",
        scopes=(COMPANY, USER),
        note="PII-и шахси СЕЮМ (хеши корманд) — нигоҳ доштани он асосе надорад.",
    ),
    _r(
        "workers",
        "apps.workforce.models_worker.WorkerProfile",
        subject_path="user",
        scopes=(COMPANY, USER),
        updates={
            "first_name": "",
            "last_name": "",
            "middle_name": "",
            "display_name": "",
            "work_phone": "",
            "personal_phone": "",
            "work_email": "",
            "personal_email": "",
            "date_of_birth": None,
            "notes": "",
            "photo": None,
            "user": None,
        },
        note="Сатр мемонад: корвақт ва хароҷоти музди меҳнат ба он ишора мекунад.",
    ),
    # --- таъминот ---------------------------------------------------------
    _r(
        "supplier_contacts",
        "apps.procurement.models_suppliers.SupplierContact",
        updates={"name": "", "phone": "", "email": "", "role": ""},
    ),
    _r(
        "supplier_addresses",
        "apps.procurement.models_suppliers.SupplierAddress",
        updates={"address_line": "", "city": ""},
    ),
    _r(
        "supplier_bank_details",
        "apps.procurement.models_suppliers.SupplierBankDetail",
        updates={
            "bank_name": "",
            "account_number": "",
            "bik": "",
            "swift": "",
            "comment": "",
        },
        note="Рақами ҳисоби бонкӣ — ҳассостарин майдони домени таъминот.",
    ),
    # --- вебсайти оммавӣ --------------------------------------------------
    _r(
        "public_inquiries",
        "apps.public_site.models_inquiry.PublicInquiry",
        updates={
            "full_name": "",
            "phone": "",
            "phone_display": "",
            "email": "",
            "message": "",
            "user_agent": "",
            "ip_hash": "",
            "fingerprint": "",
        },
    ),
    _r(
        "public_reservation_requests",
        "apps.public_site.models_inquiry.PublicReservationRequest",
        updates={
            "full_name": "",
            "phone": "",
            "phone_display": "",
            "email": "",
            "message": "",
            "user_agent": "",
            "ip_hash": "",
            "fingerprint": "",
        },
    ),
    # --- портал -----------------------------------------------------------
    _r(
        "customer_contract_parties",
        "apps.portal.models_contract.CustomerContractParty",
        subject_path="customer__user",
        scopes=(COMPANY, USER),
        updates={"full_name": "", "note": ""},
        note="Шартнома МЕМОНАД (ҳуҷҷати ҳуқуқӣ) — танҳо номи тараф меравад.",
    ),
    _r(
        "customer_invitations",
        "apps.portal.models_customer.CustomerInvitation",
        updates={"target_normalized": ""},
    ),
    _r(
        "customer_profiles",
        "apps.portal.models_customer.CustomerProfile",
        subject_path="user",
        scopes=(COMPANY, USER),
        updates={"user": None, "portal_status": "disabled", "notes": ""},
        note=(
            "Сатр мемонад (шартнома ва қистҳо ба он ишора мекунанд), вале "
            "пайванди ҳисоб канда мешавад ва вуруди портал баста мегардад. "
            "PII-и худи он дар `crm_contacts` пок мешавад — `CustomerProfile` "
            "қасдан PII-и худӣ надорад."
        ),
    ),
    # --- огоҳинома ва даъватнома ------------------------------------------
    _r(
        "notifications",
        "apps.notifications.models.Notification",
        subject_path="recipient",
        scopes=(COMPANY, USER),
        updates={"title": "", "body": "", "data": {}},
        note="Матни рендершудаи огоҳинома одатан ном ва рақами ҳуҷҷат дорад.",
    ),
    _r(
        "marketing_optouts",
        "apps.notifications.models.MarketingOptOut",
        action=DELETE,
        scopes=(COMPANY,),
        note=(
            "Сатр танҳо барои БАСТАНИ фиристодани ҳамин ширкат вуҷуд дорад; "
            "ширкат баста мешавад, пас он маънои худро аз даст медиҳад. "
            "`update` мумкин набуд: (company,email) маҳдудияти unique дорад."
        ),
    ),
    _r(
        "invitations",
        "apps.memberships.models.Invitation",
        updates={"email": "", "phone": "", "target_normalized": ""},
    ),
    # --- таҷҳизот ---------------------------------------------------------
    _r(
        "equipment_usage_logs",
        "apps.equipment.models_equipment.EquipmentUsageLog",
        updates={"operator_label": ""},
        note="`operator_label` матни озод бо номи оператор аст.",
    ),
    # --- профили биллинги SaaS --------------------------------------------
    _r(
        "billing_profile",
        "apps.subscriptions.models_billing.BillingProfile",
        updates={"legal_name": "", "billing_email": "", "address": "", "tax_id": ""},
        note=(
            "Худи ҳисобномаҳо (`BillingInvoice`) ДАСТ НАМЕХӮРАНД — онҳо ҳуҷҷати "
            "даромади BuildHub мебошанд."
        ),
    ),
    # --- узвият -----------------------------------------------------------
    _r(
        "memberships",
        "apps.memberships.models.Membership",
        subject_path="user",
        scopes=(COMPANY, USER),
        updates={"job_title": "", "status": "revoked"},
        note="Дастрасӣ бо ҳамин қадам ВОҚЕАН баста мешавад, на танҳо PII.",
    ),
)


#: Он чи ҲАТМАН НИГОҲ ДОШТА МЕШАВАД ва чаро. Ин матн ба ҷавоби API мебарояд —
#: корбар бояд пеш аз тасдиқ бидонад, ки чӣ намеравад.
RETAINED_NOTES: dict[str, str] = {
    "financial": (
        "Ҳуҷҷатҳои молиявӣ (ҳисобнома, пардохт, шартнома, қист, расид, "
        "транзаксияи хароҷот) НИГОҲ дошта мешаванд — маблағ ва сана бо қонуни "
        "муҳосибӣ ва андоз талаб карда мешаванд. Аз онҳо танҳо майдонҳои "
        "шиносоии шахс бароварда мешавад."
    ),
    "audit": (
        "Журнали аудит нигоҳ дошта мешавад: он append-only аст ва санади он "
        "мебошад, ки кӣ ва кай ин несткуниро дархост кард. Тозакунии он танҳо "
        "тавассути сиёсати мӯҳлатдори `apps.audit.retention` меравад."
    ),
    "billing": (
        "Ҳисобномаҳои обунаи BuildHub ҳуҷҷати даромади ПЛАТФОРМА мебошанд ва "
        "ба дафтари мо тааллуқ доранд — онҳо нест намешаванд."
    ),
    "files": (
        "Метаданнаи файлҳо мемонад, вале худи байтҳо нест мешаванд: файлҳо "
        "soft-delete мегиранд ва task-и МАВҶУДАИ `apps.files.tasks."
        "purge_deleted_files` онҳоро аз анбор мебарорад (FILE_RETENTION_DAYS)."
    ),
    "other_tenants": "Ҳеҷ сатре аз ширкати дигар — ҳар қоида бо филтри ширкат маҳдуд аст.",
}


def rules_for(scope: str) -> tuple[AnonymizeRule, ...]:
    """Қоидаҳои дахлдори scope. Барои ``user`` танҳо қоидаҳои subject-дор."""
    if scope == USER:
        return tuple(r for r in ANONYMIZE_RULES if USER in r.scopes and r.subject_path)
    return tuple(r for r in ANONYMIZE_RULES if COMPANY in r.scopes)


def validate() -> None:
    """Инвариантҳои реестрро ҳангоми оғози Django месанҷад (fail fast).

    Хатои имлои номи майдон ин ҷо хатои DEPLOY мешавад. Бе ин санҷиш он
    хомӯшона мемонд: ``update(nonexistent="")`` истисно медиҳад, вале танҳо
    ҳангоми ИҶРОи дархости ҳақиқии несткунӣ — яъне маҳз дар лаҳзае, ки
    нокомии он гаронтарин аст.
    """
    from django.core.exceptions import FieldError

    seen: set[str] = set()
    for rule in ANONYMIZE_RULES:
        if rule.key in seen:
            raise ValueError(f"compliance: калиди такрории қоида — {rule.key}")
        seen.add(rule.key)
        if rule.action not in (UPDATE, DELETE):
            raise ValueError(f"compliance: амали номаълум дар {rule.key}: {rule.action}")
        if rule.action == UPDATE and not rule.updates:
            raise ValueError(f"compliance: қоидаи `update` бе майдон — {rule.key}")
        if rule.action == DELETE and rule.updates:
            raise ValueError(
                f"compliance: қоидаи `delete` набояд `updates` дошта бошад — {rule.key}"
            )
        if USER in rule.scopes and not rule.subject_path:
            raise ValueError(f"compliance: қоидаи scope-и user бе `subject_path` — {rule.key}")

        model = rule.model()
        queryset = model._default_manager.all()
        field_names = {f.name for f in model._meta.get_fields()} | {
            f.attname for f in model._meta.concrete_fields
        }
        unknown = sorted(set(rule.updates) - field_names)
        if unknown:
            raise ValueError(f"compliance: майдони номаълум дар {rule.key}: {unknown}")
        for path_name in ("company_path", "subject_path"):
            path = getattr(rule, path_name)
            if not path:
                continue
            try:
                queryset.filter(**{path: None})
            except (FieldError, ValueError) as exc:
                raise ValueError(
                    f"compliance: {path_name}={path!r} дар {rule.key} роҳи ORM нест: {exc}"
                ) from exc
