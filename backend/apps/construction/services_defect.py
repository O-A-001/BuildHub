"""Қабати хидматии нуқсҳо (Phase 5.7) — ЯГОНА манбаи қоидаҳои домен.

View танҳо payload месанҷад ва ``expected_version``-ро мегирад; матритсаи
гузариш, сиёсати далел, қоидаи «тасдиқкунанда ≠ ҳалкунанда», таърих, аудит ва
огоҳинома ҳамааш ин ҷоянд.

*** ЧАРО МАТРИТСА ДАР SERVICE АСТ, НА ДАР SERIALIZER ***

Нуқс на танҳо аз API, балки аз санҷиш (5.6) ва аз воридкунии оммавӣ низ
тағйир меёбад. Матритса дар serializer маънои онро дошт, ки ҳар даромадгоҳи
нав нусхаи худро мегирифт ва пас аз чанд ҳафта ду сиёсати ба ҳам зид пайдо
мешуд — маҳз ҳамон камбудӣ, ки дар Phase 3 ``PropertyShowing``-ро ба қабати
service бурд.

*** ЧАРО ҲАМАИ MUTATION-ҳо ҚУЛФ МЕКУНАНД ***

Ду прораб метавонанд ҳамон нуқсро ҳамзамон «ҳал шуд» кунанд. Бе қулфи сатр
ҳарду муваффақ мешуданд ва дар таърих ду сатри ``in_progress → resolved``
пайдо мешуд, ки санади қабулро бемаъно мекард. Бинобар ин ҳар mutation
занҷири ҳатмиро иҷро мекунад: ``lock_and_check`` → санҷиши домен → навишт →
таърих → аудит.
"""

from __future__ import annotations

import secrets
from collections.abc import Callable, Iterable
from datetime import date, datetime
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.notifications import services as notifications

from . import events
from .models import ConstructionLocation, ConstructionRoleAssignment, ConstructionStatusHistory
from .models_defect import (
    SHORT_CODE_PREFIX,
    SHORT_CODE_RANDOM_LENGTH,
    ConstructionDefect,
    DefectAssignment,
    DefectComment,
    DefectEvidence,
    DefectSeverity,
    DefectStatus,
    DefectVerification,
)
from .notifications import emit_defect, resolve_users

#: Slug-и entity барои аудит, таърих ва ``lock_and_check``.
ENTITY = "construction_defect"

# --- Кодҳои иҷозат (манбаъ: ``apps/permissions/constants.py``) ---------------
VIEW_PERMISSION = "construction.view"
MANAGE_PERMISSION = "construction.manage"
ASSIGN_PERMISSION = "construction.assign"
APPROVE_PERMISSION = "construction.approve"
ARCHIVE_PERMISSION = "construction.archive"

#: Категорияи файлҳои далел дар анбори объектҳо.
EVIDENCE_FILE_CATEGORY = "construction_defect"

#: Навъи огоҳиномаи нуқси критикӣ.
CRITICAL_NOTIFICATION_TYPE = "construction.defect.critical"

#: Нақшҳое, ки нуқси КРИТИКӢ бояд фавран ба онҳо расад. Рӯйхат қасдан кӯтоҳ
#: аст: огоҳиномаи ба ҳама фиристодашуда пас аз як ҳафта хонда намешавад.
CRITICAL_NOTIFY_ROLES = (
    ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    ConstructionRoleAssignment.Role.SITE_MANAGER,
    ConstructionRoleAssignment.Role.QUALITY_INSPECTOR,
)

#: Алифбои рамзи кӯтоҳ — бе ``I``, ``O``, ``0``, ``1``. Дар сайти сохтмон рамз
#: аз коғази чиркин хонда ва бо радио гуфта мешавад; ҳамин чор аломат манбаи
#: асосии хатои хониш буданд.
SHORT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

#: Чанд бор кӯшиши сохтани рамзи ягона карда шавад. Бархӯрд амалан ғайриимкон
#: аст (32^8), вале constraint-и база манбаи ниҳоии ҳақиқат мемонад.
SHORT_CODE_MAX_ATTEMPTS = 6


# =============================================================================
# Матритсаи гузариш
# =============================================================================
#: Аз кадом ҳолат ба кадом ҳолат гузаштан мумкин аст.
#: ``cancelled`` ниҳоӣ аст — нуқси бекоршуда бо ``reopen`` барнамегардад,
#: балки нуқси НАВ сохта мешавад, вагарна таърихи як сатр ду ҳодисаи мустақилро
#: дар бар мегирифт.
DEFECT_TRANSITIONS: dict[str, frozenset[str]] = {
    DefectStatus.OPEN: frozenset(
        {
            DefectStatus.ASSIGNED,
            DefectStatus.IN_PROGRESS,
            DefectStatus.REJECTED,
            DefectStatus.CANCELLED,
        }
    ),
    DefectStatus.ASSIGNED: frozenset(
        {
            DefectStatus.IN_PROGRESS,
            DefectStatus.READY_FOR_REVIEW,
            DefectStatus.OPEN,
            DefectStatus.REJECTED,
            DefectStatus.CANCELLED,
        }
    ),
    DefectStatus.IN_PROGRESS: frozenset(
        {
            DefectStatus.READY_FOR_REVIEW,
            DefectStatus.RESOLVED,
            DefectStatus.ASSIGNED,
            DefectStatus.REJECTED,
            DefectStatus.CANCELLED,
        }
    ),
    DefectStatus.READY_FOR_REVIEW: frozenset(
        {
            DefectStatus.RESOLVED,
            DefectStatus.IN_PROGRESS,
            DefectStatus.REJECTED,
            DefectStatus.CANCELLED,
        }
    ),
    DefectStatus.RESOLVED: frozenset(
        {
            DefectStatus.VERIFIED,
            DefectStatus.REOPENED,
            DefectStatus.REJECTED,
        }
    ),
    DefectStatus.VERIFIED: frozenset({DefectStatus.REOPENED}),
    DefectStatus.REOPENED: frozenset(
        {
            DefectStatus.ASSIGNED,
            DefectStatus.IN_PROGRESS,
            DefectStatus.REJECTED,
            DefectStatus.CANCELLED,
        }
    ),
    DefectStatus.REJECTED: frozenset({DefectStatus.REOPENED}),
    DefectStatus.CANCELLED: frozenset(),
}

