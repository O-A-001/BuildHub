"""Phase 4.5 — амалиёти ГУРӮҲИИ каталоги оммавии квартираҳо ва preview-и он.

Ин модул ду вазифа дорад ва ҳарду ба қабати **manage** (dashboard) тааллуқ
доранд, на ба сайти оммавӣ:

1. ``bulk_update_unit_profiles`` — publish/unpublish/намоиш/тавсия барои то 500
   объект дар як дархост, бо протоколи ``preview`` -> ``commit``.
2. ``issue_unit_preview_token`` / ``load_unit_preview`` — token-и имзошуда
   барои дидани квартираи ҲАНӮЗ НАНАШРШУДА, ҳамон намунаи Phase 4.2/4.4.

Чаро preview маҳз ин ҷост? ``public_services``-и Phase 4.5 ба agent-и домен
тааллуқ дорад ва дар ин фаза дигар тағйир намеёбад; ``public_catalog``-и
селектор бошад қабати ХОНИШИ оммавист ва набояд token содир кунад. Пас ҳарду
функсия ҳамин ҷо, дар қабати manage, мемонанд ва селектор танҳо
``load_unit_preview``-ро истифода мебарад.

Қоидаҳои сахти амалиёти гурӯҳӣ:

* **Ҳама ё ҳеҷ.** Дар ``commit`` агар ҳатто як сатр хато диҳад, ҳеҷ чиз навишта
  намешавад ва рӯйхати пурраи хатоҳои САТРӢ бармегардад. Ин ҳамон қоидаи
  ``properties.bulk`` ва ``bulk_update_floors``-и Phase 4.4 аст.
* **Tenant-scope-и қатъӣ.** ID-и ширкати бегона ё ID-и мавҷуднабуда хатои
  ошкоро мегирад — ҳеҷ гоҳ хомӯшона партофта намешавад. Партофтани хомӯшона
  ба корбар «5 аз 5 нашр шуд» мегуфт, дар ҳоле ки 2-тояш умуман вуҷуд надошт.
* **Идемпотентӣ.** Нашри объекти аллакай нашршуда хато НЕСТ — сатр танҳо
  ``changed=false`` мегирад. Пас такрори дархост (retry-и шабака) ҳолатро
  вайрон намекунад.
* **Мантиқ дар service.** Ҳар сатр аз ҳамон ``publish_unit``/``unpublish_unit``/
  ``update_unit_profile``-и қабати домен мегузарад — ин ҷо нусхаи дуюми
  қоидаҳои нашр сохта НАМЕШАВАД.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from django.core import signing
from django.db import transaction

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.permissions.services import authz

from . import bulk, public_services
from .models import UnitPublicProfile
from .public_cache import invalidate_apartments

#: Ҳадди объектҳо дар як дархост (қарордоди §7).
BULK_LIMIT = 500

#: Амалҳои иҷозатдодашуда.
ACTION_PUBLISH = "publish"
ACTION_UNPUBLISH = "unpublish"
ACTION_SET_VISIBILITY = "set_visibility"
ACTION_SET_FEATURES = "set_features"
ACTION_CLEAR_FEATURED = "clear_featured"

BULK_ACTIONS: tuple[str, ...] = (
    ACTION_PUBLISH,
    ACTION_UNPUBLISH,
    ACTION_SET_VISIBILITY,
    ACTION_SET_FEATURES,
    ACTION_CLEAR_FEATURED,
)

#: Амалҳое, ки иҷозати ҷудогонаи publish мехоҳанд (илова ба bulk_manage).
PUBLISH_ACTIONS: tuple[str, ...] = (ACTION_PUBLISH, ACTION_UNPUBLISH)

#: Парчамҳои намоиш, ки ``set_visibility`` тағйир дода метавонад.
VISIBILITY_FIELDS: tuple[str, ...] = public_services._UNIT_SHOW_FIELDS

#: Ҳадди максималии ``display_order`` — ҳамон ҳадди serializer-и бино.
_MAX_DISPLAY_ORDER = 100_000

#: Дар audit ҳадди рӯйхати ID — 500 UUID ҳаҷми сатри audit-ро беҳуда варам
#: мекунад; шумораҳо ҳамеша дақиқанд, рӯйхат бурида мешавад.
_AUDIT_ID_SAMPLE = 50

UNIT_PREVIEW_SALT = "buildhub.public-unit.preview.v1"
UNIT_PREVIEW_PERMISSION = "units.public_preview"


# ---------------------------------------------------------------------------
# Preview token
# ---------------------------------------------------------------------------


def issue_unit_preview_token(
    profile: UnitPublicProfile,
    *,
    actor,
    request=None,
) -> tuple[str, int]:
    """Token-и кӯтоҳумри preview барои як квартира.

    Token ба ширкат, объект, профил, актор ва ``row_version``-и профил баста
    аст. Ҳар таҳрири профил ``row_version``-ро зиёд мекунад, бинобар ин token-и
    пешина фавран бекор мешавад — линки «фаромӯшшуда» маълумоти кӯҳнаро нишон
    намедиҳад. Худи token ба audit НАВИШТА НАМЕШАВАД, танҳо факти содиршавӣ.
    """
    token = signing.dumps(
        {
            "company_id": str(profile.company_id),
            "unit_id": str(profile.unit_id),
            "profile_id": str(profile.pk),
            "actor_id": str(actor.pk),
            "version": profile.row_version,
        },
        salt=UNIT_PREVIEW_SALT,
        compress=True,
    )
    audit.record(
        "units.public_preview_token_issued",
        company=profile.company,
        actor=actor,
        entity_type=public_services.UNIT_ENTITY,
        entity_id=profile.pk,
        entity_label=profile.public_slug,
        request=request,
    )
    return token, public_services.PREVIEW_MAX_AGE_SECONDS


def load_unit_preview(token: str, company) -> UnitPublicProfile:
    """Профилро аз token мегирад — ё хатои устувори 401 медиҳад.

    Се санҷиш бо ҳам: имзо/мӯҳлат, tenant + version, ва иҷозати ҲОЗИРАИ актор.
    Санҷиши сеюм муҳим аст: корманде, ки аз кор рафт, набояд бо линки кӯҳна
    маълумоти нанашршударо бинад.
    """
    try:
        data = signing.loads(
            token,
            salt=UNIT_PREVIEW_SALT,
            max_age=public_services.PREVIEW_MAX_AGE_SECONDS,
        )
    except signing.SignatureExpired as exc:
        raise err.InvalidCredentials(
            "Unit preview token expired.",
            details={"reason": "UNIT_PREVIEW_EXPIRED"},
        ) from exc
    except signing.BadSignature as exc:
        raise err.InvalidCredentials(
            "Unit preview token invalid.",
            details={"reason": "UNIT_PREVIEW_INVALID"},
        ) from exc

    profile = (
        public_services._unit_profile_queryset()
        .filter(company=company, pk=data.get("profile_id"), unit_id=data.get("unit_id"))
        .first()
    )
    if (
        str(data.get("company_id")) != str(company.pk)
        or profile is None
        or profile.row_version != int(data.get("version", -1))
    ):
        raise err.InvalidCredentials(
            "Unit preview token invalid.",
            details={"reason": "UNIT_PREVIEW_INVALID"},
        )
    membership = (
        Membership.objects.for_company(company)
        .filter(user_id=data.get("actor_id"), status=Membership.Status.ACTIVE)
        .first()
    )
    if not authz.has_permission(membership, UNIT_PREVIEW_PERMISSION):
        raise err.InvalidCredentials(
            "Unit preview permission is no longer active.",
            details={"reason": "UNIT_PREVIEW_INVALID"},
        )
    return profile


# ---------------------------------------------------------------------------
# Тафтиши вуруд
# ---------------------------------------------------------------------------


def _validate_action(action: str) -> str:
    if action not in BULK_ACTIONS:
        raise err.ValidationError(
            "Unsupported bulk action.",
            details={
                "reason": "UNIT_BULK_ACTION_INVALID",
                "field": "action",
                "allowed": list(BULK_ACTIONS),
            },
        )
    return action


def _validate_ids(unit_ids: list[Any] | None, *, action: str) -> list[str]:
    """ID-ҳоро тоза мекунад: такрор мумкин нест, ҳадди 500 ҳатмист.

    ``clear_featured`` ягона амалест, ки рӯйхати холиро иҷозат медиҳад — он
    маънои «тамоми блоки тавсияшударо тоза кун»-ро дорад.
    """
    values = [str(value) for value in (unit_ids or [])]
    if not values:
        if action == ACTION_CLEAR_FEATURED:
            return []
        raise err.ValidationError(
            "Bulk operation requires unit_ids.",
            details={"reason": "UNIT_BULK_IDS_REQUIRED", "field": "unit_ids"},
        )
    if len(values) > BULK_LIMIT:
        raise err.BulkLimitExceeded(details={"limit": BULK_LIMIT, "received": len(values)})
    duplicates = sorted(value for value, count in Counter(values).items() if count > 1)
    if duplicates:
        raise err.ValidationError(
            "Bulk operation contains duplicate unit ids.",
            details={
                "reason": "UNIT_BULK_DUPLICATE_ID",
                "field": "unit_ids",
                "duplicates": duplicates[:20],
            },
        )
    return values


def _validate_visibility(payload: dict[str, Any] | None) -> dict[str, bool]:
    values = dict(payload or {})
    unknown = sorted(set(values) - set(VISIBILITY_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Unknown visibility field.",
            details={
                "reason": "UNIT_BULK_VISIBILITY_INVALID",
                "field": "visibility",
                "unknown_fields": unknown,
            },
        )
    if not values:
        raise err.ValidationError(
            "Visibility payload is empty.",
            details={"reason": "UNIT_BULK_VISIBILITY_INVALID", "field": "visibility"},
        )
    for field, value in values.items():
        if not isinstance(value, bool):
            raise err.ValidationError(
                "Visibility flag must be boolean.",
                details={
                    "reason": "UNIT_BULK_VISIBILITY_INVALID",
                    "field": f"visibility.{field}",
                },
            )
    return values


def _validate_display_order(value: Any) -> int:
    if isinstance(value, bool):
        raise err.ValidationError(
            "display_order must be an integer.",
            details={"reason": "UNIT_BULK_DISPLAY_ORDER_INVALID", "field": "display_order"},
        )
    try:
        number = int(value)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError(
            "display_order must be an integer.",
            details={"reason": "UNIT_BULK_DISPLAY_ORDER_INVALID", "field": "display_order"},
        ) from exc
    if number < 0 or number > _MAX_DISPLAY_ORDER:
        raise err.ValidationError(
            "display_order is out of range.",
            details={
                "reason": "UNIT_BULK_DISPLAY_ORDER_INVALID",
                "field": "display_order",
                "max": _MAX_DISPLAY_ORDER,
            },
        )
    return number


# ---------------------------------------------------------------------------
# Интихоби сатрҳо (tenant-scope)
# ---------------------------------------------------------------------------


def _collect_profiles(
    company, unit_ids: list[str], *, action: str, create: bool, project_scope
) -> tuple[dict[str, UnitPublicProfile], list[dict[str, Any]]]:
    """Профилҳоро дар доираи ҲАМИН ширкат ВА ҳамин ЛОИҲАҲО меёбад.

    Бармегардонад ``(profiles_by_unit_id, errors)``. ID-и бегона ё нобуд ба
    ``errors`` меафтад — на ба рӯйхати кор.

    ``project_scope``: ``None`` = бе маҳдудият, ``tuple`` = маҳз ҳамин
    лоиҳаҳо. То ин ислоҳ доира умуман набуд ва ``matched: 1`` + ҳолати
    муфассали волидон (``parent_project_not_published`` ва ғ.) оракули пурраи
    мавҷудияти воҳиди лоиҳаи бегона медод — ва ``commit`` онро ба сайти
    ОММАВӢ мебаровард. Ҳоло чунин ID ҳамон хатои ``unit_not_found``-ро
    мегирад, ки ID-и тамоман набуда мегирад.

    ``create`` фарқи асосии ``preview`` ва ``commit`` аст. Дар ``commit``
    объекте, ки ҳанӯз профил надорад, онро lazily мегирад
    (``ensure_unit_profile`` ҳеҷ гоҳ нашр намекунад) — вагарна корбар маҷбур
    мешуд аввал ҳар квартираро як-як кушояд. Дар ``preview`` бошад ҲЕҶ сатр
    сохта намешавад: барои чунин объект нусхаи ДАР ХОТИРАи профил истифода
    мешавад. Ин муҳим аст, зеро сохтани сатр signal-и cache-ро ба кор меандозад
    ва «пешнамоиш» дигар пешнамоиш намебуд.
    """
    profiles: dict[str, UnitPublicProfile] = {}
    errors: list[dict[str, Any]] = []

    if action == ACTION_CLEAR_FEATURED and not unit_ids:
        # «Ҳамаи featured»-и БЕ рӯйхати ID: бе доира ин як дархост буд, ки
        # тавсифи лоиҳаи бегонаро аз сайти оммавӣ мебардошт.
        for profile in (
            public_services._unit_profile_queryset()
            .filter(authz.project_scope_q(project_scope, f"unit__{bulk.UNIT_PROJECT_PATH}"))
            .filter(company=company, is_featured=True)
        ):
            profiles[str(profile.unit_id)] = profile
        return profiles, errors

    units = {
        str(unit.pk): unit
        for unit in bulk.scoped_units(company, project_scope)
        .select_related("company", "building", "project", "floor")
        .filter(pk__in=unit_ids)
    }
    # Ҳамаи профилҳои мавҷуда бо ЯК пурсиш — вагарна ҳар сатр як ``SELECT``
    # мегирифт ва batch-и 500-сатра 500 пурсиши зиёдатӣ медод.
    existing = {
        str(profile.unit_id): profile
        for profile in public_services._unit_profile_queryset().filter(
            company=company, unit_id__in=list(units)
        )
    }
    for unit_id in unit_ids:
        unit = units.get(unit_id)
        if unit is None:
            # ID-и ширкати бегона ва ID-и мавҷуднабуда ҲАМОН ҷавобро мегиранд —
            # вагарна ин endpoint ба скани мавҷудияти ID-и ширкати дигар
            # табдил меёфт (oracle-и IDOR).
            errors.append(
                {
                    "unit": unit_id,
                    "reason": "unit_not_found",
                    "details": {},
                }
            )
            continue
        profile = existing.get(unit_id)
        if profile is None:
            profile = (
                public_services.ensure_unit_profile(unit)
                if create
                else UnitPublicProfile(company=unit.company, unit=unit)
            )
        profiles[unit_id] = profile
    return profiles, errors


def _is_transient(profile: UnitPublicProfile) -> bool:
    """Оё ин профил ҳанӯз дар база НЕСТ (танҳо дар хотираи preview)?"""
    return profile._state.adding


# ---------------------------------------------------------------------------
# Ҳисоби «оё сатр воқеан тағйир меёбад» (идемпотентӣ + preview-и шумора)
# ---------------------------------------------------------------------------


def _would_change(profile: UnitPublicProfile, *, action: str, options: dict[str, Any]) -> bool:
    if action == ACTION_PUBLISH:
        return profile.publication_status != UnitPublicProfile.Status.PUBLISHED
    if action == ACTION_UNPUBLISH:
        return (
            profile.publication_status == UnitPublicProfile.Status.PUBLISHED
            or profile.is_public
            or profile.is_featured
        )
    if action == ACTION_SET_VISIBILITY:
        return any(
            getattr(profile, field) != value for field, value in options["visibility"].items()
        )
    if action == ACTION_SET_FEATURES:
        if profile.is_featured != options["is_featured"]:
            return True
        return (
            options.get("display_order") is not None
            and profile.display_order != options["display_order"]
        )
    return profile.is_featured  # clear_featured


def _row_errors(profile: UnitPublicProfile, *, action: str) -> dict[str, Any] | None:
    """Хатои САТРӢ: маҳз чаро ҳамин объект нашр намешавад."""
    if action != ACTION_PUBLISH:
        return None
    if profile.publication_status == UnitPublicProfile.Status.PUBLISHED:
        return None  # идемпотентӣ: аллакай дар каталог аст
    blockers = public_services.unit_publish_blockers(profile)
    if not blockers:
        return None
    return {
        "unit": str(profile.unit_id),
        "reason": "publish_validation_failed",
        "details": {"missing": blockers},
    }


# ---------------------------------------------------------------------------
# Иҷрои сатр
# ---------------------------------------------------------------------------


def _apply_row(
    profile: UnitPublicProfile,
    *,
    action: str,
    options: dict[str, Any],
    actor,
    request,
) -> None:
    """Як сатрро тағйир медиҳад — ҳамеша аз тариқи қабати домен."""
    if action == ACTION_PUBLISH:
        public_services.publish_unit(
            profile,
            expected_version=profile.row_version,
            actor=actor,
            request=request,
        )
        return
    if action == ACTION_UNPUBLISH:
        public_services.unpublish_unit(
            profile,
            expected_version=profile.row_version,
            actor=actor,
            request=request,
        )
        return
    if action == ACTION_SET_VISIBILITY:
        changes: dict[str, Any] = dict(options["visibility"])
    elif action == ACTION_SET_FEATURES:
        changes = {"is_featured": options["is_featured"]}
        if options.get("display_order") is not None:
            changes["display_order"] = options["display_order"]
    else:  # clear_featured
        changes = {"is_featured": False}
    changes["expected_version"] = profile.row_version
    public_services.update_unit_profile(profile, changes, actor=actor, request=request)


def bulk_update_unit_profiles(
    company,
    *,
    action: str,
    unit_ids: list[Any] | None = None,
    visibility: dict[str, Any] | None = None,
    is_featured: bool | None = None,
    display_order: Any = None,
    commit: bool,
    actor,
    request=None,
    project_scope,
) -> dict[str, Any]:
    """Амали гурӯҳиро дар режими ``preview`` ё ``commit`` иҷро мекунад.

    ``preview`` ҳеҷ чиз наменависад: ҳамон тафтишро мегузаронад ва шуморро
    (чандто воқеан тағйир меёбад, чандто аллакай чунин аст, кадомаш чаро
    намешавад) бармегардонад. ``commit`` танҳо вақте менависад, ки ҲАМАИ
    сатрҳо тоза бошанд.
    """
    action = _validate_action(action)
    ids = _validate_ids(unit_ids, action=action)

    options: dict[str, Any] = {}
    if action == ACTION_SET_VISIBILITY:
        options["visibility"] = _validate_visibility(visibility)
    if action == ACTION_SET_FEATURES:
        if not isinstance(is_featured, bool):
            raise err.ValidationError(
                "is_featured must be boolean.",
                details={"reason": "UNIT_BULK_FEATURED_INVALID", "field": "is_featured"},
            )
        options["is_featured"] = is_featured
        options["display_order"] = (
            None if display_order is None else _validate_display_order(display_order)
        )

    profiles, errors = _collect_profiles(
        company, ids, action=action, create=commit, project_scope=project_scope
    )
    ordered_ids = ids or sorted(profiles)

    items: list[dict[str, Any]] = []
    for unit_id in ordered_ids:
        profile = profiles.get(unit_id)
        if profile is None:
            continue
        row_error = _row_errors(profile, action=action)
        if row_error is not None:
            errors.append(row_error)
        items.append(
            {
                "unit": unit_id,
                # Профили ҳанӯз насохта ``public_id``-и ҳақиқӣ надорад — ба ҷои
                # UUID-и хаёлӣ ``null`` дода мешавад.
                "public_id": None if _is_transient(profile) else str(profile.public_id),
                "publication_status": profile.publication_status,
                "is_featured": profile.is_featured,
                "changed": _would_change(profile, action=action, options=options),
                "valid": row_error is None,
            }
        )

    changed = [row for row in items if row["changed"] and row["valid"]]
    result: dict[str, Any] = {
        "mode": "commit" if commit else "preview",
        "action": action,
        "requested": len(ids),
        "matched": len(items),
        "valid": not errors,
        "changed": len(changed),
        "unchanged": len(items) - len(changed),
        "errors": errors,
        "items": items,
    }
    if not commit or errors:
        return result

    changed_ids = {row["unit"] for row in changed}
    with transaction.atomic():
        for unit_id in ordered_ids:
            if unit_id not in changed_ids:
                continue
            _apply_row(
                profiles[unit_id],
                action=action,
                options=options,
                actor=actor,
                request=request,
            )
        audit.record(
            f"units.public_bulk_{action}",
            company=company,
            actor=actor,
            entity_type=public_services.UNIT_ENTITY,
            entity_id="",
            entity_label=f"bulk:{action}:{len(changed)}",
            new_values={
                "action": action,
                "requested": len(ids),
                "matched": len(items),
                "changed": len(changed),
                "unit_ids": sorted(changed_ids)[:_AUDIT_ID_SAMPLE],
                "options": {key: value for key, value in options.items() if value is not None},
            },
            severity="notice",
            request=request,
        )
    # Ҳар сатр аллакай cache-ро бекор кардааст, вале ``clear_featured``-и
    # рӯйхати холӣ метавонад ҳеҷ сатрро тағйир надиҳад — як бекоркунии ошкоро
    # кафолат медиҳад, ки generation-и каталог баъди ҳар commit нав аст.
    public_services.invalidate_company(company.pk)
    invalidate_apartments(company.pk)
    return result
