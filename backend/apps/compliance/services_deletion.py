"""Қабати хидматии несткунии ҳисоб (``AccountDeletionRequest``).

Ҷараён: **дархост → давраи интизорӣ → иҷро**. Дар давраи интизорӣ бекор кардан
мумкин аст; пас аз оғози иҷро — не, зеро қисми PII аллакай рафтааст ва
«бекоркунӣ» ваъдаи дурӯғ мешуд.

*** ЧӢ ВОҚЕАН РӮЙ МЕДИҲАД ***

Ҳеҷ ҳазфи ҷисмонии tenant. Иҷро маънои зеринро дорад:

* майдонҳои ШИНОСОӢ дар моделҳои реестри ``registry_anonymize`` пок мешаванд;
* ҷадвалҳои ПОКИ PII (телефони иловагӣ, суроғаи корманд, тамоси фавқулодда)
  ҳазф мешаванд;
* дастрасӣ баста мешавад (узвият ``revoked``, ширкат ``archived``, ҳисоби
  корбар ғайрифаъол бо пароли имконнопазир);
* файлҳо soft-delete мешаванд, то task-и МАВҶУДАИ
  ``apps.files.tasks.purge_deleted_files`` байтҳоро аз анбор барорад — системаи
  дуюми тозакунӣ сохта НАМЕШАВАД;
* сатрҳои МОЛИЯВӢ ва журнали АУДИТ мемонанд (``registry_anonymize.
  RETAINED_NOTES``).

Ҳамин матн ба ҷавоби API мебарояд (``effect``/``retained``), то UI ҳеҷ гоҳ
«маълумоти шумо пурра нест шуд» нагӯяд.

*** ҲИСОБИ ГЛОБАЛИИ КОРБАР ВА ИЗОЛЯТСИЯИ TENANT ***

``accounts.User`` ба ширкат тааллуқ НАДОРАД — як шахс метавонад дар чанд
ширкат кор кунад. Аз ин рӯ ҳисоби глобалӣ ТАНҲО он вақт анонимизатсия мешавад,
ки корбар пас аз ин амал дар ҳеҷ ширкати ДИГАР узвияти зинда надошта бошад.
Вагарна сатри ``User`` даст намехӯрад ва ин дар ``result`` ошкоро сабт мегардад
(``users_retained``) — вагарна несткунӣ дар ширкати A ҳисоби корбарро дар
ширкати B мекушт.
"""

from __future__ import annotations

import logging
import uuid
from collections.abc import Callable
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from .models import AccountDeletionRequest, DeletionScope
from .registry_anonymize import DELETE, RETAINED_NOTES, rules_for

log = logging.getLogger("buildhub.compliance")

ENTITY = "compliance_deletion"

#: Иҷозати дархост/бекоркунии несткунӣ. Барои ҳисоби ХУДӢ лозим НЕСТ.
DELETION_PERMISSION = "compliance.request_deletion"

#: Домени почтаи бетараф барои ҳисоби анонимшуда. ``.invalid`` бо RFC 2606
#: кафолат дода шудааст, ки ҳеҷ гоҳ сабт намешавад — яъне ба почтаи касе
#: тасодуфан нома намеравад.
ANONYMIZED_EMAIL_DOMAIN = "deleted.invalid"


def execution_enabled() -> bool:
    """Оё иҷрокунандаи несткунӣ воқеан кор мекунад (``COMPLIANCE_DELETION_ENABLED``)?

    ``process_due_account_deletions`` пушти ҳамин байрақ аст. То он хомӯш аст,
    ҳеҷ дархост ИҶРО намешавад — ва маҳз аз ҳамин сабаб дархост ҳам қабул
    намешавад: ниг. ``request_deletion``.
    """
    return bool(getattr(settings, "COMPLIANCE_DELETION_ENABLED", False))


def _grace_days() -> int:
    """Давраи интизорӣ бо рӯз (пешфарз 30).

    Пешфарз қасдан дароз аст: несткунӣ бебозгашт мебошад ва ягона муҳофизат аз
    «дар як лаҳзаи асабоният зада шуд» ҳамин давра аст.
    """
    return int(getattr(settings, "COMPLIANCE_DELETION_GRACE_DAYS", 30))


