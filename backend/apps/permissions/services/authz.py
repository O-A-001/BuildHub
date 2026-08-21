"""Authorization service — the single evaluator for RBAC + scope.

Views/permission-classes call these; they never inspect roles directly.
Design (02-product/permissions-matrix.md, 08-security/authorization-security.md):
- ``owner`` role is an all-permissions superset (also seeded explicitly).
- A membership with NO scope rows is company-wide by default (owners/admins).
- Branch scope restricts to listed branches; own-record scope narrows further.
"""

from __future__ import annotations

from typing import Any

from django.db.models import Q

from apps.common import exceptions as err
from apps.permissions.constants import (
    CUSTOMER_ROLE_CODE,
    DEFAULT_MEMBER_ROLE_CODE,
    OWNER_ROLE_CODE,
)
from apps.permissions.models import MembershipRole, MembershipScope, RolePermission

#: 【Phase 10】Кодҳои дарвозаи Маркази назорати роҳбарият. Онҳо ин ҷо (на дар
#: худи app-и ``executive``) эълон мешаванд, зеро ``accessible_project_ids``
#: ҷузъи ЯГОНА эвалюатори scope аст ва app-и домен ҳеҷ гоҳ scope-и худро
#: наменависад.
EXECUTIVE_VIEW = "executive.view"
EXECUTIVE_VIEW_COMPANY = "executive.view_company"

#: 【Доираи лоиҳа】 Коди ДОМЕН-НЕЙТРАЛӢ: «ҳамаи лоиҳаҳои ширкатро мебинад».
#: Он маҳз барои ҳамин қабат сохта шудааст, то молия/харид/анбор барои
#: муайян кардани доираи худ ба иҷозати Маркази роҳбарият такя накунанд.
PROJECT_VIEW_ALL = "project.view_all"

#: Кодҳое, ки маънои ЭЪЛОНШУДАИ онҳо «бардоштани маҳдудияти лоиҳа» аст.
#: Ҳар домен ҳамин рӯйхатро мепурсад — ва ҳеҷ ҷо номи нақш санҷида намешавад.
#:
#: ``executive.view_company`` ин ҷо мемонад, зеро вай АЗ Phase 10 маҳз ҳамин
#: маъноро дорад ва аллакай ба ``director``/``sales_director`` дода шудааст;
#: берун кардани он ба ин нақшҳо доираи танг медод — регрессияи хомӯш.
COMPANY_WIDE_PROJECT_CODES: tuple[str, ...] = (
    PROJECT_VIEW_ALL,
    EXECUTIVE_VIEW_COMPANY,
)


def _active_role_codes(membership) -> set[str]:
    return set(
        MembershipRole.objects.filter(membership=membership, role__is_active=True).values_list(
            "role__code", flat=True
        )
    )


def _active_system_role_codes(membership) -> set[str]:
    """Codes of active SYSTEM roles only — the owner short-circuit must never
    be triggerable by a company-created custom role that reuses the code."""
    return set(
        MembershipRole.objects.filter(
            membership=membership, role__is_active=True, role__is_system=True
        ).values_list("role__code", flat=True)
    )


def has_permission(membership, code: str) -> bool:
    if membership is None or not membership.is_active:
        return False
    if OWNER_ROLE_CODE in _active_system_role_codes(membership):
        return True
    return RolePermission.objects.filter(
        role__assignments__membership=membership,
        role__is_active=True,
        permission__code=code,
    ).exists()


def require_permission(membership, code: str) -> None:
    if not has_permission(membership, code):
        raise err.PermissionDenied(details={"required_permission": code})


def permission_codes(membership) -> list[str]:
    """All permission codes effectively granted to a membership (for the UI)."""
    if membership is None or not membership.is_active:
        return []
    if OWNER_ROLE_CODE in _active_system_role_codes(membership):
        from apps.permissions.constants import ALL_CODES

        return sorted(ALL_CODES)
    return sorted(
        set(
            RolePermission.objects.filter(
                role__assignments__membership=membership, role__is_active=True
            ).values_list("permission__code", flat=True)
        )
    )


def has_company_access(membership) -> bool:
    if membership is None or not membership.is_active:
        return False
    company = membership.company
    return company is not None and company.is_active


def has_branch_access(membership, branch) -> bool:
    if not has_company_access(membership):
        return False
    scopes = list(MembershipScope.objects.filter(membership=membership))
    if not scopes:
        return True  # company-wide by default
    types = {s.scope_type for s in scopes}
    if MembershipScope.ScopeType.COMPANY in types:
        return True
    branch_ids = {s.branch_id for s in scopes if s.scope_type == MembershipScope.ScopeType.BRANCH}
    if branch_ids:
        return branch is not None and branch.pk in branch_ids
    return False