#: Гузаришҳое, ки endpoint-и МАХСУСИ худро доранд ва аз ``status`` намегузаранд.
#: Ҳар яки онҳо бори иловагӣ доранд (масъул, далел, санади қабул, сабаб), ки
#: дар гузариши оддӣ ҷой надорад.
DEDICATED_TARGETS: frozenset[str] = frozenset(
    {
        DefectStatus.ASSIGNED,
        DefectStatus.RESOLVED,
        DefectStatus.VERIFIED,
        DefectStatus.REOPENED,
    }
)

#: Кадом endpoint кадом ҳолатро мегузорад — барои ``allowed-actions``.
TARGET_ACTIONS: dict[str, str] = {
    DefectStatus.ASSIGNED: "assign",
    DefectStatus.RESOLVED: "resolve",
    DefectStatus.VERIFIED: "verify",
    DefectStatus.REOPENED: "reopen",
    DefectStatus.OPEN: "status",
    DefectStatus.IN_PROGRESS: "status",
    DefectStatus.READY_FOR_REVIEW: "status",
    DefectStatus.REJECTED: "status",
    DefectStatus.CANCELLED: "status",
}

#: Ҳолатҳое, ки бе сабаб гузошта намешаванд. Ҳар се қарори БЕБОЗГАШТи
#: ташкилиянд ва пас аз шаш моҳ касе сабабро дар хотир надорад.
REASON_REQUIRED_TARGETS: frozenset[str] = frozenset(
    {DefectStatus.REJECTED, DefectStatus.CANCELLED, DefectStatus.REOPENED}
)

#: Иҷозати ИЛОВАГӢ барои ҳолатҳои муайян. «Ин нуқс нест» ва «бекор» -и
#: прораб маънои онро дошт, ки ҳар нуқси нохуш бе пайгирӣ нест мешуд.
EXTRA_PERMISSION_TARGETS: dict[str, str] = {
    DefectStatus.REJECTED: APPROVE_PERMISSION,
    DefectStatus.CANCELLED: APPROVE_PERMISSION,
    DefectStatus.VERIFIED: APPROVE_PERMISSION,
}

#: Аз кадом ҳолатҳо таъини масъул маъно дорад.
ASSIGNABLE_STATUSES: frozenset[str] = frozenset(
    {
        DefectStatus.OPEN,
        DefectStatus.ASSIGNED,
        DefectStatus.IN_PROGRESS,
        DefectStatus.REOPENED,
    }
)

#: Ҳолатҳои БАСТА — танҳо аз инҳо бойгонӣ кардан мумкин аст.
CLOSED_STATUSES: frozenset[str] = frozenset(
    {DefectStatus.VERIFIED, DefectStatus.REJECTED, DefectStatus.CANCELLED}
)

#: Ҳолатҳои ЗИНДА — барои филтри «кори кушода».
OPEN_STATUSES: frozenset[str] = frozenset(
    {
        DefectStatus.OPEN,
        DefectStatus.ASSIGNED,
        DefectStatus.IN_PROGRESS,
        DefectStatus.READY_FOR_REVIEW,
        DefectStatus.RESOLVED,
        DefectStatus.REOPENED,
    }
)

PermissionCheck = Callable[[str], bool]


def allowed_status_targets(current: str) -> frozenset[str]:
    """Ҳолатҳои иҷозатдодашуда аз ҳолати ҷорӣ."""
    return DEFECT_TRANSITIONS.get(current, frozenset())


def transition_requires_reason(to_status: str) -> bool:
    return to_status in REASON_REQUIRED_TARGETS


def transition_extra_permission(to_status: str) -> str:
    """Иҷозати иловагии лозимӣ барои ин ҳолат (ё сатри холӣ)."""
    return EXTRA_PERMISSION_TARGETS.get(to_status, "")


def allowed_actions_detail(defect: ConstructionDefect) -> list[dict[str, Any]]:
    """Барои API: чӣ кор кардан мумкин аст ва ҳар кадом чӣ талаб мекунад."""
    return sorted(
        (
            {
                "action": TARGET_ACTIONS[target],
                "to_status": target,
                "requires_reason": transition_requires_reason(target),
                "required_permission": transition_extra_permission(target),
            }
            for target in allowed_status_targets(defect.status)
        ),
        key=lambda item: str(item["to_status"]),
    )


# =============================================================================
# Ёридиҳандаҳои умумӣ
# =============================================================================
def _same_company(company: Any, *objs: Any) -> None:
    """Ҳар истиноди беруна бояд ба ҲАМОН ширкат тааллуқ дошта бошад.

    Ин санҷиш такрори scoping-и viewset нест: объект метавонад аз service
    (масалан аз санҷиш ё аз воридкунӣ) омада бошад, ки аз router намегузарад.
    """
    for obj in objs:
        if obj is not None and getattr(obj, "company_id", None) != company.id:
            raise err.ConstructionWrongTenant(details={"entity": obj.__class__.__name__.lower()})


def validate_location(company: Any, *, project: Any, location: ConstructionLocation) -> None:
    """Ҷойгиршавӣ бояд ҳам ҳамширкат ва ҳам ҳамлоиҳа бошад.

    Бе санҷиши дуюм нуқси блоки лоиҳаи «А» ба лоиҳаи «Б» пайваст мешуд ва дар
    акти таҳвили лоиҳаи нодуруст пайдо мегардид.
    """
    _same_company(company, location)
    if location.project_id != project.id:
        raise err.ConstructionLocationInvalid(
            details={
                "field": "location",
                "location_project_id": str(location.project_id),
                "project_id": str(project.id),
            }
        )


def _require_permission(has_permission: PermissionCheck | None, code: str) -> None:
    if has_permission is None or not has_permission(code):
        raise err.PermissionDenied(details={"required_permission": code})


def _record_history(
    defect: ConstructionDefect,
    *,
    from_status: str,
    to_status: str,
    actor: Any,
    reason: str = "",
    metadata: dict[str, Any] | None = None,
) -> ConstructionStatusHistory:
    """Сатри таърихи append-only барои ҳар гузариши ҳолат."""
    return ConstructionStatusHistory.objects.create(
        company=defect.company,
        entity_type=ENTITY,
        entity_id=defect.pk,
        project=defect.project,
        from_status=from_status,
        to_status=to_status,
        reason=reason,
        changed_by=actor,
        metadata=metadata or {},
    )