# --- Гейтҳо -------------------------------------------------------------------
def _resolve_subject(*, company, actor, scope: str, subject_user_id: Any, has_permission) -> Any:
    """Соҳиби ҳисобро муайян ва гейтро месанҷад.

    * ``scope=company`` → ``compliance.request_deletion`` ҳатмист;
    * ``scope=user`` бо ID-и ХУДӢ (ё бе ID) → бе иҷозати иловагӣ;
    * ``scope=user`` бо корбари ДИГАР → иҷозат ҳатмист ва он корбар бояд узви
      ҲАМИН ширкат бошад, вагарна **404** (на 403).
    """
    from apps.memberships.models import Membership

    if scope == DeletionScope.COMPANY:
        if not has_permission(DELETION_PERMISSION):
            raise err.PermissionDenied(details={"required_permission": DELETION_PERMISSION})
        return None

    if subject_user_id in (None, "") or str(subject_user_id) == str(actor.pk):
        subject = actor
    else:
        if not has_permission(DELETION_PERMISSION):
            raise err.PermissionDenied(details={"required_permission": DELETION_PERMISSION})
        membership = (
            Membership.objects.for_company(company)
            .filter(user_id=subject_user_id)
            .select_related("user")
            .first()
        )
        if membership is None:
            raise err.NotFound(details={"field": "subject_user_id"})
        subject = membership.user

    # *** ЧАРО ОХИРИН АЪЗО НАМЕТАВОНАД ХУДРО НЕСТ КУНАД ***
    # Вагарна ширкат бе ҳеҷ соҳиб мемонд: маълумоташ зинда, вале ҳеҷ кас ба он
    # даромада наметавонад — на онро содир карда метавонад, на нест. Роҳи
    # дурусти чунин ҳолат несткунии ҲИСОБИ ШИРКАТ аст ва хато маҳз ҳаминро
    # мегӯяд.
    active = Membership.objects.for_company(company).filter(status=Membership.Status.ACTIVE)
    if active.filter(user_id=subject.pk).exists() and active.count() <= 1:
        raise err.AppError(
            "Шумо ягона аъзои фаъоли ин ширкат ҳастед — ба ҷои ин ҳисоби ширкатро нест кунед.",
            code="compliance_last_member",
            http_status=409,
            details={"scope": DeletionScope.COMPANY.value},
        )
    return subject


# --- Давраи ҳаёти дархост -----------------------------------------------------
def request_deletion(
    *,
    company,
    actor,
    scope: str,
    subject_user_id: Any = None,
    reason: str = "",
    has_permission: Callable[[str], bool],
    request=None,
) -> AccountDeletionRequest:
    """Дархости несткуниро месозад ва давраи интизориро оғоз мекунад.

    *** ЧАРО ҲАНГОМИ ХОМӮШ БУДАН ДАРХОСТ РАД МЕШАВАД ***

    ``execute_after`` санаи ДАҚИҚИ мошинхон аст ва ``disclosure`` матни возеҳи
    «чӣ нест мешавад» медиҳад — вале иҷрокунанда
    (``process_due_account_deletions``) пушти ``COMPLIANCE_DELETION_ENABLED``
    аст. Ҳангоми хомӯш будани байрақ дархост АБАДӢ дар ``pending`` мемонд: ҳеҷ
    email, ҳеҷ ``error_note``, ҳеҷ сигнал. Ин ваъдаи иҷронашаванда буд.
    Хатои возеҳи 503 аз ваъдаи дурӯғи 201 БЕҲТАР аст — корбар ҳадди ақал
    мефаҳмад, ки бояд ба маъмур муроҷиат кунад.
    """
    if not execution_enabled():
        raise err.AppError(
            "Несткунии худкори ҳисоб дар ин насб фаъол нест. "
            "Барои несткунӣ ба маъмури система муроҷиат кунед.",
            code="compliance_deletion_unavailable",
            http_status=503,
            details={"setting": "COMPLIANCE_DELETION_ENABLED"},
        )
    if scope not in DeletionScope.values:
        raise err.ValidationError(
            "Доираи несткунӣ нодуруст аст.",
            details={"field": "scope", "allowed": list(DeletionScope.values)},
        )
    subject = _resolve_subject(
        company=company,
        actor=actor,
        scope=scope,
        subject_user_id=subject_user_id,
        has_permission=has_permission,
    )

    open_rows = AccountDeletionRequest.objects.for_company(company).filter(
        status__in=(
            AccountDeletionRequest.Status.PENDING,
            AccountDeletionRequest.Status.PROCESSING,
        ),
        subject_user=subject,
    )
    if open_rows.exists():
        raise err.AppError(
            "Барои ин ҳисоб аллакай дархости кушодаи несткунӣ мавҷуд аст.",
            code="compliance_deletion_exists",
            http_status=409,
            details={"request_id": str(open_rows.values_list("pk", flat=True).first())},
        )

    row = AccountDeletionRequest.objects.create(
        company=company,
        scope=scope,
        subject_user=subject,
        status=AccountDeletionRequest.Status.PENDING,
        effect=AccountDeletionRequest.Effect.ANONYMIZE,
        execute_after=timezone.now() + timedelta(days=_grace_days()),
        requested_by=actor,
        reason=(reason or "").strip()[:500],
    )
    audit.record(
        f"{ENTITY}.requested",
        company=company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=row.pk,
        entity_label=scope,
        # ``reason`` матни ОЗОДи корбар аст ва метавонад PII дошта бошад —
        # он ба ``new_values`` НАМЕРАВАД, танҳо дар ҷадвал мемонад.
        new_values={
            "scope": scope,
            "effect": row.effect,
            "subject_user_id": str(subject.pk) if subject is not None else None,
            "execute_after": row.execute_after.isoformat(),
        },
        severity="critical",
        request=request,
    )
    return row