def is_own_records_only(membership) -> bool:
    scopes = list(MembershipScope.objects.filter(membership=membership))
    if not scopes:
        return False
    if any(s.scope_type == MembershipScope.ScopeType.COMPANY for s in scopes):
        return False
    return all(s.own_records_only for s in scopes)


def is_owner(membership) -> bool:
    return membership is not None and OWNER_ROLE_CODE in _active_system_role_codes(membership)


def active_owner_count(company) -> int:
    return (
        MembershipRole.objects.filter(
            role__code=OWNER_ROLE_CODE,
            role__is_system=True,
            membership__company=company,
            membership__status="active",
            membership__deleted_at__isnull=True,
        )
        .values("membership_id")
        .distinct()
        .count()
    )


def protect_last_owner(membership) -> None:
    """Raise if removing/suspending ``membership`` would leave no active owner."""
    if not is_owner(membership):
        return
    if active_owner_count(membership.company) <= 1:
        raise err.BusinessRuleViolation(
            "Наметавон охирин Owner-и ширкатро хориҷ кард.",
            code="business_rule_violation",
            details={"rule": "membership.last_owner_protected"},
        )


def can_assign_role(actor_membership, role, *, target_membership=None) -> bool:
    """Can ``actor_membership`` grant ``role`` (optionally to ``target_membership``)?

    Beyond the ``role.assign`` permission this enforces no-privilege-escalation:

    - the owner role can only be granted by an actual owner;
    - a non-owner can never grant a role carrying permissions they do not
      themselves hold (otherwise ``role.assign`` alone would be a path to every
      permission in the system);
    - self-granting is refused for non-owners, so a compromised manager account
      cannot elevate itself;
    - нақши ``customer`` (Phase 9) ҲЕҶ ГОҲ аз ин ҷо дода намешавад.
    """
    if actor_membership is None or not has_permission(actor_membership, "role.assign"):
        return False
    # A role must be a system template or belong to the actor's company.
    if not (role.company_id is None or role.company_id == actor_membership.company_id):
        return False

    # 【Phase 9】Нақши портали муштарӣ аз занҷири маъмулии RBAC БЕРУН аст.
    # Он ҳамроҳи ``member_type="customer"`` ва ``CustomerProfile`` танҳо дар
    # раванди даъвати муштарӣ дода мешавад. Ҳатто ``owner`` онро аз мизи кории
    # нақшҳо дода наметавонад: узвияти корманд бо нақши ``customer`` узвиятест,
    # ки на ба портал роҳ дорад (member_type-и он ``staff`` аст), на ба API-и
    # дохилӣ (нақш холист) — яъне ҳисоби «мурда» месохт.
    if role.code == CUSTOMER_ROLE_CODE:
        return False

    actor_is_owner = is_owner(actor_membership)
    if role.code == OWNER_ROLE_CODE:
        return actor_is_owner
    if actor_is_owner:
        return True

    # No self-elevation for non-owners.
    if target_membership is not None and target_membership.pk == actor_membership.pk:
        return False

    # The granted role must not exceed the actor's own permission set.
    granted = set(
        RolePermission.objects.filter(role=role).values_list("permission__code", flat=True)
    )
    return granted.issubset(set(permission_codes(actor_membership)))