def _audit(
    action: str,
    defect: ConstructionDefect,
    *,
    actor: Any,
    request: Any = None,
    old: Any = None,
    new: Any = None,
    reason: str = "",
    severity: str = "info",
) -> None:
    audit.record(
        f"{ENTITY}.{action}",
        company=defect.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=defect.pk,
        entity_label=str(defect)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        request=request,
    )


# =============================================================================
# Рамзи кӯтоҳ
# =============================================================================
def build_short_code() -> str:
    """Рамзи тасодуфии чопшаванда — БЕ ягон маълумоти домен.

    ``secrets`` истифода мешавад, на ``random``: рамз дар акти таҳвил ва дар
    QR-и девор меафтад, бинобар ин пешгӯишавандагии он ба касе иҷозат медод,
    ки рамзҳои ҳанӯз сохтанашударо пешакӣ ҳисоб кунад ва баъдан бо auth-и
    оддии корманд ба нуқсҳои бегона нигоҳ кунад.
    """
    body = "".join(secrets.choice(SHORT_CODE_ALPHABET) for _ in range(SHORT_CODE_RANDOM_LENGTH))
    return f"{SHORT_CODE_PREFIX}{body}"


def normalize_short_code(raw: str) -> str:
    """Рамзро ба шакли канонӣ меорад: ҳарфи калон, бе фосила."""
    value = (raw or "").strip().upper().replace(" ", "")
    if not value:
        raise err.ValidationError("Рамзи нуқс холӣ аст.", details={"field": "short_code"})
    return value


# =============================================================================
# Сохтан ва навсозӣ
# =============================================================================
#: Майдонҳое, ки ``PATCH``-и оддӣ тағйир дода метавонад. ``status``,
#: ``assigned_to``, ``resolved_*`` ва ``verified_*`` ин ҷо НЕСТАНД — онҳо танҳо
#: аз action-ҳои махсус мегузаранд, вагарна як ``PATCH`` нуқсро бе таърих ва бе
#: санади қабул «баста» мекард.
UPDATABLE_FIELDS = (
    "title",
    "description",
    "category",
    "severity",
    "priority",
    "due_date",
    "detected_at",
    "responsible_party",
    "responsible_party_kind",
    "location",
    "source_inspection",
    "source_task",
)


def create_defect(
    *,
    company: Any,
    project: Any,
    location: ConstructionLocation,
    title: str,
    actor: Any = None,
    description: str = "",
    category: str = "",
    severity: str = DefectSeverity.MEDIUM,
    priority: str = "",
    due_date: date | None = None,
    detected_at: datetime | None = None,
    responsible_party: str = "",
    responsible_party_kind: str = "",
    source_inspection: Any = None,
    source_task: Any = None,
    request: Any = None,
) -> ConstructionDefect:
    """Нуқси нав — ҳамеша дар ҳолати ``open``.

    ``status`` параметр нест: нуқс наметавонад «аллакай ҳалшуда» таваллуд
    шавад, вагарна санади қабул бе ягон таърих месохт.
    """
    _same_company(company, project, source_inspection, source_task)
    validate_location(company, project=project, location=location)

    fields: dict[str, Any] = {
        "company": company,
        "project": project,
        "location": location,
        "title": title,
        "description": description,
        "severity": severity,
        "due_date": due_date,
        "detected_at": detected_at or timezone.now(),
        "responsible_party": responsible_party,
        "source_inspection": source_inspection,
        "source_task": source_task,
        "status": DefectStatus.OPEN,
        "created_by": actor,
        "updated_by": actor,
    }
    if category:
        fields["category"] = category
    if priority:
        fields["priority"] = priority
    if responsible_party_kind:
        fields["responsible_party_kind"] = responsible_party_kind

    # Сатр ва сатри аввалини таърих ЯКҶОЯ навишта мешаванд: нуқси бе сатри
    # «пайдо шуд» дар timeline холигӣ мемонд ва «кай пайдо шуд»-и акти таҳвил
    # ба ``created_at``-и хом такя мекард.
    with transaction.atomic():
        defect = _create_with_unique_code(fields)
        _record_history(
            defect,
            from_status="",
            to_status=DefectStatus.OPEN,
            actor=actor,
            metadata={"severity": defect.severity, "short_code": defect.short_code},
        )
        # Рӯйдод ПАС АЗ commit — ниг. ``services_task``.
        #
        # *** ЧАРО НУҚСИ КРИТИКӢ ОГОҲИНОМАИ ҚУБУРРО НАМЕГИРАД ***
        #
        # Барои нуқси критикӣ ``notifications.defect_recipient_ids`` ва
        # ``critical_recipient_ids``-и поён рӯйхати АЙНАН ЯКХЕЛА медиҳанд
        # (``PROJECT_MANAGER``, ``SITE_MANAGER``, ``QUALITY_INSPECTOR`` ва
        # иҷрокунанда). То ин ислоҳ ҳарду роҳ якбора кор мекарданд ва мудири
        # лоиҳа барои ЯК нуқс ду сатри огоҳинома бо ду мактуб мегирифт;
        # ``dedupe_key`` кӯмак намекард, зеро навъҳо фарқ мекунанд.
        #
        # Аз ду паём маҳз паёми БАЛАНД («Нуқси критикӣ: D-XXXX») мемонад, на
        # «Нуқси нав»-и умумӣ: ҳамон паём ҳангоми БОЛОРАВИИ шиддат низ меравад
        # (ниг. ``update_defect``), ва қубур барои болоравӣ рӯйдод НАДОРАД —
        # яъне интихоби дигар матни огоҳиро вобаста ба роҳи расидан ду хел
        # мекард.
        #
        # Хомӯш танҳо қабати ОГОҲИНОМА мешавад: пахши realtime ва webhook-и
        # ``construction.defect.created`` ҳамон тавр мераванд.
        notify_via_pipeline = defect.severity != DefectSeverity.CRITICAL
        transaction.on_commit(
            lambda: emit_defect(
                defect, events.DEFECT_CREATED, actor=actor, notify=notify_via_pipeline
            )
        )
    _audit(
        "created",
        defect,
        actor=actor,
        request=request,
        new={"short_code": defect.short_code, "severity": defect.severity, "title": defect.title},
        severity="notice",
    )
    if defect.severity == DefectSeverity.CRITICAL:
        notify_critical_defect(defect, actor=actor, event="created")
    return defect