def cancel_deletion(
    *,
    row: AccountDeletionRequest,
    actor,
    has_permission: Callable[[str], bool] | None = None,
    request=None,
) -> AccountDeletionRequest:
    """Дархостро дар давраи интизорӣ бекор мекунад.

    Танҳо аз ҳолати ``pending``. Пас аз оғози иҷро (``processing``) ё баъди
    хотима бекоркунӣ маъно надорад ва бо коди возеҳ рад мешавад.

    *** ГЕЙТ — ОИНАИ ``_resolve_subject`` ***

    Сохтани дархост барои каси ДИГАР ``compliance.request_deletion`` талаб
    мекунад; бекор кардани он низ бояд ҳамин талабро дошта бошад, вагарна
    занҷир якто-як нест. Бе ин гейт корманде, ки маъмур несткунии ӯро ба нақша
    гирифта буд, амри маъмурро БЕ ҳеҷ иҷозат бекор карда метавонист (танҳо
    маҳдудияти ``get_queryset`` мемонд, ки сатри ХУДИ ӯро мебинад).

    ``has_permission=None`` маънои «фақат дархосткунандаи ХУДАШ» дорад — қоидаи
    «пешфарз рад кун», то даъваткунандаи фаромӯшкор дарвозаро накушояд.
    Худхидматӣ вайрон намешавад: касе, ки худаш дархост додааст
    (``requested_by == actor``), ҳамеша бекор карда метавонад.
    """
    with transaction.atomic():
        locked = AccountDeletionRequest.objects.select_for_update().get(pk=row.pk)
        if locked.requested_by_id != getattr(actor, "pk", None) and not (
            has_permission and has_permission(DELETION_PERMISSION)
        ):
            raise err.PermissionDenied(details={"required_permission": DELETION_PERMISSION})
        if locked.status != AccountDeletionRequest.Status.PENDING:
            raise err.AppError(
                "Ин дархост дигар бекор карда намешавад.",
                code="compliance_deletion_not_cancellable",
                http_status=409,
                details={"status": locked.status},
            )
        locked.status = AccountDeletionRequest.Status.CANCELLED
        locked.cancelled_at = timezone.now()
        locked.cancelled_by = actor
        locked.save(update_fields=["status", "cancelled_at", "cancelled_by", "updated_at"])
        audit.record(
            f"{ENTITY}.cancelled",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=locked.scope,
            old_values={"status": AccountDeletionRequest.Status.PENDING.value},
            new_values={"status": locked.status},
            severity="critical",
            request=request,
        )
    return locked


def visible_deletion_requests(*, company, actor, has_permission: Callable[[str], bool]):
    """Дархостҳое, ки корбар мебинад.

    Бо ``compliance.request_deletion`` — ҳамаи дархостҳои ширкат (ин иҷозати
    маъмурӣ аст); бе он — танҳо дархостҳои ХУДӢ. Дархости ширкати дигар тибқи
    қоидаи умумӣ 404 мешавад.
    """
    queryset = AccountDeletionRequest.objects.for_company(company).select_related("subject_user")
    if has_permission(DELETION_PERMISSION):
        return queryset
    return queryset.filter(subject_user=actor)