# =============================================================================
# Scope-и ЛОИҲА — эвалюатори ЯГОНАИ ҳамаи доменҳо
# =============================================================================
# 【Phase 10 → умумӣ】 Ин блок ҳамчун scope-и Маркази назорати роҳбарият
# таваллуд шуд ва то ҳол ЯГОНА истеъмолкунандааш ҳамон Марказ буд. Ҳамаи
# доменҳои дигар танҳо ``TenantScopedViewSetMixin`` доштанд, яъне савол
# «кадом ширкат?» буд ва «кадом лоиҳа?» умуман пурсида намешуд.
#
# Ҳоло ду масъулият ҶУДО шудаанд:
#
#   ``project_scope_ids``      — доира (ҳар домен инро мехонад);
#   ``accessible_project_ids`` — ҳамон доира + дарвозаи ``executive.view``.
#
# Дарвозаи ``executive`` дар функсияи умумӣ намемонад: муҳандисе, ки
# ҳисобномаи лоиҳаи худро мебинад, набояд иҷозати Маркази роҳбариятро
# дошта бошад.
# =============================================================================
# *** ЧАРО ``MembershipScope.ScopeType.PROJECT`` ИСТИФОДА НАМЕШАВАД ***
#
# Ин навъ дар модел вуҷуд дорад, вале дар ТАМОМИ система ҳеҷ ҷо татбиқ
# нашудааст: ``resource_type``/``resource_id`` ғайр аз миграцияҳо дар ҳеҷ
# файл хонда намешаванд ва ҳеҷ раванди корӣ чунин сатр намесозад. Такя ба он
# scope-и «ҳамеша холӣ» медод, яъне дарвозаи хомӯшона кушода.
#
# ``Project`` низ на майдони ``manager`` дорад ва на ``branch``. Ягона
# ҷадвале, ки воқеан мегӯяд «ин корбар ба ин лоиҳа тааллуқ дорад»,
# ``construction.ConstructionRoleAssignment`` аст — маҳз ҳамон ҷадвале, ки
# мудири лоиҳа/прораб/муҳандис аз он ҷо таъин мешаванд. Аз ин рӯ манбаи
# ҳақиқати scope ҳамон аст.
#
# Намунаи тарзи фикр — ``apps/crm/analytics_crm.py::resolve_scope``.


def assigned_project_ids(membership) -> tuple[Any, ...]:
    """Лоиҳаҳое, ки ин узвият ВОҚЕАН ба онҳо таъин шудааст.

    Ин ЯГОНА хониши ``ConstructionRoleAssignment`` дар қабати авторизатсия
    аст — ҳеҷ домен ин пурсишро аз нав наменависад. Ҳеҷ дарвозаи иҷозат ин
    ҷо НЕСТ: функсия танҳо ба саволи «кадом лоиҳаҳо аз они ӯянд» ҷавоб
    медиҳад, ва «оё ӯ умуман ба ин модул роҳ дорад» кори ``HasPermission``-и
    худи endpoint аст.

    Ҳамеша ``tuple`` (ҳатто холӣ) — ҳеҷ гоҳ ``None``. ``None``-и «бе
    маҳдудият» танҳо аз ``project_scope_ids``/``accessible_project_ids``
    мебарояд.
    """
    if membership is None or not membership.is_active:
        return ()
    # Import-и лозим дар дохили функсия: ``apps.permissions`` пойгоҳи
    # ҳамаи app-ҳост ва import-и сатҳи модул ба ``apps.construction`` даври
    # import месохт.
    from apps.construction.models import ConstructionRoleAssignment

    rows = (
        ConstructionRoleAssignment.objects.for_company(membership.company)
        .filter(user=membership.user, project__deleted_at__isnull=True)
        .values_list("project_id", flat=True)
    )
    # ``sorted(..., key=str)``: дар SQLite ``values_list`` метавонад сатр
    # диҳад, дар Postgres ``UUID`` — тартиб бояд дар ҳар ду база як хел бошад.
    return tuple(sorted(set(rows), key=str))


def has_company_wide_project_access(membership) -> bool:
    """Оё ин узвият ҲАМАИ лоиҳаҳои ширкатро мебинад?

    *** ҚАРОР АЗ ИҶОЗАТ МЕБАРОЯД, НА АЗ НОМИ НАҚШ ***

    Ин ҷо ҳеҷ ``if role.code == "accountant"`` нест ва ҳеҷ гоҳ набояд бошад:
    ширкат метавонад нақши ФАРМОИШӢ созад ва ҳар номро бидиҳад. Ягона
    сигнали устувор коди ЭЪЛОНШУДА дар ``COMPANY_WIDE_PROJECT_CODES`` аст —
    маънои ҳар яке дар реестри ``PERMISSIONS`` навишта шудааст.

    ``owner`` алоҳида санҷида намешавад: ӯ ҳамаи кодҳоро дорад ва
    ``has_permission`` барояш ҳамеша ``True`` медиҳад.
    """
    if membership is None or not membership.is_active:
        return False
    return any(has_permission(membership, code) for code in COMPANY_WIDE_PROJECT_CODES)