def _create_with_unique_code(fields: dict[str, Any]) -> ConstructionDefect:
    """Нуқсро бо рамзи ягона месозад; бархӯрдро аз худи БАЗА мефаҳмад.

    Санҷиши пешакии ``exists()`` кофӣ нест: байни санҷиш ва ``INSERT`` дархости
    дигар метавонад ҳамон рамзро гирад. Бинобар ин манбаи ниҳоии ҳақиқат
    constraint-и ``uq_defect_company_short_code`` аст ва ин ҷо танҳо такрор
    карда мешавад.
    """
    last_error: IntegrityError | None = None
    for _ in range(SHORT_CODE_MAX_ATTEMPTS):
        code = build_short_code()
        try:
            with transaction.atomic():
                return ConstructionDefect.objects.create(short_code=code, **fields)
        except IntegrityError as exc:  # pragma: no cover - бархӯрд амалан нест
            if "short_code" not in str(exc):
                raise
            last_error = exc
    raise err.Conflict(
        "Рамзи ягонаи нуқс сохта нашуд.",
        details={"reason": "short_code_collision"},
    ) from last_error


def update_defect(
    defect: ConstructionDefect,
    *,
    expected_version: int,
    actor: Any = None,
    request: Any = None,
    **fields: Any,
) -> ConstructionDefect:
    """Навсозии майдонҳои ғайри-ҳолат бо қулф ва санҷиши version."""
    unknown = set(fields) - set(UPDATABLE_FIELDS)
    if unknown:
        raise err.ValidationError(
            "Майдони ғайриқобили навсозӣ.", details={"fields": sorted(unknown)}
        )

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        old_severity = locked.severity
        old_values = {name: _display(getattr(locked, name)) for name in fields}

        location = fields.get("location")
        if location is not None:
            validate_location(locked.company, project=locked.project, location=location)
        _same_company(locked.company, fields.get("source_inspection"), fields.get("source_task"))

        for name, value in fields.items():
            setattr(locked, name, value)
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[*fields.keys(), "updated_by", "row_version", "updated_at"],
        )

    _audit(
        "updated",
        locked,
        actor=actor,
        request=request,
        old=old_values,
        new={name: _display(getattr(locked, name)) for name in fields},
    )
    # Огоҳинома маҳз ҳангоми БОЛОРАВИИ шиддат меравад: такрори огоҳӣ дар ҳар
    # таҳрири нуқси аллакай критикӣ маънои онро дошт, ки онро зуд хомӯш
    # мекарданд.
    if locked.severity == DefectSeverity.CRITICAL and old_severity != DefectSeverity.CRITICAL:
        notify_critical_defect(locked, actor=actor, event="escalated")
    return locked


def _display(value: Any) -> Any:
    """Қимат барои аудит: объект ба ``id``, боқӣ ба худаш."""
    if hasattr(value, "pk"):
        return str(value.pk)
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return value


# =============================================================================
# Гузаришҳои ҳолат
# =============================================================================
def _assert_transition(current: str, to_status: str) -> None:
    if to_status not in allowed_status_targets(current):
        raise err.DefectTransitionInvalid(
            details={
                "from": current,
                "to": to_status,
                "allowed": sorted(allowed_status_targets(current)),
            }
        )


def change_defect_status(
    defect: ConstructionDefect,
    *,
    to_status: str,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    has_permission: PermissionCheck | None = None,
    request: Any = None,
    metadata: dict[str, Any] | None = None,
) -> tuple[ConstructionDefect, ConstructionStatusHistory]:
    """Гузариши ОДДӢ (бе бори иловагӣ): ``open``/``in_progress``/… .

    Гузаришҳои ``assign``/``resolve``/``verify``/``reopen`` ин ҷо қасдан рад
    мешаванд: ҳар яки онҳо маълумоти ҳатмии худро (масъул, далел, санади
    қабул, сабаб) доранд ва иҷозати гузаштани онҳо аз даромадгоҳи умумӣ
    маънои онро дошт, ки ҳамон маълумот ихтиёрӣ мешавад.
    """
    if to_status in DEDICATED_TARGETS:
        raise err.DefectTransitionInvalid(
            details={
                "to": to_status,
                "reason": "dedicated_endpoint_required",
                "endpoint": TARGET_ACTIONS[to_status],
            }
        )

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        current = locked.status
        _assert_transition(current, to_status)

        required = transition_extra_permission(to_status)
        if required:
            _require_permission(has_permission, required)

        if transition_requires_reason(to_status) and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        locked.status = to_status
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        history = _record_history(
            locked,
            from_status=current,
            to_status=to_status,
            actor=actor,
            reason=reason,
            metadata=metadata,
        )

    _audit(
        "status_changed",
        locked,
        actor=actor,
        request=request,
        old={"status": current},
        new={"status": to_status},
        reason=reason,
        severity="notice",
    )
    return locked, history