# --- Иҷро ---------------------------------------------------------------------
def _has_field(model, name: str) -> bool:
    return any(f.name == name for f in model._meta.concrete_fields)


def _apply_rules(*, scope: str, company, subject) -> dict[str, int]:
    """Қоидаҳои реестрро татбиқ мекунад ва ҳисоби сатрҳоро бармегардонад.

    ``all_objects`` истифода мешавад, агар модел онро дошта бошад: PII дар
    сатри soft-delete-шуда ҳамоно PII аст ва «нестшуда»-и намоишӣ онро аз база
    набаровардааст.
    """
    now = timezone.now()
    counts: dict[str, int] = {}
    for rule in rules_for(scope):
        model = rule.model()
        manager = getattr(model, "all_objects", None) or model._default_manager
        # ``company.pk``/``subject.pk``, на объект — ҳамон сабаби
        # ``services_export._dataset_queryset``.
        queryset = manager.all().filter(**{rule.company_path: company.pk})
        if scope == DeletionScope.USER:
            queryset = queryset.filter(**{rule.subject_path: subject.pk})
        if rule.action == DELETE:
            removed, _detail = queryset.delete()
            counts[rule.key] = int(removed)
            continue
        updates = dict(rule.updates)
        if _has_field(model, "updated_at"):
            updates["updated_at"] = now
        counts[rule.key] = int(queryset.update(**updates))
    return counts


def _other_live_membership_exists(user, *, exclude_company) -> bool:
    """Оё корбар дар ширкати ДИГАР узвияти зинда дорад?"""
    from apps.memberships.models import Membership

    return (
        Membership.objects.filter(user=user)
        .exclude(company=exclude_company)
        .exclude(
            status__in=(
                Membership.Status.REVOKED,
                Membership.Status.LEFT,
            )
        )
        .exists()
    )


def _anonymize_user(user) -> None:
    """Ҳисоби ГЛОБАЛИИ корбарро анонимизатсия ва ғайрифаъол мекунад.

    ``update()`` истифода мешавад, на ``save()``: ``User.save()`` почтаро
    нормализатсия мекунад ва ``phone_normalized``-ро аз нав ҳисоб — яъне
    метавонист қимати «нестшуда»-ро дар шакли дигар барқарор кунад.

    Пароли имконнопазир (``make_password(None)`` → ``!``-и тасодуфӣ) маънои
    онро дорад, ки ҳеҷ пароли воридшуда ба ин hash баробар шуда наметавонад —
    ин аз ``is_active=False`` мустақил аст ва ҳатто ҳангоми барқарор шудани
    парчам вуруд иҷозат дода намешавад.
    """
    from django.contrib.auth.hashers import make_password

    from apps.accounts.models import User
    from apps.authentication.models import UserSession

    # Сессияҳо IP ва hash-и user-agent доранд — ин низ PII-и ҳамон шахс аст ва
    # дар айни ҳол ҳар токени зиндаро мекушад.
    UserSession.objects.filter(user=user).delete()
    User.objects.filter(pk=user.pk).update(
        email=f"deleted-{uuid.uuid4().hex[:16]}@{ANONYMIZED_EMAIL_DOMAIN}",
        phone="",
        phone_normalized="",
        first_name="",
        last_name="",
        is_active=False,
        is_staff=False,
        email_verified_at=None,
        phone_verified_at=None,
        password=make_password(None),
        updated_at=timezone.now(),
    )


def _soft_delete_company_files(company) -> int:
    """Файлҳои ширкатро soft-delete мекунад — байтҳоро retention мебарорад.

    Худи объекти анбор ин ҷо даст намехӯрад: ``purge_deleted_files``-и
    ``apps/files`` аллакай маҳз ҳаминро мекунад ва ``purged_at`` идемпотентии
    онро таъмин менамояд. Системаи дуюми тозакунӣ сохтан маънои ду ҷои
    ҳақиқат ва ду роҳи ноком шуданро дошт.
    """
    from apps.files.models import FileObject

    now = timezone.now()
    return int(
        FileObject.objects.for_company(company)
        .filter(deleted_at__isnull=True)
        .update(status=FileObject.Status.DELETED, deleted_at=now, updated_at=now)
    )