def project_scope_ids(membership) -> tuple[Any, ...] | None:
    """Доираи лоиҳаи УМУМИИ домен — ҳамон қарордод, БЕ дарвозаи ``executive``.

    ``None`` = БЕ маҳдудият (тамоми ширкат). ``tuple`` = МАҲЗ ҳамин лоиҳаҳо.

    *** ``None`` ВА ``()`` ДУ ЧИЗИ ГУНОГУНАНД ***
    ``()`` маънои «ҳеҷ лоиҳа» дорад ва бояд ба рӯйхати ХОЛӢ ва ҷамъбандии
    СИФР оварад, на ба «филтр нест → ҳама сатр». Маҳз ин фарқият хатари
    асосии ҳар қабати scope аст: як ``if not project_ids:``-и бепарво тамоми
    ширкатро ба корбари бе ягон лоиҳа мекушояд. Барои ҳамин ин ҷо ``None``-и
    ошкор бармегардад ва ``project_scope_q`` танҳо ``None``-ро ҳамчун «бе
    филтр» мефаҳмад.

    Зинанизом:

    1. узвияти ғайрифаъол (ё ``None``) → ``()`` — ҳеҷ чиз;
    2. дорандаи коди умумиширкатӣ → ``None`` — тамоми ширкат;
    3. **ягон таъинот НЕСТ → ``None``** — ниг. поён;
    4. вагарна → лоиҳаҳои таъиноти ӯ.

    *** ЧАРО «ЯГОН ТАЪИНОТ НЕСТ» = БЕ МАҲДУДИЯТ, НА «ҲЕҶ ЧИЗ» ***

    Ин қарори бошуурона аст ва хилофи ғаризаи «fail closed» менамояд, пас
    сабаб бояд ошкор бошад.

    ``ConstructionRoleAssignment`` — манбаи ягонаи ҳақиқати таъинот —
    **ҳеҷ API надорад**: на serializer, на view, на URL (`grep` дар тамоми
    `apps/` → 0). Яъне тавассути худи маҳсулот касро ба лоиҳа таъин кардан
    ҒАЙРИИМКОН аст; ягона роҳ `manage.py shell` мебошад.

    Бо қоидаи «ҳеҷ таъинот → ҳеҷ чиз» ин маънои онро дошт, ки дар ҳар
    насби воқеӣ ҳар корбари бе `project.view_all` тамоми маҳсулотро ХОЛӢ
    мебинад. Ин назариявӣ набуд — 21 тести МАВҶУДА маҳз ҳаминро нишон
    доданд, ва гӯётаринашон `test_api_issue_full_flow`:

        POST /warehouse/material-issues/          -> 201
        POST /warehouse/material-issues/{id}/submit/ -> 404

    Анбордор ҳуҷҷат месозад ва фавран онро ГУМ мекунад. Ҳамин намуна дар
    нархгузории воҳид, профили оммавӣ, ҳуҷҷати бино ва ҳисоботи анбор
    такрор шуд.

    Пас доира ОПТ-ИН аст: то даме ки касе ба ягон лоиҳа таъин НАШУДААСТ, ӯ
    маҳдуд нест — маҳз ҳамон рафторе, ки то ин мавҷ буд, яъне ҳеҷ регрессия.
    Ҳамин ки ба ӯ ҳатто ЯК лоиҳа таъин шуд, вай маҳз бо ҳамон лоиҳаҳо
    маҳдуд мешавад.

    *** КАЙ ИН ҚОИДА БОЯД ИВАЗ ШАВАД ***

    Вақте ки барои `ConstructionRoleAssignment` API-и идоракунӣ пайдо шуд ва
    таъинот ба қисми муқаррарии онбординг табдил ёфт, «ҳеҷ таъинот → ҳеҷ
    чиз» дурусттар мешавад: он гоҳ набудани таъинот хатои оператор аст, на
    ҳолати оддии система. То он вақт ин интихоб байни «бехатартар» ва
    «коркунанда» нест — балки байни «коркунанда» ва «маҳсулоти холӣ».

    *** ЧАРО ИН ҶО ``PermissionDenied`` НЕСТ ***
    ``accessible_project_ids`` (Марказ) бе ``executive.view`` рад мекунад,
    зеро он ҷо дарвозаи МОДУЛ ва ҳисоби scope як функсия буданд. Барои
    истифодаи умумӣ ин нодуруст мебуд: дарвозаи ``/finance/invoices/``
    ``finance.view`` аст ва ба Маркази роҳбарият ҳеҷ рабте надорад. Ин ҷо
    танҳо scope ҳисоб мешавад; дарвоза дар ``HasPermission``-и худи endpoint
    мемонад.
    """
    if membership is None or not membership.is_active:
        return ()
    if has_company_wide_project_access(membership):
        return None
    assigned = assigned_project_ids(membership)
    # Холӣ будан маънои «ба ҳеҷ лоиҳа таъин нашудааст»-ро дорад, на «ба ҳеҷ
    # лоиҳа ҳуқуқ надорад» — ниг. docstring.
    return None if not assigned else assigned