def assign_defect(
    defect: ConstructionDefect,
    *,
    assignee: Any,
    expected_version: int,
    actor: Any = None,
    due_date: date | None = None,
    note: str = "",
    has_permission: PermissionCheck | None = None,
    request: Any = None,
) -> tuple[ConstructionDefect, DefectAssignment]:
    """Масъулро таъин мекунад ва таъиноти пешинаро мебандад.

    Азнавтаъинкунӣ ҳолатро ТАҒЙИР НАМЕДИҲАД (нуқси дар кор буда дар кор
    мемонад) ва бинобар ин сатри таърихи ҳолат намесозад — вагарна timeline
    бо гузаришҳои сохта пур мешуд, ки ҳеҷ чиз тағйир надодаанд.
    """
    _require_permission(has_permission, ASSIGN_PERMISSION)

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        current = locked.status
        if current not in ASSIGNABLE_STATUSES:
            raise err.DefectTransitionInvalid(
                details={
                    "from": current,
                    "to": DefectStatus.ASSIGNED,
                    "allowed_from": sorted(ASSIGNABLE_STATUSES),
                }
            )
        _assert_member(locked.company, assignee)

        DefectAssignment.objects.filter(defect=locked, is_current=True).update(
            is_current=False, released_at=timezone.now()
        )
        assignment = DefectAssignment.objects.create(
            company=locked.company,
            defect=locked,
            assigned_to=assignee,
            assigned_by=actor,
            note=note,
            due_date=due_date if due_date is not None else locked.due_date,
            created_by=actor,
            updated_by=actor,
        )

        target = (
            DefectStatus.ASSIGNED
            if current in (DefectStatus.OPEN, DefectStatus.REOPENED)
            else current
        )
        update_fields = ["assigned_to", "updated_by", "row_version", "updated_at"]
        locked.assigned_to = assignee
        if due_date is not None:
            locked.due_date = due_date
            update_fields.append("due_date")
        if target != current:
            _assert_transition(current, target)
            locked.status = target
            update_fields.append("status")
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=update_fields)

        if target != current:
            _record_history(
                locked,
                from_status=current,
                to_status=target,
                actor=actor,
                reason=note,
                metadata={"assigned_to": str(assignee.pk)},
            )
        transaction.on_commit(lambda: emit_defect(locked, events.DEFECT_ASSIGNED, actor=actor))

    _audit(
        "assigned",
        locked,
        actor=actor,
        request=request,
        new={"assigned_to": str(assignee.pk), "status": locked.status},
        severity="notice",
    )
    return locked, assignment


def _assert_member(company: Any, user: Any) -> None:
    """Масъул бояд узви ҲАМОН ширкат бошад.

    Бе ин санҷиш ID-и корбари ширкати дигар нуқсро ба одами бегона мебаст ва
    он одам онро дар рӯйхати худ намедид — яъне нуқс хомӯшона гум мешуд.
    """
    from apps.memberships.models import Membership

    if user is None:
        raise err.ValidationError("Масъул нишон дода нашуд.", details={"field": "assigned_to"})
    exists = Membership.objects.filter(
        company=company, user=user, status=Membership.Status.ACTIVE
    ).exists()
    if not exists:
        raise err.ConstructionWrongTenant(details={"entity": "user", "field": "assigned_to"})


def resolve_defect(
    defect: ConstructionDefect,
    *,
    expected_version: int,
    actor: Any = None,
    note: str = "",
    has_permission: PermissionCheck | None = None,
    request: Any = None,
) -> tuple[ConstructionDefect, ConstructionStatusHistory]:
    """«Ислоҳ шуд» — далели «баъд» ё шарҳи хаттӣ ҲАТМист.

    Ин сиёсат аст, на зебоӣ: нуқси бе ягон осор «ҳалшуда» дар акти таҳвил
    исбот карда намешавад ва баҳси харидорро ба ҳарфи прораб такя мекунад.
    """
    _require_permission(has_permission, MANAGE_PERMISSION)

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        current = locked.status
        _assert_transition(current, DefectStatus.RESOLVED)

        has_evidence = DefectEvidence.objects.filter(
            defect=locked, kind=DefectEvidence.Kind.AFTER
        ).exists()
        if not (note or "").strip() and not has_evidence:
            raise err.DefectTransitionInvalid(
                "Барои «ҳал шуд» далел ё шарҳ ҳатмист.",
                details={"reason": "evidence_or_note_required", "field": "note"},
            )

        now = timezone.now()
        locked.status = DefectStatus.RESOLVED
        locked.resolved_at = now
        locked.resolved_by = actor
        locked.resolution_note = note
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "resolved_at",
                "resolved_by",
                "resolution_note",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        if (note or "").strip():
            DefectComment.objects.create(
                company=locked.company,
                defect=locked,
                author=actor,
                body=note,
                created_by=actor,
                updated_by=actor,
            )
        history = _record_history(
            locked,
            from_status=current,
            to_status=DefectStatus.RESOLVED,
            actor=actor,
            reason=note,
            metadata={"has_evidence": has_evidence},
        )
        transaction.on_commit(lambda: emit_defect(locked, events.DEFECT_RESOLVED, actor=actor))

    _audit(
        "resolved",
        locked,
        actor=actor,
        request=request,
        old={"status": current},
        new={"status": DefectStatus.RESOLVED},
        reason=note,
        severity="notice",
    )
    return locked, history


def verify_defect(
    defect: ConstructionDefect,
    *,
    expected_version: int,
    actor: Any = None,
    passed: bool = True,
    note: str = "",
    has_permission: PermissionCheck | None = None,
    request: Any = None,
) -> tuple[ConstructionDefect, DefectVerification]:
    """Қабули ислоҳ аз ҷониби шахси ДИГАР.

    Ду маҳдудияти ҷудогона:

    * иҷозати ``construction.approve`` — «кор кардан» ва «қабул кардан» ду
      ҳуқуқи гуногунанд;
    * тасдиқкунанда набояд ҳамон касе бошад, ки ислоҳро эълон кардааст.

    Кӯшиши НОМУВАФФАҚ (``passed=False``) низ сатри ``DefectVerification``
    месозад ва нуқсро ба ``reopened`` бармегардонад — ҳисоботи «аз бори якум
    чанд фоиз қабул шуд» маҳз аз ҳамин ҷо меояд.
    """
    _require_permission(has_permission, APPROVE_PERMISSION)

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        current = locked.status
        target = DefectStatus.VERIFIED if passed else DefectStatus.REOPENED
        _assert_transition(current, target)

        if actor is not None and locked.resolved_by_id == getattr(actor, "pk", None):
            raise err.DefectVerificationRequired(
                "Тасдиқро шахси дигар бояд гузаронад.",
                details={
                    "reason": "self_verification_forbidden",
                    "resolved_by": str(locked.resolved_by_id),
                },
            )

        attempt = DefectVerification.objects.filter(defect=locked).count() + 1
        now = timezone.now()
        verification = DefectVerification.objects.create(
            company=locked.company,
            defect=locked,
            verified_by=actor,
            resolved_by=locked.resolved_by,
            passed=passed,
            note=note,
            verified_at=now,
            attempt=attempt,
            created_by=actor,
            updated_by=actor,
        )

        update_fields = ["status", "updated_by", "row_version", "updated_at"]
        locked.status = target
        if passed:
            locked.verified_at = now
            locked.verified_by = actor
            update_fields += ["verified_at", "verified_by"]
        else:
            # Даври нав аз сифр сар мешавад: «кӣ ислоҳ кард» бояд аз нав
            # эълон шавад, вагарна қоидаи «тасдиқкунанда ≠ ҳалкунанда» ба
            # ҳалкунандаи КӮҲНА такя мекард.
            locked.resolved_at = None
            locked.resolved_by = None
            locked.verified_at = None
            locked.verified_by = None
            locked.reopened_count += 1
            update_fields += [
                "resolved_at",
                "resolved_by",
                "verified_at",
                "verified_by",
                "reopened_count",
            ]
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=update_fields)

        _record_history(
            locked,
            from_status=current,
            to_status=target,
            actor=actor,
            reason=note,
            metadata={"passed": passed, "attempt": attempt},
        )
        # Қабул -> ``verified``; кӯшиши номуваффақ нуқсро ба ``reopened``
        # бармегардонад (§19).
        verify_event = events.DEFECT_VERIFIED if passed else events.DEFECT_REOPENED
        transaction.on_commit(lambda: emit_defect(locked, verify_event, actor=actor))

    _audit(
        "verified" if passed else "verification_failed",
        locked,
        actor=actor,
        request=request,
        old={"status": current},
        new={"status": target, "attempt": attempt},
        reason=note,
        severity="notice" if passed else "warning",
    )
    return locked, verification