def _finalize_company(company, counts: dict[str, int]) -> None:
    """Худи сатри ``Company``-ро мебандад ва шиносаҳои онро пок мекунад.

    ``slug`` низ иваз мешавад: он аз НОМИ ширкат ҳосил мешавад ва барои
    соҳибкори инфиродӣ ном маълумоти шахсист. Slug-и нав ягона ва бетараф аст.
    """
    from apps.companies.models import Company

    now = timezone.now()
    short = str(company.pk).replace("-", "")[:12]
    Company.all_objects.filter(pk=company.pk).update(
        name=f"Ҳисоби нестшуда ({short})",
        slug=f"deleted-{short}",
        legal_name="",
        registration_number="",
        tax_number="",
        phone="",
        email="",
        website="",
        status=Company.Status.ARCHIVED,
        archived_at=now,
        deleted_at=now,
        updated_at=now,
    )
    counts["company"] = 1
    counts["files_soft_deleted"] = _soft_delete_company_files(company)


def _finalize_users(*, scope: str, company, subject, counts: dict[str, int]) -> None:
    """Ҳисобҳои глобалии корбаронро анонимизатсия мекунад — бо шарти ҷиддӣ.

    Танҳо он корбароне, ки пас аз ин амал дар ҳеҷ ширкати ДИГАР узвияти зинда
    надоранд. Боқимонда даст намехӯранд ва дар ``users_retained`` ҳисоб
    мешаванд — ниг. docstring-и модул.
    """
    from apps.memberships.models import Membership

    if scope == DeletionScope.USER:
        candidates = [subject] if subject is not None else []
    else:
        user_ids = (
            Membership.all_objects.for_company(company)
            .exclude(user_id=None)
            .values_list("user_id", flat=True)
            .distinct()
        )
        from apps.accounts.models import User

        candidates = list(User.objects.filter(pk__in=list(user_ids)))

    anonymized = 0
    retained = 0
    for user in candidates:
        if _other_live_membership_exists(user, exclude_company=company):
            retained += 1
            continue
        _anonymize_user(user)
        anonymized += 1
    counts["users_anonymized"] = anonymized
    counts["users_retained"] = retained


def execute_deletion(request_id, *, now=None) -> dict[str, Any]:
    """Дархостро иҷро мекунад — ядрои task-и Celery.

    Қулфи атомии ``pending -> processing`` расонидани такрории task-ро бехатар
    мекунад: иҷрои дуюм дархостро дар ҳолати дигар мебинад ва бармегардад.
    Тамоми анонимизатсия дар ЯК ``transaction.atomic`` меравад — база набояд
    дар ҳолати «нимаш пок шуд» монад.
    """
    moment = now or timezone.now()
    with transaction.atomic():
        # Бе ``select_related``: ``subject_user`` nullable аст ва LEFT JOIN
        # месозад, вале PostgreSQL ``FOR UPDATE``-ро ба тарафи nullable-и outer
        # join иҷозат намедиҳад (``NotSupportedError``).
        row = AccountDeletionRequest.objects.select_for_update().filter(pk=request_id).first()
        if row is None:
            return {"status": "missing"}
        if row.status != AccountDeletionRequest.Status.PENDING:
            return {"status": row.status, "skipped": True}
        if row.execute_after > moment:
            return {"status": row.status, "skipped": True, "reason": "grace_active"}
        row.status = AccountDeletionRequest.Status.PROCESSING
        row.save(update_fields=["status", "updated_at"])

    try:
        with transaction.atomic():
            locked = AccountDeletionRequest.objects.select_for_update().get(pk=row.pk)
            if locked.status != AccountDeletionRequest.Status.PROCESSING:
                return {"status": locked.status, "skipped": True}
            counts = _apply_rules(scope=row.scope, company=row.company, subject=row.subject_user)
            _finalize_users(
                scope=row.scope, company=row.company, subject=row.subject_user, counts=counts
            )
            if row.scope == DeletionScope.COMPANY:
                _finalize_company(row.company, counts)

            locked.status = AccountDeletionRequest.Status.COMPLETED
            locked.completed_at = timezone.now()
            locked.result = counts
            locked.error_note = ""
            # ``reason``-и матни озод дигар лозим нест ва PII дошта метавонад —
            # худи амали несткунӣ онро низ дар бар мегирад.
            locked.reason = ""
            locked.save(
                update_fields=[
                    "status",
                    "completed_at",
                    "result",
                    "error_note",
                    "reason",
                    "updated_at",
                ]
            )
            audit.record(
                f"{ENTITY}.completed",
                company=row.company,
                actor=None,
                entity_type=ENTITY,
                entity_id=locked.pk,
                entity_label=row.scope,
                new_values={"scope": row.scope, "effect": locked.effect, "counts": counts},
                reason="Давраи интизории несткунӣ ба охир расид",
                severity="critical",
                source="system",
            )
        log.info(
            "compliance_deletion_completed",
            extra={"event": "compliance.deletion", "request_id": str(row.pk), "scope": row.scope},
        )
        return {"status": AccountDeletionRequest.Status.COMPLETED.value, "counts": counts}
    except err.AppError as exc:
        mark_deletion_failed(row.pk, note=exc.code)
        return {"status": AccountDeletionRequest.Status.FAILED.value, "code": exc.code}