def accessible_project_ids(membership) -> tuple[Any, ...] | None:
    """Лоиҳаҳое, ки ин узвият дар МАРКАЗИ НАЗОРАТ дида метавонад.

    Ҳамон қарордоди ``project_scope_ids``, вале бо дарвозаи ИЛОВАГИИ Phase 10:

    1. узвияти ғайрифаъол (ё ``None``) → ``()`` — ҳеҷ чиз;
    2. ``executive.view_company`` → ``None`` — тамоми ширкат (``owner`` низ
       ба ин зина меафтад, зеро ӯ ҳамаи кодҳоро дорад);
    3. бе ``executive.view`` → ``PermissionDenied`` — вай умуман ба Марказ
       роҳ надорад ва набояд «рӯйхати холӣ» гирад, вагарна UI-и роҳбариятро
       мекушояд ва танҳо холӣ мебинад;
    4. вагарна → лоиҳаҳои таъинот аз ``ConstructionRoleAssignment``.

    *** ЧАРО ИН ФУНКСИЯ ҶУДО МОНД ***
    Банди 3 ба МОДУЛИ ``executive`` тааллуқ дорад, на ба мафҳуми «доираи
    лоиҳа». Домени дигар (молия, харид, анбор) набояд барои дидани
    ҳисобномаи ХУДАШ ``executive.view`` дошта бошад. Бинобар ин ҳисоби scope
    ба ``project_scope_ids`` кӯчид ва ин ҷо танҳо дарвоза монд — рафтори
    ``executive`` сатр ба сатр ҳамон аст, ки буд.
    """
    if membership is None or not membership.is_active:
        return ()
    if has_permission(membership, EXECUTIVE_VIEW_COMPANY):
        return None
    if not has_permission(membership, EXECUTIVE_VIEW):
        raise err.PermissionDenied(
            details={
                "required_permission": EXECUTIVE_VIEW,
                "required_any_of": [EXECUTIVE_VIEW, EXECUTIVE_VIEW_COMPANY],
            }
        )
    return assigned_project_ids(membership)


def scope_contains(scope: tuple[Any, ...] | None, project_id: Any) -> bool:
    """Оё ``project_id`` ба доираи аллакай ҳисобшуда дохил аст?

    Муқоиса аз рӯи ``str``: ``values_list`` дар Postgres ``UUID`` медиҳад,
    дар SQLite сатр, ва параметри URL ҳамеша сатр аст. Муқоисаи мустақим
    (``UUID == str``) ҳамеша ``False`` медод — филтри «ҳамеша рад мекунад».
    """
    if scope is None:
        return True
    return str(project_id) in {str(pk) for pk in scope}


def project_in_scope(membership, project_id: Any) -> bool:
    """Оё лоиҳаи мушаххас ба доираи ин узвият дохил аст?

    Барои endpoint-ҳое, ки лоиҳаро на аз queryset, балки аз ПАРАМЕТР
    мегиранд (``?project=``, ``/projects/<id>/…``). Ҷавоби манфӣ бояд ба
    **404** оварад, на 403 — вагарна ҷавоб мавҷудияти лоиҳаро тасдиқ мекард.
    """
    return scope_contains(project_scope_ids(membership), project_id)


def project_scope_q(project_ids: tuple[Any, ...] | None, field: str = "project_id") -> Q:
    """``Q``-и филтри лоиҳа аз натиҷаи ``accessible_project_ids``.

    ``None`` → ``Q()`` (бе филтр, тамоми ширкат).
    ``()`` → ``Q(<field>__in=[])`` — сифр сатр. Ин ҚАСДАН ``Q()``-и холӣ НЕСТ.

    ``field`` барои ҷадвалҳое, ки лоиҳа дар масофаи дигар аст (масалан
    ``project__id`` ё ``unit__building__project_id``).
    """
    if project_ids is None:
        return Q()
    return Q(**{f"{field}__in": list(project_ids)})


def can_invite_with_role(actor_membership, role) -> bool:
    """Roles an inviter may pre-assign on an invitation.

    ``membership.invite`` on its own may only pre-assign the baseline member
    role (the accept-time default, so no escalation). Anything above it goes
    through the full ``can_assign_role`` check.
    """
    if role is None:
        return False
    if role.code == DEFAULT_MEMBER_ROLE_CODE:
        return True
    return can_assign_role(actor_membership, role)