def reopen_defect(
    defect: ConstructionDefect,
    *,
    expected_version: int,
    actor: Any = None,
    reason: str,
    has_permission: PermissionCheck | None = None,
    request: Any = None,
) -> tuple[ConstructionDefect, ConstructionStatusHistory]:
    """Бозкушоии нуқс — сабаб ҲАТМист ва бойгонӣ бардошта мешавад.

    Бозкушоӣ эътирофи он аст, ки қарори пешина хато буд. Бе сабаб он ҳамчун
    «система худаш кард» менамуд ва ҳеҷ кас ҷавобгар намемонд.

    *** ЧАРО ``archived_at`` ТОЗА МЕШАВАД ***

    Нуқси басташуда метавонад БОЙГОНӢ шуда бошад, вале ``verified`` ва
    ``rejected`` ҳарду бозкушоӣ мешаванд. Агар ``archived_at`` дар ҷои худ
    мемонд, нуқс ҳолати КОРИИ ``reopened``-ро мегирифт ва ҳамзамон аз
    ``GET /defects/`` ва аз ``?is_open=true`` нопадид мешуд — яъне кори зинда
    хомӯшона гум мешуд ва танҳо бо ``include_archived=true`` дида мешуд.
    Бозкушоӣ маънои «ин кор боз зинда аст»-ро дорад, бинобар ин бойгонӣ
    ҳамроҳи он бардошта мешавад ва ин факт дар таърих сабт мегардад.
    """
    _require_permission(has_permission, MANAGE_PERMISSION)
    if not (reason or "").strip():
        raise err.ValidationError("Барои бозкушоӣ сабаб ҳатмист.", details={"field": "reason"})

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        current = locked.status
        _assert_transition(current, DefectStatus.REOPENED)

        was_archived = locked.archived_at is not None
        locked.status = DefectStatus.REOPENED
        locked.reopened_count += 1
        locked.resolved_at = None
        locked.resolved_by = None
        locked.verified_at = None
        locked.verified_by = None
        locked.archived_at = None
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "reopened_count",
                "resolved_at",
                "resolved_by",
                "verified_at",
                "verified_by",
                "archived_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        history = _record_history(
            locked,
            from_status=current,
            to_status=DefectStatus.REOPENED,
            actor=actor,
            reason=reason,
            metadata={"reopened_count": locked.reopened_count, "unarchived": was_archived},
        )
        transaction.on_commit(lambda: emit_defect(locked, events.DEFECT_REOPENED, actor=actor))

    _audit(
        "reopened",
        locked,
        actor=actor,
        request=request,
        old={"status": current, "archived": was_archived},
        new={"status": DefectStatus.REOPENED, "archived": False},
        reason=reason,
        severity="warning",
    )
    return locked, history


def archive_defect(
    defect: ConstructionDefect,
    *,
    expected_version: int,
    actor: Any = None,
    reason: str = "",
    has_permission: PermissionCheck | None = None,
    request: Any = None,
) -> ConstructionDefect:
    """Нуқсро ба бойгонӣ мебарад — ТАНҲО пас аз баста шудан.

    «Баста» яъне ``verified`` (қабул шуд), ``rejected`` (нуқс набуд) ё
    ``cancelled`` (бекор карда шуд) — ҳар се қарори ошкоро бо сабаб ва бо
    иҷозати ``construction.approve``. Нуқси ``resolved``, ки ҳанӯз касе
    надидааст, бо ``DefectVerificationRequired`` рад мешавад: маҳз ҳамин
    роҳ буд, ки нуқс «ҳал шуд» гуфта пӯшида мешуд ва харидор онро баъди
    таҳвил меёфт.

    *** ЧАРО БОЙГОНИИ ТАКРОРӢ РАД МЕШАВАД ***

    ``archived_at`` санаи ВОҚЕИИ бастани нуқс аст ва маҳз он дар акти таҳвил
    ва дар ҳисоби мӯҳлати кафолат истифода мешавад. Даъвати такрорӣ онро бе
    ягон осор аз нав менавишт, яъне нуқси моҳи январ баста шуда «моҳи июн
    баста шуд» менамуд. Барои дубора бастан роҳи ошкоро ҳаст: ``reopen`` →
    кор → ``verify`` → ``archive``, ва ҳар қадами он дар таърих мемонад.
    """
    _require_permission(has_permission, ARCHIVE_PERMISSION)

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDefect,
            pk=defect.pk,
            company=defect.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.archived_at is not None:
            raise err.Conflict(
                "Нуқс аллакай бойгонӣ шудааст.",
                details={
                    "reason": "already_archived",
                    "entity": ENTITY,
                    "archived_at": locked.archived_at.isoformat(),
                },
            )
        if locked.status not in CLOSED_STATUSES:
            raise err.DefectVerificationRequired(
                details={
                    "status": locked.status,
                    "required_statuses": sorted(CLOSED_STATUSES),
                }
            )
        locked.archived_at = timezone.now()
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["archived_at", "updated_by", "row_version", "updated_at"])

    _audit(
        "archived",
        locked,
        actor=actor,
        request=request,
        new={"archived_at": locked.archived_at.isoformat() if locked.archived_at else ""},
        reason=reason,
        severity="warning",
    )
    return locked