def mark_deletion_failed(request_id, *, note: str) -> None:
    """Дархостро FAILED мекунад — танҳо бо ёддошти УСТУВОР.

    Дархост ба ``pending`` БАРНАМЕГАРДАД: иҷро метавонист нимкора бошад ва
    такрори худкори он ҳолати номуайянро амиқтар мекард. Ҳалли он қарори
    ОДАМист.
    """
    with transaction.atomic():
        row = AccountDeletionRequest.all_objects.select_for_update().filter(pk=request_id).first()
        if row is None or row.status in (
            AccountDeletionRequest.Status.COMPLETED,
            AccountDeletionRequest.Status.CANCELLED,
        ):
            return
        row.status = AccountDeletionRequest.Status.FAILED
        row.error_note = note[:255]
        row.save(update_fields=["status", "error_note", "updated_at"])
        audit.record(
            f"{ENTITY}.failed",
            company=row.company,
            actor=None,
            entity_type=ENTITY,
            entity_id=row.pk,
            new_values={"error_note": row.error_note, "scope": row.scope},
            severity="critical",
            source="system",
        )


def due_request_ids(*, now=None, limit: int = 50) -> list[Any]:
    """ID-и дархостҳое, ки давраи интизориашон гузаштааст."""
    moment = now or timezone.now()
    return list(
        AccountDeletionRequest.objects.filter(
            status=AccountDeletionRequest.Status.PENDING, execute_after__lte=moment
        )
        .order_by("execute_after")
        .values_list("pk", flat=True)[:limit]
    )


def effect_disclosure() -> dict[str, Any]:
    """Матни ОШКОРи «чӣ мешавад ва чӣ мемонад» барои UI/API.

    Он аз ҳамон реестре меояд, ки амалро иҷро мекунад — яъне қарордод ва рафтор
    аз як манбаъанд ва аз ҳам ҷудо шуда наметавонанд.

    ``execution_enabled`` ҳолати ВОҚЕИИ иҷрокунандаро нишон медиҳад. Агар он
    ``False`` бошад, ҳеҷ дархост қабул намешавад (``request_deletion`` 503
    медиҳад) ва UI бояд ҳамин ҳолатро нишон диҳад, на тугмаи фаъол.
    """
    enabled = execution_enabled()
    effect_text = (
        "маълумоти шахсӣ (ном, телефон, почта, суроға, рақами ҳуҷҷат, "
        "маълумоти бонкӣ) нест карда мешавад ва дастрасӣ баста мегардад. "
        "Ин ҳазфи ПУРРАИ ҳама чиз НЕСТ."
    )
    if enabled:
        summary = effect_text[0].upper() + effect_text[1:]
    else:
        # Замони ШАРТӢ: то байрақ фаъол нашавад, ҳеҷ сана ва ҳеҷ давраи
        # интизории воқеӣ вуҷуд надорад — ва ``grace_days`` низ набояд рақами
        # мушаххасро ваъда диҳад.
        summary = (
            "Несткунии ХУДКОРи ҳисоб дар ин насб фаъол НЕСТ ва дархост қабул "
            f"карда намешавад. Ҳангоми фаъол шудани он {effect_text}"
        )
    return {
        "effect": AccountDeletionRequest.Effect.ANONYMIZE.value,
        "grace_days": _grace_days() if enabled else None,
        "execution_enabled": enabled,
        "summary": summary,
        "retained": RETAINED_NOTES,
    }