# =============================================================================
# Шарҳ, далел ва ҷустуҷӯи рамз
# =============================================================================
# *** ЛАҲЗАИ МӮҲР ***
#
# Модул шарҳро қасдан ТАҲРИРНОПАЗИР кардааст, то timeline боварибахш монад.
# Вале «илова кардан» низ ҳамон қадар хатарнок аст, агар марз надошта бошад:
# бе он ба нуқси бекоршуда сурати «баъд» гузошта мешуд ва нуқси басташуда
# «ислоҳшуда» менамуд. Ду марзи ҷудогона гузошта шудааст:
#
# * ДАЛЕЛ бо БАСТАНИ нуқс (``verified``/``rejected``/``cancelled``) ях мекунад.
#   Далел ҳуҷҷати моддии кор аст ва пас аз қарори ниҳоӣ ҷои нав надорад: дар
#   модел танҳо ``before``/``after`` ҳаст, «сурати қабул» умуман вуҷуд надорад.
# * ШАРҲ то лаҳзаи БОЙГОНӢ кушода мемонад. Худи қарори бастан аксар вақт
#   муҳокима талаб мекунад ва ``reason``-и ``reopen`` маҳз ба ҳамон муҳокима
#   такя мекунад; бастани шарҳ дар ин лаҳза одамонро маҷбур мекард нуқсро
#   танҳо барои як ҷумла аз нав кушоянд. Нуқси БОЙГОНӢшуда бошад сабти
#   мӯҳршуда аст — ба он на шарҳ ва на далел илова намешавад.
#
# ``complete_evidence_upload`` қасдан БЕ марз мемонад: он далели аллакай
# ИҶОЗАТДОДАШУДАро танҳо ба ҳолати ``ready`` мебарад ва бастани он файли
# нимкораро дар анбор ҳамчун партов мегузошт.
def _assert_not_archived(defect: ConstructionDefect, *, field: str) -> None:
    """Ба сабти БОЙГОНӢшуда чизе илова намешавад."""
    if defect.archived_at is not None:
        raise err.BusinessRuleViolation(
            "Нуқси бойгонӣшуда пурра карда намешавад.",
            details={
                "reason": "defect_archived",
                "entity": ENTITY,
                "field": field,
                "archived_at": defect.archived_at.isoformat(),
            },
        )


def _assert_accepts_evidence(defect: ConstructionDefect) -> None:
    """Далел танҳо то лаҳзаи БАСТАНИ нуқс қабул мешавад."""
    _assert_not_archived(defect, field="file")
    if defect.status in CLOSED_STATUSES:
        raise err.BusinessRuleViolation(
            "Ба нуқси басташуда далели нав илова намешавад.",
            details={
                "reason": "defect_closed",
                "entity": ENTITY,
                "status": defect.status,
                "allowed_statuses": sorted(OPEN_STATUSES),
            },
        )


def add_comment(
    defect: ConstructionDefect,
    *,
    author: Any,
    body: str,
    is_internal: bool = False,
    request: Any = None,
) -> DefectComment:
    """Шарҳи нав. Шарҳ таҳрир намешавад — timeline бояд боварибахш монад."""
    _assert_not_archived(defect, field="body")
    text = (body or "").strip()
    if not text:
        raise err.ValidationError("Матни шарҳ холӣ аст.", details={"field": "body"})
    comment = DefectComment.objects.create(
        company=defect.company,
        defect=defect,
        author=author,
        body=text,
        is_internal=is_internal,
        created_by=author,
        updated_by=author,
    )
    _audit("commented", defect, actor=author, request=request, new={"comment_id": str(comment.pk)})
    return comment


def request_evidence_upload(
    defect: ConstructionDefect,
    *,
    kind: str,
    filename: str,
    content_type: str,
    size: int,
    actor: Any = None,
    caption: str = "",
    taken_at: datetime | None = None,
    request: Any = None,
) -> tuple[DefectEvidence, dict[str, Any]]:
    """Presign барои боркунии далел. Файл ҲАМЕША private аст.

    Сурати нуқс метавонад дохили квартираи фурӯхташуда, чеҳраи коргар ё
    ҳуҷҷати шартномаро дар бар гирад — бинобар ин дар модули сохтмон файли
    оммавӣ умуман вуҷуд надорад.

    Марз ПЕШ аз ``initiate_upload`` санҷида мешавад: вагарна дархости радшуда
    дар анбор ва дар ``FileObject`` як сатри партови нимкора мемонд.
    """
    _assert_accepts_evidence(defect)
    file_object, presign = file_services.initiate_upload(
        company=defect.company,
        uploaded_by=actor,
        filename=filename,
        content_type=content_type,
        size=size,
        category=EVIDENCE_FILE_CATEGORY,
        is_private=True,
        request=request,
    )
    evidence = DefectEvidence.objects.create(
        company=defect.company,
        defect=defect,
        kind=kind,
        file=file_object,
        caption=caption,
        taken_at=taken_at,
        uploaded_by=actor,
        created_by=actor,
        updated_by=actor,
    )
    _audit(
        "evidence_requested",
        defect,
        actor=actor,
        request=request,
        new={"evidence_id": str(evidence.pk), "kind": kind},
    )
    return evidence, presign


def complete_evidence_upload(
    evidence: DefectEvidence,
    *,
    actor: Any = None,
    checksum: str = "",
    request: Any = None,
) -> DefectEvidence:
    """Далелро ба ҳолати ``ready`` мебарад (idempotent)."""
    file_services.complete_upload(evidence.file, checksum=checksum, request=request)
    _audit(
        "evidence_completed",
        evidence.defect,
        actor=actor,
        request=request,
        new={"evidence_id": str(evidence.pk)},
    )
    return evidence


def evidence_download_url(
    evidence: DefectEvidence, *, actor: Any = None, request: Any = None
) -> str:
    """URL-и имзошудаи кӯтоҳумр. Иҷозат ва tenant дар view санҷида мешаванд."""
    return file_services.download_url(evidence.file, actor=actor, request=request)


def defect_by_short_code(queryset: Any, short_code: str) -> ConstructionDefect:
    """Нуқсро аз рӯи рамзи чопшуда дар ДОХИЛИ ``queryset``-и додашуда меёбад.

    *** ЧАРО ИН ҶО ``company`` НЕСТ, БАЛКИ QUERYSET ***

    Пештар имзо ``(company, short_code)`` буд ва худи функсия
    ``ConstructionDefect.objects.for_company(company)`` месохт. Ин ЯГОНА
    ҷои оилаи нуқс буд, ки queryset-и худро месохт — ҳамаи роҳҳои дигар аз
    ``ConstructionDefectViewSet.get_queryset()`` мегузаранд, ки ба ғайр аз
    tenant қабати ДУЮМ — ``ProjectScopedViewSetMixin`` — ҳам дорад. Дар
    натиҷа доираи лоиҳа давр зада мешуд; такрори ЗИНДА::

        GET /construction/defects/by-code/D-95W68TA6/   (узви маҳдуд) -> 200
        GET /construction/defects/<ҳамон id>/           (ҳамон узв)   -> 404
        GET /construction/defects/                      (ҳамон узв)   -> count 0

    Яъне рӯйхат ва ID мебастанд, рамзи чопӣ мекушод — бо ``title`` ва
    ``description``-и нуқси лоиҳаи бегона.

    Параметр ҚАСДАН ҲАТМӢ ва БЕ пешфарз аст: пешфарзи «оқилона»
    (``objects.for_company(...)``) маҳз ҳамон домест, ки ин хатогиро сохт —
    даъваткунандаи нав онро нодида мегирифт ва боз аз доира берун мебаромад.
    Даъваткунанда ҳатман ``view.get_queryset()``-ро медиҳад, ки ҳам tenant ва
    ҳам доираи лоиҳа дорад.

    Нуқси НАЁФТА ``404`` медиҳад, на ``403``: ҷавоби «иҷозат нест»
    мавҷудияти рамзро тасдиқ мекард ва бо ёрии он метавон буду набуди
    нуқсҳоро дар ширкат ё лоиҳаи бегона санҷид. Ҳамин сабаб рамзи берун аз
    ДОИРА низ ҳамон ``404``-и рамзи тамоман набударо мегирад.
    """
    normalized = normalize_short_code(short_code)
    defect = (
        queryset.filter(short_code=normalized)
        .select_related("project", "location", "assigned_to")
        .first()
    )
    if defect is None:
        raise err.NotFound(details={"entity": ENTITY, "short_code": normalized})
    return defect


# =============================================================================
# Огоҳиномаи нуқси критикӣ
# =============================================================================
def critical_recipient_ids(defect: ConstructionDefect, *, actor: Any = None) -> set[Any]:
    """Кӣ бояд дар бораи нуқси критикӣ фавран хабар гирад.

    Иҷрокунандаи амал худаш аз рӯйхат хориҷ мешавад — огоҳиномаи «шумо худатон
    навиштед» танҳо садо аст ва одамонро ба хомӯш кардани огоҳиномаҳо мебарад.
    """
    ids: set[Any] = set(
        ConstructionRoleAssignment.objects.for_company(defect.company)
        .filter(project=defect.project, role__in=CRITICAL_NOTIFY_ROLES, archived_at__isnull=True)
        .values_list("user_id", flat=True)
    )
    assignee = defect.assigned_to
    if assignee is not None:
        ids.add(assignee.pk)
    actor_pk = getattr(actor, "pk", None)
    if actor_pk is not None:
        ids.discard(actor_pk)
    return ids


def notify_critical_defect(
    defect: ConstructionDefect, *, actor: Any = None, event: str = "created"
) -> list[Any]:
    """Огоҳиномаи дохилӣ барои нуқси КРИТИКӢ.

    Танҳо нуқси критикӣ огоҳинома мегирад: агар ҳар нуқс мефиристод, огоҳии
    воқеӣ дар ҷараёни садҳо паём гум мешуд.
    """
    if defect.severity != DefectSeverity.CRITICAL:
        return []
    recipient_ids = critical_recipient_ids(defect, actor=actor)
    if not recipient_ids:
        return []
    # 【ЧАРО `resolve_users`, НА ПУРСИШИ ХОМИ `User`】
    # Пештар ин ҷо `user_model.objects.filter(pk__in=recipient_ids)` буд — бе
    # ҳеҷ пайванд ба узвият ва бе санҷиши `is_active`. Роҳи ҚУБУР
    # (`notify_construction` → `resolve_users`) ҳамон рӯйхатро аз дарвозаи
    # узвият мегузаронад, ва docstring-и худи `resolve_users` сабабро ошкоро
    # мегӯяд: майдонҳои ба монанди `assigned_to`/`responsible_user` дар сатҳи
    # БАЗА ба tenant баста НЕСТАНД, пас сатри вайроншуда ё воридоти нодуруст
    # метавонист огоҳиномаи нуқси КРИТИКИИ як ширкатро ба корбари ширкати
    # БЕГОНА расонад.
    #
    # Ду роҳ барои ҳамон объект набояд ду сиёсати гуногуни бехатарӣ дошта
    # бошанд. Ҳамчунин корбари ғайрифаъол дигар огоҳинома намегирад.
    recipients: Iterable[Any] = resolve_users(defect.company, recipient_ids)
    created: list[Any] = []
    for recipient in recipients:
        created.append(
            notifications.notify(
                company=defect.company,
                recipient=recipient,
                type=CRITICAL_NOTIFICATION_TYPE,
                title=f"Нуқси критикӣ: {defect.short_code}",
                body=defect.title,
                data={
                    "defect_id": str(defect.pk),
                    "short_code": defect.short_code,
                    "project_id": str(defect.project.pk),
                    "location_id": str(defect.location.pk),
                    "severity": defect.severity,
                    "event": event,
                },
            )
        )
    return created
