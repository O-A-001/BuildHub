"""Phase 5.7 — нуқсҳо (snag list): матритса, сиёсати қабул, рамз ва изолятсия.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
кадом гузариш иҷозат дорад ва кадом не, чаро «ҳал шуд» бе далел қабул
намешавад, чаро ҳамон корбар ислоҳи худро қабул карда наметавонад, чаро
бастани нуқс пеш аз тасдиқ манъ аст ва чаро рамзи чопшаванда ҳеҷ маълумоти
домен дар худ надорад.

**Дар бораи URL.** Ин файл URLconf-и ХУСУСИ худро НАДОРАД ва маркери
ивазкунандаи URLconf-ро (ниг. ``tests/test_construction_routing.py``) истифода
намебарад. Ҳамаи роҳҳо аз ``ROOT_URLCONF``-и ВОҚЕИИ барнома тавассути
``django.urls.reverse`` бо ``basename``-и router (``construction-defect``)
гирифта мешаванд. Сабаб: URLconf-и маҳаллӣ routing-и production-ро пинҳон
мекард — 725 тест сабз буд, дар ҳоле ки endpoint дар браузер 500 медод. Бо
``reverse`` ҳар тағйири роҳ ё номи action фавран ҳамин ҷо сурх мешавад.

**Дар бораи import-и моделҳои ҳамсоя.** ``ConstructionDefect`` ба ``Inspection``
(5.6) ва ``ConstructionTask`` (5.3) истиноди lazy (сатрӣ) дорад. Ҳарду модул
ОШКОРО ворид мешаванд, то истинод дар ҲАР тартиби боркунӣ ҳал шавад ва
вобастагии байнидоменӣ дар худи тест дида шавад, на дар хатои норавшани
``fields.E300``.
"""

from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace

import pytest
from django.db import IntegrityError, transaction
from django.urls import reverse
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err

# Ҳатман ПЕШ аз ``views_defect`` меистанд — ниг. docstring-и модул.
from apps.construction import models_inspection as _models_inspection  # noqa: F401
from apps.construction import models_task as _models_task  # noqa: F401
from apps.construction import services_defect as services
from apps.construction.models import (
    ConstructionLocation,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
)
from apps.construction.models_defect import (
    ConstructionDefect,
    DefectAssignment,
    DefectComment,
    DefectEvidence,
    DefectSeverity,
    DefectStatus,
    DefectVerification,
)
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project

pytestmark = [pytest.mark.django_db]

#: Роҳи ВОҚЕИИ production, аз ``ROOT_URLCONF`` гирифта шудааст (ниг. docstring).
#: Ҳамаи роҳҳои detail/action аз ҳамин реша сохта мешаванд, бинобар ин кӯчонидани
#: сабти router фавран дар ҳамаи тестҳо дида мешавад.
URL = reverse("construction-defect-list")

S = DefectStatus

#: Маҷмӯи пурраи иҷозатҳои сохтмон барои амалҳои муқаррарии тест.
FULL_CODES = [
    "construction.view",
    "construction.manage",
    "construction.assign",
    "construction.approve",
    "construction.archive",
]
#: Прораб: кор мекунад, вале қабул ва бойгонӣ карда наметавонад.
WORKER_CODES = ["construction.view", "construction.manage", "construction.assign"]

#: Ҳамаи ҷуфтҳои ИҶОЗАТДОДАШУДАи матритса — дастӣ навишта шудааст, то тағйири
#: тасодуфии ``DEFECT_TRANSITIONS`` фавран дида шавад.
EXPECTED_MATRIX = {
    S.OPEN: {S.ASSIGNED, S.IN_PROGRESS, S.REJECTED, S.CANCELLED},
    S.ASSIGNED: {S.IN_PROGRESS, S.READY_FOR_REVIEW, S.OPEN, S.REJECTED, S.CANCELLED},
    S.IN_PROGRESS: {S.READY_FOR_REVIEW, S.RESOLVED, S.ASSIGNED, S.REJECTED, S.CANCELLED},
    S.READY_FOR_REVIEW: {S.RESOLVED, S.IN_PROGRESS, S.REJECTED, S.CANCELLED},
    S.RESOLVED: {S.VERIFIED, S.REOPENED, S.REJECTED},
    S.VERIFIED: {S.REOPENED},
    S.REOPENED: {S.ASSIGNED, S.IN_PROGRESS, S.REJECTED, S.CANCELLED},
    S.REJECTED: {S.REOPENED},
    S.CANCELLED: set(),
}

#: Ҳамаи ҳолатҳо — калидҳои ҳамон literal-и ДАСТӢ, на ``DefectStatus.choices``.
#: Агар ба модел ҳолати нав илова шаваду ба ин ҷо не,
#: ``test_hand_written_matrix_covers_every_model_status`` фавран сурх мешавад.
ALL_STATUSES = tuple(EXPECTED_MATRIX)

#: Ҷуфтҳои МАНЪшуда = ҳамаи ҷуфтҳои имконпазир МИНУС literal-и болоӣ.
#: Маҳз ин рӯйхат матритсаро ВОҚЕАН месанҷад: literal аз ``services`` гирифта
#: НАМЕШАВАД, бинобар ин хомӯш кардани ``_assert_transition`` даҳҳо тестро сурх
#: мекунад, на онки ҳама сабз монанд.
FORBIDDEN_PAIRS = [
    (source, target)
    for source in ALL_STATUSES
    for target in ALL_STATUSES
    if target not in EXPECTED_MATRIX[source]
]

#: Ҳолатҳое, ки endpoint-и МАХСУС надоранд — гузариши онҳо аз ``status`` меравад.
GENERIC_TARGETS = (S.OPEN, S.IN_PROGRESS, S.READY_FOR_REVIEW, S.REJECTED, S.CANCELLED)

#: Ҷуфтҳои ИҶОЗАТДОДАШУДАи endpoint-и умумӣ — санҷиши тарафи муқобил:
#: матритса набояд аз ҳад ЗИЁД маҳдуд бошад, вагарна кор дар сайт меистад.
ALLOWED_GENERIC_PAIRS = [
    (source, target)
    for source in ALL_STATUSES
    for target in GENERIC_TARGETS
    if target in EXPECTED_MATRIX[source]
]

#: ЯГОНА ҷуфти манъшуда, ки хатогӣ намедиҳад: азнавтаъинкунӣ ГУЗАРИШ нест —
#: `assign` масъулро иваз мекунад ва ҳолатро даст намезанад (ниг.
#: ``assign_defect``). Барои ҳамин ин ҷо на хато, балки «ҳолат тағйир наёфт»
#: санҷида мешавад.
REASSIGNMENT_PAIR = (S.ASSIGNED, S.ASSIGNED)

_SEQ = {"n": 0}


def _next() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member_with_permissions(company, user, codes, *, role_code=None):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо (нақши фармоишӣ)."""
    role_code = role_code or f"custom{_next()}"
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def _plain_member(company, user):
    """Узви бе ягон иҷозати сохтмон (барои санҷиши 403)."""
    return _member_with_permissions(company, user, [])


def _project(company, *, name=None):
    tag = f"P{_next()}"
    return Project.objects.create(company=company, name=name or tag, code=tag)


def _location(company, project, *, label="Блоки A"):
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.PROJECT,
        label=label,
    )


def _defect(company, project, location, actor, **extra):
    """Нуқсро тавассути ҲАМОН қабати service месозад (на bypass-и ORM)."""
    return services.create_defect(
        company=company,
        project=project,
        location=location,
        title=extra.pop("title", "Тарқиши девор"),
        actor=actor,
        **extra,
    )


def _allow_all(_code: str) -> bool:
    return True


def _to_in_progress(defect, actor):
    """Нуқсро ба ``in_progress`` мебарад (омодасозии тестҳои ҳал/қабул)."""
    defect, _history = services.change_defect_status(
        defect,
        to_status=S.IN_PROGRESS,
        expected_version=defect.row_version,
        actor=actor,
        has_permission=_allow_all,
    )
    return defect


def _to_resolved(defect, actor, *, note="Ислоҳ карда шуд, сурат замима"):
    defect = _to_in_progress(defect, actor)
    defect, _history = services.resolve_defect(
        defect,
        expected_version=defect.row_version,
        actor=actor,
        note=note,
        has_permission=_allow_all,
    )
    return defect


def _to_verified(defect, resolver, verifier):
    defect = _to_resolved(defect, resolver)
    defect, _verification = services.verify_defect(
        defect,
        expected_version=defect.row_version,
        actor=verifier,
        passed=True,
        has_permission=_allow_all,
    )
    return defect


def _to_archived(defect, actor):
    """Нуқси БАСТАро ба бойгонӣ мебарад."""
    return services.archive_defect(
        defect,
        expected_version=defect.row_version,
        actor=actor,
        has_permission=_allow_all,
    )


def _defect_in_status(env, status):
    """Нуқсеро дар ҳолати ХОСТАШУДА месозад — танҳо аз роҳи қабати service.

    Ҳар як ҳолати матритса бояд воқеан сохта шавад, вагарна «санҷиши матритса»
    ба ҷои рафтори воқеӣ танҳо як dict-ро месанҷид.
    """
    defect = _defect(env.company, env.project, env.location, env.foreman)
    if status == S.OPEN:
        return defect
    if status == S.ASSIGNED:
        defect, _assignment = services.assign_defect(
            defect,
            assignee=env.inspector,
            expected_version=defect.row_version,
            actor=env.foreman,
            has_permission=_allow_all,
        )
        return defect
    if status in (S.REJECTED, S.CANCELLED):
        defect, _history = services.change_defect_status(
            defect,
            to_status=status,
            expected_version=defect.row_version,
            actor=env.foreman,
            reason="сабаби омодасозӣ",
            has_permission=_allow_all,
        )
        return defect

    defect = _to_in_progress(defect, env.foreman)
    if status == S.IN_PROGRESS:
        return defect
    if status == S.READY_FOR_REVIEW:
        defect, _history = services.change_defect_status(
            defect,
            to_status=S.READY_FOR_REVIEW,
            expected_version=defect.row_version,
            actor=env.foreman,
            has_permission=_allow_all,
        )
        return defect

    defect, _history = services.resolve_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.foreman,
        note="Ислоҳ карда шуд",
        has_permission=_allow_all,
    )
    if status == S.RESOLVED:
        return defect

    defect, _verification = services.verify_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        passed=True,
        has_permission=_allow_all,
    )
    if status == S.VERIFIED:
        return defect
    if status == S.REOPENED:
        defect, _history = services.reopen_defect(
            defect,
            expected_version=defect.row_version,
            actor=env.inspector,
            reason="аз нав кушода шуд",
            has_permission=_allow_all,
        )
        return defect
    raise AssertionError(f"ҳолати нашинохта: {status}")


def _attempt_transition(env, defect, to_status):
    """Гузаришро аз ҲАМОН endpoint-и API мекӯшад, ки масъули ин ҳолат аст.

    Кӯшиш маҳз аз рӯи HTTP меравад, на аз функсияи service: сӯрохи Phase 4.5
    маҳз дар он ҷо буд, ки санҷиш то қабати воқеии дархост нарасида буд.
    """
    version = defect.row_version
    if to_status == S.ASSIGNED:
        return env.client.post(
            f"{URL}{defect.pk}/assign/",
            {"assigned_to": str(env.inspector.pk), "expected_version": version},
            format="json",
        )
    if to_status == S.RESOLVED:
        return env.client.post(
            f"{URL}{defect.pk}/resolve/",
            {"note": "Ислоҳ карда шуд", "expected_version": version},
            format="json",
        )
    if to_status == S.VERIFIED:
        # Тасдиқкунанда ҳатман шахси ДИГАР аст, вагарна ба ҷои хатои матритса
        # хатои «худқабулкунӣ» мебаромад ва санҷиш маънои дигар мегирифт.
        return env.inspector_client.post(
            f"{URL}{defect.pk}/verify/",
            {"passed": True, "expected_version": version},
            format="json",
        )
    if to_status == S.REOPENED:
        return env.client.post(
            f"{URL}{defect.pk}/reopen/",
            {"reason": "сабаби бозкушоӣ", "expected_version": version},
            format="json",
        )
    return env.client.post(
        f"{URL}{defect.pk}/status/",
        {"to_status": to_status, "reason": "сабаби гузариш", "expected_version": version},
        format="json",
    )


def _error(response):
    return response.json()["error"]


@pytest.fixture
def env(make_company, make_user, auth_client):
    """Муҳити пойгоҳ: ширкат, лоиҳа, ҷойгиршавӣ ва ду корбари ҳуқуқдор."""
    company, owner, _membership = make_company("Defect LLC", slug=f"defect-{_next()}")
    project = _project(company, name="Лоиҳаи истиқоматӣ")
    location = _location(company, project)

    foreman = make_user(f"foreman{_next()}@example.com")
    _member_with_permissions(company, foreman, FULL_CODES)
    inspector = make_user(f"inspector{_next()}@example.com")
    _member_with_permissions(company, inspector, FULL_CODES)

    # *** ЧАРО ТАЪИНОТИ ЛОИҲА ЛОЗИМ АСТ ***
    # ``FULL_CODES`` ҳамаи иҷозатҳои НУҚСро медиҳад, вале ``project.view_all``-ро
    # НЕ — ва аз лаҳзаи ба кор даромадани доираи ЛОИҲА корбари бе
    # ``ConstructionRoleAssignment`` доираи ``()`` мегирад, яъне ҳар нуқс
    # барояш 404 мешавад. Ин fixture ЯГОНА лоиҳа дорад ва саволи ҳамаи
    # тестҳояш «оё ИҶОЗАТ ҳаст?» мебошад, на «оё лоиҳа аз они ӯст?» —
    # бинобар ин ҳарду корбар ба ҳамон лоиҳа таъин мешаванд ва доира ҳеҷ
    # чизро пинҳон намекунад.
    #
    # *** ЧАРО МАҲЗ ``FOREMAN`` ВА ``SAFETY_OFFICER`` ***
    # Огоҳиномаи нуқси КРИТИКӢ маҳз ба се нақш меравад: ``PROJECT_MANAGER``,
    # ``SITE_MANAGER``, ``QUALITY_INSPECTOR``. Агар доира бо яке аз онҳо
    # кушода мешуд, ҳар тести огоҳинома як гирандаи ИЛОВАГӢ мегирифт ва
    # рақамҳои он бе ҳеҷ алоқа ба ин тағйирот меларзиданд. Ду нақши берун аз
    # он рӯйхат доираро мекушоянд ва ба ҳисоби огоҳинома ҳеҷ дахл надоранд.
    for user, role in (
        (foreman, ConstructionRoleAssignment.Role.FOREMAN),
        (inspector, ConstructionRoleAssignment.Role.SAFETY_OFFICER),
    ):
        ConstructionRoleAssignment.objects.create(
            company=company, project=project, user=user, role=role
        )

    return SimpleNamespace(
        company=company,
        owner=owner,
        project=project,
        location=location,
        foreman=foreman,
        inspector=inspector,
        client=auth_client(foreman, company),
        inspector_client=auth_client(inspector, company),
    )


@pytest.fixture
def other(make_company, make_user, auth_client):
    """Ширкати БЕГОНА — барои ҳамаи санҷишҳои изолятсия."""
    company, owner, _membership = make_company("Rival LLC", slug=f"rival-{_next()}")
    project = _project(company)
    location = _location(company, project)
    return SimpleNamespace(
        company=company,
        owner=owner,
        project=project,
        location=location,
        client=auth_client(owner, company),
    )


# =============================================================================
# 0. Қарордоди routing — ҳамаи роҳҳои поён воқеӣ мебошанд
# =============================================================================
#: Ҳар суффикси action, ки тестҳои ин файл мезананд → (метод, номи action-и view).
#: Литерал ДАСТӢ навишта шудааст: агар ``urls.py`` ё ``url_path``-и view иваз
#: шавад, ин ҷо сурх мешавад, на он ки даҳҳо тест «404»-и норавшан гиранд.
ACTION_ROUTES = {
    "": ("get", "retrieve"),
    "assign/": ("post", "assign"),
    "resolve/": ("post", "resolve"),
    "verify/": ("post", "verify"),
    "reopen/": ("post", "reopen"),
    "status/": ("post", "change_status"),
    "archive/": ("post", "archive"),
    "history/": ("get", "history"),
    "comments/": ("get", "comments"),
    "evidence/": ("get", "evidence"),
    "allowed-actions/": ("get", "allowed_actions"),
}

_SAMPLE_PK = "00000000-0000-0000-0000-000000000001"


@pytest.mark.parametrize(("suffix", "expected"), sorted(ACTION_ROUTES.items()))
def test_defect_action_paths_resolve_in_the_real_urlconf(suffix, expected):
    """Ҳар роҳи ин файл дар URLconf-и ВОҚЕӢ ҳал мешавад ва ба action-и мавҷуд мерасад.

    Маҳз ин санҷиш камбудии Phase 4.5/WBS-ро мегирад: роҳ метавонад ҳал шавад,
    вале ба номи action-и НАМАВҶУД васл бошад — он гоҳ production
    ``AttributeError`` медиҳад, дар ҳоле ки тест бо URLconf-и худӣ сабз аст.
    """
    from django.urls import resolve

    from apps.construction.views_defect import ConstructionDefectViewSet

    method, action = expected
    match = resolve(f"{URL}{_SAMPLE_PK}/{suffix}")
    assert match.func.cls is ConstructionDefectViewSet
    assert match.func.actions[method] == action
    assert hasattr(ConstructionDefectViewSet, action)


def test_defect_list_and_by_code_paths_resolve_in_the_real_urlconf():
    """Роҳи рӯйхат ва роҳи регулярии ``by-code`` низ воқеӣ мебошанд."""
    from django.urls import resolve

    from apps.construction.views_defect import ConstructionDefectViewSet

    listing = resolve(URL)
    assert listing.func.cls is ConstructionDefectViewSet
    assert listing.func.actions["get"] == "list"
    assert listing.func.actions["post"] == "create"

    by_code = resolve(f"{URL}by-code/D-ABCDEFGH/")
    assert by_code.func.cls is ConstructionDefectViewSet
    assert by_code.func.actions["get"] == "by_code"
    assert by_code.kwargs["short_code"] == "D-ABCDEFGH"


# =============================================================================
# 1. Рамзи кӯтоҳ
# =============================================================================
def test_short_code_generated_with_prefix_and_safe_alphabet(env):
    """Рамз префикс дорад ва аломатҳои ошуфта (I/O/0/1) надорад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    assert defect.short_code.startswith("D-")
    body = defect.short_code.removeprefix("D-")
    assert len(body) == services.SHORT_CODE_RANDOM_LENGTH
    assert set(body) <= set(services.SHORT_CODE_ALPHABET)
    assert not (set(body) & set("IO01"))


def test_short_codes_are_unique_within_company(env):
    """Даҳ нуқс — даҳ рамзи гуногун."""
    codes = {
        _defect(env.company, env.project, env.location, env.foreman).short_code for _ in range(10)
    }
    assert len(codes) == 10


def test_short_code_carries_no_domain_data(env):
    """Рамз коди лоиҳа, номи ҷой ва UUID-ро дар худ надорад.

    Коғази ба девор часпида набояд ба ҳар раҳгузар сохтори лоиҳаро гӯяд.
    """
    project = _project(env.company, name="Секретный Проект")
    location = _location(env.company, project, label="Блоки B / ошёнаи 3")
    defect = _defect(env.company, project, location, env.foreman, title="Дари вайрон")
    body = defect.short_code.removeprefix("D-")
    assert project.code.upper() not in body
    assert "BLOK" not in body
    assert str(defect.pk)[:8].upper() not in body


def test_short_code_unique_constraint_is_per_company(env, other):
    """Ҳамон рамз дар ду ширкат мумкин, дар як ширкат — не."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    twin = _defect(other.company, other.project, other.location, other.owner)
    twin.short_code = defect.short_code
    twin.save(update_fields=["short_code"])  # ширкати дигар — иҷозат

    with pytest.raises(IntegrityError), transaction.atomic():
        ConstructionDefect.objects.create(
            company=env.company,
            project=env.project,
            location=env.location,
            title="Такрори рамз",
            short_code=defect.short_code,
        )


def test_source_links_are_optional_and_point_to_sibling_domains(env):
    """``source_inspection``/``source_task`` ихтиёрӣ ва ба моделҳои дуруст."""
    inspection_field = ConstructionDefect._meta.get_field("source_inspection")
    task_field = ConstructionDefect._meta.get_field("source_task")
    assert inspection_field.null is True
    assert task_field.null is True
    assert inspection_field.related_model.__name__ == "Inspection"
    assert task_field.related_model.__name__ == "ConstructionTask"

    defect = _defect(env.company, env.project, env.location, env.foreman)
    assert defect.source_inspection is None
    assert defect.source_task is None


# =============================================================================
# 2. Матритсаи гузариш
# =============================================================================
def test_transition_matrix_matches_hand_written_snapshot():
    """Матритса дастӣ такрор шудааст — тағйири тасодуфӣ фавран дида мешавад."""
    actual = {status: set(targets) for status, targets in services.DEFECT_TRANSITIONS.items()}
    assert actual == {status: set(targets) for status, targets in EXPECTED_MATRIX.items()}


def test_hand_written_matrix_covers_every_model_status():
    """Literal-и дастӣ ҳамаи ҳолатҳои моделро дар бар мегирад.

    Бе ин санҷиш ҳолати нави модел аз гашти манъкунӣ берун мемонд ва «ҳамаи
    ҷуфтҳои дигар манъанд» дурӯғ мешуд.
    """
    assert set(ALL_STATUSES) == {value for value, _label in DefectStatus.choices}
    assert len(FORBIDDEN_PAIRS) == len(ALL_STATUSES) ** 2 - sum(
        len(targets) for targets in EXPECTED_MATRIX.values()
    )


@pytest.mark.parametrize(("from_status", "to_status"), FORBIDDEN_PAIRS)
def test_forbidden_transition_is_refused_end_to_end(env, from_status, to_status):
    """ҲАР ҷуфти берун аз literal-и дастӣ аз API рад мешавад ва ҳолатро намеканад.

    Ин ягона санҷишест, ки матритсаро ВОҚЕАН иҷро мекунад: нуқс дар ҳолати
    воқеӣ сохта мешавад, дархости воқеии HTTP меравад ва баъд ҳам ҳолати сатр
    ва ҳам набудани сатри таърих санҷида мешавад.
    """
    defect = _defect_in_status(env, from_status)
    assert defect.status == from_status

    response = _attempt_transition(env, defect, to_status)

    if (from_status, to_status) == REASSIGNMENT_PAIR:
        # Азнавтаъинкунӣ — на гузариш; ниг. шарҳи ``REASSIGNMENT_PAIR``.
        assert response.status_code == 200
    else:
        assert response.status_code == 422, (from_status, to_status, response.content)
        assert _error(response)["code"] == "defect_transition_invalid"

    defect.refresh_from_db()
    assert defect.status == from_status
    assert not ConstructionStatusHistory.objects.filter(
        entity_type=services.ENTITY,
        entity_id=defect.pk,
        from_status=from_status,
        to_status=to_status,
    ).exists()


@pytest.mark.parametrize(("from_status", "to_status"), ALLOWED_GENERIC_PAIRS)
def test_allowed_generic_transition_is_accepted_end_to_end(env, from_status, to_status):
    """Ҳар ҷуфти ИҶОЗАТДОДАШУДАи endpoint-и умумӣ воқеан кор мекунад.

    Тарафи муқобили гашти манъкунӣ: матритсаи «ҳама чиз манъ» ҳам ҳамаи
    санҷишҳои манъро мегузаронд, вале кори сайтро мебаст.
    """
    defect = _defect_in_status(env, from_status)
    response = env.client.post(
        f"{URL}{defect.pk}/status/",
        {
            "to_status": to_status,
            "reason": "сабаби гузариш",
            "expected_version": defect.row_version,
        },
        format="json",
    )
    assert response.status_code == 200, (from_status, to_status, response.content)
    assert response.json()["status"] == to_status

    defect.refresh_from_db()
    assert defect.status == to_status
    assert ConstructionStatusHistory.objects.filter(
        entity_type=services.ENTITY,
        entity_id=defect.pk,
        from_status=from_status,
        to_status=to_status,
    ).exists()


def test_cancelled_is_terminal(env):
    """Аз ``cancelled`` ягон роҳ нест — нуқси нав сохта мешавад."""
    assert services.allowed_status_targets(S.CANCELLED) == frozenset()


@pytest.mark.parametrize(
    "to_status",
    [S.RESOLVED, S.VERIFIED, S.REOPENED, S.ASSIGNED],
)
def test_generic_status_endpoint_rejects_dedicated_targets(env, to_status):
    """Ҳолатҳои дорои endpoint-и махсус аз ``status`` намегузаранд."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/status/",
        {"to_status": to_status, "reason": "кӯшиши убур", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "defect_transition_invalid"
    assert body["details"]["reason"] == "dedicated_endpoint_required"


def test_blocked_transition_returns_422_with_allowed_list(env):
    """Гузариши манъшуда коди устувор ва рӯйхати иҷозатҳоро бармегардонад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman),
        env.foreman,
        env.inspector,
    )
    response = env.client.post(
        f"{URL}{defect.pk}/status/",
        {"to_status": S.IN_PROGRESS, "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "defect_transition_invalid"
    assert body["details"]["from"] == S.VERIFIED
    assert body["details"]["allowed"] == [S.REOPENED]


def test_allowed_actions_lists_requirements(env):
    """``allowed-actions`` талаботи ҳар гузаришро ошкоро мегӯяд."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.get(f"{URL}{defect.pk}/allowed-actions/")
    assert response.status_code == 200
    items = {item["to_status"]: item for item in response.json()}
    assert set(items) == {S.ASSIGNED, S.IN_PROGRESS, S.REJECTED, S.CANCELLED}
    assert items[S.REJECTED]["requires_reason"] is True
    assert items[S.REJECTED]["required_permission"] == "construction.approve"
    assert items[S.ASSIGNED]["action"] == "assign"


def test_reason_is_required_for_cancellation(env):
    """``cancelled`` бе сабаб қабул намешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/status/",
        {"to_status": S.CANCELLED, "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 400
    assert _error(response)["details"]["field"] == "reason"


# =============================================================================
# 3. CRUD ва изолятсияи tenant
# =============================================================================
def test_create_defect_starts_open_with_code(env):
    """Нуқси нав ҳамеша ``open`` аст ва рамзи худро дорад."""
    response = env.client.post(
        URL,
        {
            "project": str(env.project.pk),
            "location": str(env.location.pk),
            "title": "Тарқиши сутун",
            "severity": DefectSeverity.HIGH,
            "category": "structural",
        },
        format="json",
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == S.OPEN
    assert body["short_code"].startswith("D-")
    assert body["severity"] == DefectSeverity.HIGH


def test_create_rejects_location_from_another_project(env):
    """Ҷойгиршавии лоиҳаи дигари ҲАМОН ширкат — 422."""
    foreign_project = _project(env.company)
    foreign_location = _location(env.company, foreign_project)
    response = env.client.post(
        URL,
        {
            "project": str(env.project.pk),
            "location": str(foreign_location.pk),
            "title": "Ҷои нодуруст",
        },
        format="json",
    )
    assert response.status_code == 422
    assert _error(response)["code"] == "construction_location_invalid"


def test_create_rejects_cross_tenant_project(env, other):
    """Лоиҳаи ширкати дигар — 404, на 403 ва на 422."""
    response = env.client.post(
        URL,
        {
            "project": str(other.project.pk),
            "location": str(env.location.pk),
            "title": "Лоиҳаи бегона",
        },
        format="json",
    )
    assert response.status_code == 404
    assert _error(response)["code"] == "construction_wrong_tenant"


def test_list_is_scoped_to_company(env, other):
    """Рӯйхат нуқси ширкати дигарро НАМЕНАМОЯД."""
    mine = _defect(env.company, env.project, env.location, env.foreman)
    theirs = _defect(other.company, other.project, other.location, other.owner)
    response = env.client.get(URL)
    assert response.status_code == 200
    ids = {row["id"] for row in response.json()["results"]}
    assert str(mine.pk) in ids
    assert str(theirs.pk) not in ids


def test_retrieve_cross_tenant_returns_404(env, other):
    """UUID-и бегона 404 медиҳад — мавҷудияти он ошкор намешавад."""
    theirs = _defect(other.company, other.project, other.location, other.owner)
    assert env.client.get(f"{URL}{theirs.pk}/").status_code == 404


def test_mutation_on_cross_tenant_defect_returns_404(env, other):
    """Гузариши ҳолат дар нуқси бегона ҳам 404 аст, на 403."""
    theirs = _defect(other.company, other.project, other.location, other.owner)
    response = env.client.post(
        f"{URL}{theirs.pk}/status/",
        {"to_status": S.IN_PROGRESS, "expected_version": theirs.row_version},
        format="json",
    )
    assert response.status_code == 404


def test_delete_is_not_allowed(env):
    """``DELETE`` умуман вуҷуд надорад — нуқс танҳо бойгонӣ мешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    assert env.client.delete(f"{URL}{defect.pk}/").status_code == 405


def test_patch_cannot_change_status(env):
    """``status`` дар ``PATCH`` умуман хонда намешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.patch(
        f"{URL}{defect.pk}/",
        {"status": S.VERIFIED, "title": "Сарлавҳаи нав", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == S.OPEN
    defect.refresh_from_db()
    assert defect.status == S.OPEN
    assert defect.title == "Сарлавҳаи нав"


def test_patch_requires_expected_version(env):
    """Набудани ``expected_version`` коди устувори худро медиҳад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.patch(f"{URL}{defect.pk}/", {"title": "Бе version"}, format="json")
    assert response.status_code == 400
    assert _error(response)["code"] == "expected_version_required"


def test_patch_with_stale_version_returns_409(env):
    """``expected_version``-и кӯҳна 409 медиҳад ва чизе тағйир намекунад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    stale = defect.row_version
    env.client.patch(
        f"{URL}{defect.pk}/", {"title": "Аввалин", "expected_version": stale}, format="json"
    )
    response = env.client.patch(
        f"{URL}{defect.pk}/", {"title": "Дуюмин", "expected_version": stale}, format="json"
    )
    assert response.status_code == 409
    assert _error(response)["code"] == "stale_version"
    defect.refresh_from_db()
    assert defect.title == "Аввалин"


# =============================================================================
# 4. Иҷозатҳо
# =============================================================================
def test_list_requires_view_permission(env, make_user, auth_client):
    """Бе ``construction.view`` рӯйхат 403 бо коди иҷозати лозимӣ медиҳад."""
    stranger = make_user(f"nobody{_next()}@example.com")
    _plain_member(env.company, stranger)
    response = auth_client(stranger, env.company).get(URL)
    assert response.status_code == 403
    assert _error(response)["details"]["required_permission"] == "construction.view"


def test_create_requires_manage_permission(env, make_user, auth_client):
    """Бинанда нуқс сохта наметавонад."""
    viewer = make_user(f"viewer{_next()}@example.com")
    _member_with_permissions(env.company, viewer, ["construction.view"])
    response = auth_client(viewer, env.company).post(
        URL,
        {"project": str(env.project.pk), "location": str(env.location.pk), "title": "Кӯшиш"},
        format="json",
    )
    assert response.status_code == 403
    assert _error(response)["details"]["required_permission"] == "construction.manage"


def test_assign_requires_assign_permission(env, make_user, auth_client):
    """Таъини масъул иҷозати ҶУДОГОНА мехоҳад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    worker = make_user(f"worker{_next()}@example.com")
    _member_with_permissions(env.company, worker, ["construction.view", "construction.manage"])
    response = auth_client(worker, env.company).post(
        f"{URL}{defect.pk}/assign/",
        {"assigned_to": str(env.inspector.pk), "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 403
    assert _error(response)["details"]["required_permission"] == "construction.assign"


def test_verify_requires_approve_permission(env, make_user, auth_client):
    """Прораб (бе ``construction.approve``) қабул карда наметавонад."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    worker = make_user(f"worker{_next()}@example.com")
    _member_with_permissions(env.company, worker, WORKER_CODES)
    response = auth_client(worker, env.company).post(
        f"{URL}{defect.pk}/verify/",
        {"passed": True, "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 403
    assert _error(response)["details"]["required_permission"] == "construction.approve"


def test_archive_requires_archive_permission(env, make_user, auth_client):
    """Бойгонӣ иҷозати ``construction.archive`` мехоҳад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    worker = make_user(f"worker{_next()}@example.com")
    _member_with_permissions(env.company, worker, WORKER_CODES)
    response = auth_client(worker, env.company).post(
        f"{URL}{defect.pk}/archive/",
        {"expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 403
    assert _error(response)["details"]["required_permission"] == "construction.archive"


def test_reject_requires_approve_permission(env, make_user, auth_client):
    """«Ин нуқс нест» қарори баландхатар аст — ``approve`` мехоҳад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    worker = make_user(f"worker{_next()}@example.com")
    _member_with_permissions(env.company, worker, WORKER_CODES)
    # ``WORKER_CODES`` иҷозати амали ``status``-ро медиҳад, бинобар ин дархост
    # то ``get_object`` мерасад — ва бе таъиноти лоиҳа он ҷо 404 мешуд. Тест
    # маҳз дарвозаи ``approve``-ро месанҷад, на доираро.
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=worker,
        role=ConstructionRoleAssignment.Role.CONTRACTOR,
    )
    response = auth_client(worker, env.company).post(
        f"{URL}{defect.pk}/status/",
        {
            "to_status": S.REJECTED,
            "reason": "Ин нуқс нест",
            "expected_version": defect.row_version,
        },
        format="json",
    )
    assert response.status_code == 403
    assert _error(response)["details"]["required_permission"] == "construction.approve"


def test_by_code_requires_authentication(env, api):
    """Рамз калид нест — кушодани он ҳатман auth мехоҳад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = api.get(f"{URL}by-code/{defect.short_code}/")
    assert response.status_code == 401


# =============================================================================
# 5. Таъини масъул
# =============================================================================
def test_assign_moves_open_defect_to_assigned(env):
    """Таъинот аз ``open`` ҳолатро ба ``assigned`` мебарад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/assign/",
        {
            "assigned_to": str(env.inspector.pk),
            "note": "Ҳафтаи оянда ислоҳ шавад",
            "expected_version": defect.row_version,
        },
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == S.ASSIGNED
    assert response.json()["assigned_to"] == str(env.inspector.pk)
    assert DefectAssignment.objects.filter(defect=defect, is_current=True).count() == 1


def test_reassign_keeps_status_and_closes_previous_assignment(env, make_user):
    """Азнавтаъинкунӣ ҳолатро ТАҒЙИР НАМЕДИҲАД, вале таърих месозад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    defect, _first = services.assign_defect(
        defect,
        assignee=env.inspector,
        expected_version=defect.row_version,
        actor=env.foreman,
        has_permission=_allow_all,
    )
    second_user = make_user(f"second{_next()}@example.com")
    _member_with_permissions(env.company, second_user, WORKER_CODES)
    defect, second = services.assign_defect(
        defect,
        assignee=second_user,
        expected_version=defect.row_version,
        actor=env.foreman,
        has_permission=_allow_all,
    )
    assert defect.status == S.ASSIGNED
    assert second.is_current is True
    assert DefectAssignment.objects.filter(defect=defect, is_current=True).count() == 1
    released = DefectAssignment.objects.get(defect=defect, assigned_to=env.inspector)
    assert released.is_current is False
    assert released.released_at is not None


def test_assign_rejects_user_from_another_company(env, other):
    """Масъули ширкати дигар — 404, на «таъин шуд»."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/assign/",
        {"assigned_to": str(other.owner.pk), "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 404
    assert _error(response)["code"] == "construction_wrong_tenant"


def test_assign_from_resolved_is_rejected(env):
    """Нуқси ҳалшуда аз нав таъин намешавад — аввал бозкушоӣ лозим."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/assign/",
        {"assigned_to": str(env.inspector.pk), "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 422
    assert _error(response)["code"] == "defect_transition_invalid"


def test_assign_with_stale_version_returns_409(env):
    """Қулфи optimistic дар ``assign`` низ амал мекунад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    stale = defect.row_version
    env.client.post(
        f"{URL}{defect.pk}/assign/",
        {"assigned_to": str(env.inspector.pk), "expected_version": stale},
        format="json",
    )
    response = env.client.post(
        f"{URL}{defect.pk}/assign/",
        {"assigned_to": str(env.foreman.pk), "expected_version": stale},
        format="json",
    )
    assert response.status_code == 409
    assert _error(response)["code"] == "stale_version"


# =============================================================================
# 6. «Ҳал шуд» — сиёсати далел
# =============================================================================
def test_resolve_without_evidence_or_note_is_rejected(env):
    """Нуқси бе ягон осор «ҳалшуда» ҳисоб намешавад."""
    defect = _to_in_progress(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman
    )
    response = env.client.post(
        f"{URL}{defect.pk}/resolve/",
        {"expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "defect_transition_invalid"
    assert body["details"]["reason"] == "evidence_or_note_required"


def test_resolve_with_note_records_comment_and_history(env):
    """Шарҳи ҳал ба timeline меафтад ва таърих сатр мегирад."""
    defect = _to_in_progress(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman
    )
    response = env.client.post(
        f"{URL}{defect.pk}/resolve/",
        {"note": "Сӯрох бо шпаклёвка пӯшонда шуд", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == S.RESOLVED
    assert response.json()["resolved_by"] == str(env.foreman.pk)
    assert DefectComment.objects.filter(defect=defect).count() == 1
    assert ConstructionStatusHistory.objects.filter(
        entity_type=services.ENTITY, entity_id=defect.pk, to_status=S.RESOLVED
    ).exists()


def test_resolve_with_after_evidence_needs_no_note(env):
    """Сурати «баъд» ҷои шарҳро мегирад."""
    defect = _to_in_progress(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman
    )
    services.request_evidence_upload(
        defect,
        kind=DefectEvidence.Kind.AFTER,
        filename="after.jpg",
        content_type="image/jpeg",
        size=2048,
        actor=env.foreman,
    )
    response = env.client.post(
        f"{URL}{defect.pk}/resolve/", {"expected_version": defect.row_version}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["status"] == S.RESOLVED


def test_resolve_with_stale_version_returns_409(env):
    """``resolve`` низ version-и воқеиро талаб мекунад."""
    defect = _to_in_progress(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman
    )
    response = env.client.post(
        f"{URL}{defect.pk}/resolve/",
        {"note": "Ислоҳ шуд", "expected_version": defect.row_version + 5},
        format="json",
    )
    assert response.status_code == 409
    assert _error(response)["code"] == "stale_version"


# =============================================================================
# 7. Қабул (verification)
# =============================================================================
def test_resolver_cannot_verify_own_fix(env):
    """Худқабулкунӣ манъ — маҳз барои ҳамин ``resolved_by`` ҷудо аст."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/verify/",
        {"passed": True, "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "defect_verification_required"
    assert body["details"]["reason"] == "self_verification_forbidden"


def test_other_user_can_verify_and_defect_becomes_verified(env):
    """Шахси дигар қабул мекунад — нуқс ``verified`` мешавад."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    response = env.inspector_client.post(
        f"{URL}{defect.pk}/verify/",
        {"passed": True, "note": "Санҷида шуд", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == S.VERIFIED
    assert body["verified_by"] == str(env.inspector.pk)
    assert body["verified_at"] is not None


def test_failed_verification_returns_defect_to_reopened(env):
    """Қабули номуваффақ нуқсро ба ``reopened`` бармегардонад."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    response = env.inspector_client.post(
        f"{URL}{defect.pk}/verify/",
        {"passed": False, "note": "Ҳанӯз тарқиш ҳаст", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == S.REOPENED
    assert body["reopened_count"] == 1
    assert body["resolved_by"] is None
    assert body["verified_at"] is None


def test_every_verification_attempt_is_recorded(env):
    """Ҳам кӯшиши номуваффақ ва ҳам муваффақ сабт мешаванд."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    defect, _first = services.verify_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        passed=False,
        note="рад шуд",
        has_permission=_allow_all,
    )
    defect = _to_resolved(defect, env.foreman)
    defect, second = services.verify_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        passed=True,
        has_permission=_allow_all,
    )
    attempts = list(
        DefectVerification.objects.filter(defect=defect)
        .order_by("attempt")
        .values_list("attempt", "passed")
    )
    assert attempts == [(1, False), (2, True)]
    assert second.resolved_by_id == env.foreman.pk


def test_verify_from_open_status_is_rejected(env):
    """Нуқси ҳанӯз ҳалнашуда қабул карда намешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.inspector_client.post(
        f"{URL}{defect.pk}/verify/",
        {"passed": True, "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 422
    assert _error(response)["code"] == "defect_transition_invalid"


# =============================================================================
# 8. Бозкушоӣ
# =============================================================================
def test_reopen_requires_reason(env):
    """Бозкушоӣ бе сабаб қабул намешавад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    response = env.client.post(
        f"{URL}{defect.pk}/reopen/", {"expected_version": defect.row_version}, format="json"
    )
    assert response.status_code == 400


def test_reopen_clears_resolution_and_counts(env):
    """Бозкушоӣ даври навро аз сифр сар мекунад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    response = env.client.post(
        f"{URL}{defect.pk}/reopen/",
        {"reason": "Тарқиш дубора пайдо шуд", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == S.REOPENED
    assert body["reopened_count"] == 1
    assert body["resolved_at"] is None
    assert body["verified_at"] is None


def test_reopen_reason_is_stored_in_history(env):
    """Сабаби бозкушоӣ дар таърих боқӣ мемонад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    services.reopen_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        reason="Кор сифати паст дорад",
        has_permission=_allow_all,
    )
    row = ConstructionStatusHistory.objects.get(
        entity_type=services.ENTITY, entity_id=defect.pk, to_status=S.REOPENED
    )
    assert row.reason == "Кор сифати паст дорад"
    assert row.from_status == S.VERIFIED


# =============================================================================
# 9. Бастан ва бойгонӣ
# =============================================================================
def test_archive_before_verification_is_rejected(env):
    """Нуқси танҳо ``resolved`` баста намешавад — тасдиқ лозим."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/archive/", {"expected_version": defect.row_version}, format="json"
    )
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "defect_verification_required"
    assert body["details"]["status"] == S.RESOLVED


def test_archive_after_verification_succeeds(env):
    """Пас аз қабул бойгонӣ иҷозат аст."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    response = env.client.post(
        f"{URL}{defect.pk}/archive/", {"expected_version": defect.row_version}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["archived_at"] is not None


def test_archived_defect_hidden_from_default_list(env):
    """Нуқси бойгонӣ дар рӯйхати оддӣ намеояд, вале ҳеҷ гоҳ нест намешавад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    services.archive_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.foreman,
        has_permission=_allow_all,
    )
    default_ids = {row["id"] for row in env.client.get(URL).json()["results"]}
    assert str(defect.pk) not in default_ids

    included = env.client.get(f"{URL}?include_archived=true").json()["results"]
    assert str(defect.pk) in {row["id"] for row in included}
    assert ConstructionDefect.objects.filter(pk=defect.pk).exists()


def test_archive_of_cancelled_defect_is_allowed(env):
    """``cancelled`` низ ҳолати БАСТА аст — бойгонӣ мумкин."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    defect, _history = services.change_defect_status(
        defect,
        to_status=S.CANCELLED,
        expected_version=defect.row_version,
        actor=env.foreman,
        reason="Такрори нуқси дигар",
        has_permission=_allow_all,
    )
    archived = services.archive_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.foreman,
        has_permission=_allow_all,
    )
    assert archived.archived_at is not None


@pytest.mark.parametrize("closed_status", [S.VERIFIED, S.REJECTED])
def test_reopen_lifts_the_archive_and_returns_work_to_the_list(env, closed_status):
    """Бозкушоии нуқси БОЙГОНӢшуда бойгониро мебардорад.

    Бе ин, нуқс ба ҳолати КОРИИ ``reopened`` мегузашт ва ҳамзамон аз ҳамаи
    рӯйхатҳо нопадид мешуд: кори зинда хомӯшона гум мешавад — маҳз ҳамон
    фалокате, ки ``_assert_member`` барои таъинот пешгирӣ мекунад.
    """
    defect = _to_archived(_defect_in_status(env, closed_status), env.foreman)
    assert defect.archived_at is not None

    response = env.client.post(
        f"{URL}{defect.pk}/reopen/",
        {"reason": "Тарқиш дубора пайдо шуд", "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == S.REOPENED
    assert body["archived_at"] is None

    defect.refresh_from_db()
    assert defect.archived_at is None

    default_ids = {row["id"] for row in env.client.get(URL).json()["results"]}
    assert str(defect.pk) in default_ids
    open_ids = {row["id"] for row in env.client.get(f"{URL}?is_open=true").json()["results"]}
    assert str(defect.pk) in open_ids

    row = ConstructionStatusHistory.objects.get(
        entity_type=services.ENTITY, entity_id=defect.pk, to_status=S.REOPENED
    )
    assert row.metadata["unarchived"] is True


def test_reopen_of_live_defect_does_not_claim_unarchiving(env):
    """Нуқси ғайрибойгонӣ дар таърих «бойгонӣ бардошта шуд» намегирад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    services.reopen_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        reason="Тарқиш дубора пайдо шуд",
        has_permission=_allow_all,
    )
    row = ConstructionStatusHistory.objects.get(
        entity_type=services.ENTITY, entity_id=defect.pk, to_status=S.REOPENED
    )
    assert row.metadata["unarchived"] is False


def test_archiving_an_already_archived_defect_is_refused(env):
    """Бойгонии ТАКРОРӢ санаи воқеии бастани нуқсро аз нав менависад — манъ аст.

    Маҳз ҳамин сана дар акти таҳвил ва дар баҳси кафолат истифода мешавад.
    """
    defect = _to_archived(
        _to_verified(
            _defect(env.company, env.project, env.location, env.foreman),
            env.foreman,
            env.inspector,
        ),
        env.foreman,
    )
    first_archived_at = defect.archived_at
    version_before = defect.row_version

    response = env.client.post(
        f"{URL}{defect.pk}/archive/",
        {"expected_version": version_before},
        format="json",
    )
    assert response.status_code == 409
    body = _error(response)
    assert body["details"]["reason"] == "already_archived"

    defect.refresh_from_db()
    assert defect.archived_at == first_archived_at
    assert defect.row_version == version_before


def test_reopened_defect_can_be_archived_again_with_a_fresh_date(env):
    """Пас аз бозкушоӣ ва бастани нав бойгонӣ боз кор мекунад.

    Ҳимояи такрор набояд ба «як бор бойгонӣ — то абад» табдил ёбад.
    """
    defect = _to_archived(
        _to_verified(
            _defect(env.company, env.project, env.location, env.foreman),
            env.foreman,
            env.inspector,
        ),
        env.foreman,
    )
    first_archived_at = defect.archived_at
    defect, _history = services.reopen_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        reason="Тарқиш дубора пайдо шуд",
        has_permission=_allow_all,
    )
    defect = _to_resolved(defect, env.foreman)
    defect, _verification = services.verify_defect(
        defect,
        expected_version=defect.row_version,
        actor=env.inspector,
        passed=True,
        has_permission=_allow_all,
    )
    defect = _to_archived(defect, env.foreman)
    assert defect.archived_at is not None
    assert defect.archived_at != first_archived_at


# =============================================================================
# 10. Огоҳиномаи нуқси критикӣ
# =============================================================================
def test_critical_defect_notifies_project_roles(env):
    """Нуқси критикӣ ба нозири сифат ва мудири лоиҳа мерасад."""
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=env.inspector,
        role=ConstructionRoleAssignment.Role.QUALITY_INSPECTOR,
    )
    _defect(
        env.company,
        env.project,
        env.location,
        env.foreman,
        title="Сутун меларзад",
        severity=DefectSeverity.CRITICAL,
    )
    notifications = Notification.objects.filter(
        company=env.company, type=services.CRITICAL_NOTIFICATION_TYPE
    )
    assert notifications.count() == 1
    assert notifications.first().recipient_id == env.inspector.pk


def test_critical_defect_notifies_each_role_holder_exactly_once(
    env, django_capture_on_commit_callbacks
):
    """ЯК нуқси критикӣ → ба ҳар нақшдор ДАҚИҚАН ЯК огоҳинома.

    Сохтани нуқс ду роҳи мустақилро медавонд: ``notify_critical_defect``
    (мустақим, навъи ``construction.defect.critical``) ва қубури рӯйдод
    (``emit_defect`` → ``construction.defect.created``). Барои нуқси КРИТИКӢ
    ҳарду рӯйхати гиранда АЙНАН як буданд — ``PROJECT_MANAGER``,
    ``SITE_MANAGER``, ``QUALITY_INSPECTOR`` ва иҷрокунанда — бинобар ин мудири
    лоиҳа ду сатри огоҳинома ва ду мактуб мегирифт.

    ``django_capture_on_commit_callbacks(execute=True)`` ҲАТМӢ аст: бе он
    қубури рӯйдод дар тести транзаксионӣ умуман намедавад ва тест роҳи ДУЮМро
    намедид.
    """
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=env.inspector,
        role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )

    with django_capture_on_commit_callbacks(execute=True):
        _defect(
            env.company,
            env.project,
            env.location,
            env.foreman,
            title="Сутун меларзад",
            severity=DefectSeverity.CRITICAL,
        )

    rows = Notification.objects.filter(recipient=env.inspector, company=env.company)
    assert rows.count() == 1, [(row.type, row.title) for row in rows]
    # Маҳз паёми БАЛАНД мемонад, на «Нуқси нав»-и умумӣ.
    assert rows.first().type == services.CRITICAL_NOTIFICATION_TYPE


def test_critical_defect_never_reaches_a_user_outside_the_company(
    env, make_user, django_capture_on_commit_callbacks
):
    """Огоҳиномаи нуқси критикӣ аз дарвозаи УЗВИЯТ мегузарад.

    【КАМБУДИИ ВОҚЕӢ, КИ ИН ТЕСТ МЕБАНДАД】
    `notify_critical_defect` гирандагонро бо пурсиши ХОМИ
    `User.objects.filter(pk__in=…)` мегирифт — бе ҳеҷ пайванд ба `Membership`
    ва бе санҷиши `is_active`. Роҳи ҚУБУР ҳамон рӯйхатро аз `resolve_users`
    мегузаронад, ва docstring-и худи он сабабро ошкоро мегӯяд: майдонҳои ба
    монанди `assigned_to` дар сатҳи БАЗА ба tenant баста НЕСТАНД.

    Яъне як объект ду роҳ дошт ва ҳар яке сиёсати ДИГАРИ бехатарӣ — сатри
    вайроншуда ё воридоти нодуруст метавонист огоҳиномаи нуқси критикии як
    ширкатро ба корбари ширкати БЕГОНА расонад.
    """
    outsider = make_user()

    # Таъиноти нақш бо корбари БЕГОНА: дар сатҳи база ҳеҷ чиз онро манъ
    # намекунад — маҳз ҳамин ҳолати «сатри вайроншуда».
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=outsider,
        role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )

    with django_capture_on_commit_callbacks(execute=True):
        _defect(
            env.company,
            env.project,
            env.location,
            env.foreman,
            title="Девор дарз бардошт",
            severity=DefectSeverity.CRITICAL,
        )

    assert not Notification.objects.filter(recipient=outsider).exists(), (
        "огоҳиномаи нуқси критикӣ ба корбари берун аз ширкат расид"
    )


def test_non_critical_defect_sends_no_notification(env):
    """Нуқси оддӣ огоҳинома намефиристад — вагарна огоҳии воқеӣ гум мешуд."""
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=env.inspector,
        role=ConstructionRoleAssignment.Role.SITE_MANAGER,
    )
    _defect(env.company, env.project, env.location, env.foreman, severity=DefectSeverity.HIGH)
    assert not Notification.objects.filter(type=services.CRITICAL_NOTIFICATION_TYPE).exists()


def test_author_is_not_notified_about_own_defect(env):
    """Худи муаллиф огоҳинома намегирад."""
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=env.foreman,
        role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )
    _defect(
        env.company,
        env.project,
        env.location,
        env.foreman,
        severity=DefectSeverity.CRITICAL,
    )
    assert not Notification.objects.filter(recipient=env.foreman).exists()


def test_severity_escalation_to_critical_notifies_once(env):
    """Огоҳинома маҳз ҳангоми БОЛОРАВӢ меравад, на дар ҳар таҳрир."""
    ConstructionRoleAssignment.objects.create(
        company=env.company,
        project=env.project,
        user=env.inspector,
        role=ConstructionRoleAssignment.Role.PROJECT_MANAGER,
    )
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.patch(
        f"{URL}{defect.pk}/",
        {"severity": DefectSeverity.CRITICAL, "expected_version": defect.row_version},
        format="json",
    )
    assert response.status_code == 200
    defect.refresh_from_db()
    env.client.patch(
        f"{URL}{defect.pk}/",
        {"title": "Матни дигар", "expected_version": defect.row_version},
        format="json",
    )
    assert Notification.objects.filter(type=services.CRITICAL_NOTIFICATION_TYPE).count() == 1


# =============================================================================
# 11. Ҷустуҷӯ аз рӯи рамз
# =============================================================================
def test_by_code_returns_the_defect(env):
    """Рамзи чопшуда нуқсро мекушояд."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.get(f"{URL}by-code/{defect.short_code}/")
    assert response.status_code == 200
    assert response.json()["id"] == str(defect.pk)


def test_by_code_is_case_insensitive(env):
    """Рамз аз коғаз бо ҳарфи хурд ҳам хонда мешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.get(f"{URL}by-code/{defect.short_code.lower()}/")
    assert response.status_code == 200
    assert response.json()["short_code"] == defect.short_code


def test_by_code_of_other_company_returns_404(env, other):
    """Рамзи ширкати дигар 404 медиҳад — мавҷудияти он ошкор намешавад."""
    theirs = _defect(other.company, other.project, other.location, other.owner)
    response = env.client.get(f"{URL}by-code/{theirs.short_code}/")
    assert response.status_code == 404


def test_unknown_code_returns_404(env):
    """Рамзи номавҷуд ҳамон 404-и якхеларо медиҳад."""
    assert env.client.get(f"{URL}by-code/D-ZZZZZZZZ/").status_code == 404


# =============================================================================
# 12. Таърих ва аудит
# =============================================================================
def test_history_endpoint_returns_full_chain(env):
    """Ҳар гузариш сатри худро дар таърихи МУШТАРАК мегузорад."""
    defect = _to_verified(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman, env.inspector
    )
    response = env.client.get(f"{URL}{defect.pk}/history/")
    assert response.status_code == 200
    chain = [(row["from_status"], row["to_status"]) for row in response.json()]
    assert ("", S.OPEN) in chain
    assert (S.OPEN, S.IN_PROGRESS) in chain
    assert (S.IN_PROGRESS, S.RESOLVED) in chain
    assert (S.RESOLVED, S.VERIFIED) in chain


def test_history_rows_are_append_only(env):
    """Сатри таърих таҳрир намешавад — қарордоди муштараки модул."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    row = ConstructionStatusHistory.objects.filter(entity_id=defect.pk).first()
    row.to_status = S.VERIFIED
    with pytest.raises(ValueError):
        row.save(update_fields=["to_status"])


def test_audit_event_written_for_resolve(env):
    """Ҳар амали муҳим сатри аудити худро дорад."""
    defect = _to_resolved(_defect(env.company, env.project, env.location, env.foreman), env.foreman)
    assert AuditEvent.objects.filter(
        company=env.company, action=f"{services.ENTITY}.resolved", entity_id=str(defect.pk)
    ).exists()


# =============================================================================
# 13. Филтрҳо
# =============================================================================
def test_filter_by_multiple_severities(env):
    """`severity_in` — рӯйхати кории «муҳим ва критикӣ» дар ЯК дархост."""
    _defect(env.company, env.project, env.location, env.foreman, severity=DefectSeverity.LOW)
    high = _defect(
        env.company, env.project, env.location, env.foreman, severity=DefectSeverity.HIGH
    )
    critical = _defect(
        env.company, env.project, env.location, env.foreman, severity=DefectSeverity.CRITICAL
    )
    rows = env.client.get(f"{URL}?severity_in=high,critical").json()["results"]
    assert {row["id"] for row in rows} == {str(high.pk), str(critical.pk)}


def test_filter_overdue_excludes_closed_defects(env):
    """Нуқси басташуда ҳеҷ гоҳ «мӯҳлаташ гузашта» нест."""
    yesterday = timezone.localdate() - timedelta(days=1)
    late = _defect(env.company, env.project, env.location, env.foreman, due_date=yesterday)
    closed = _defect(env.company, env.project, env.location, env.foreman, due_date=yesterday)
    closed = _to_verified(closed, env.foreman, env.inspector)
    _defect(
        env.company,
        env.project,
        env.location,
        env.foreman,
        due_date=timezone.localdate() + timedelta(days=7),
    )
    rows = env.client.get(f"{URL}?overdue=true").json()["results"]
    assert {row["id"] for row in rows} == {str(late.pk)}


def test_filter_by_location(env):
    """Филтри ҷойгиршавӣ — «дар ин блок чӣ ҳаст»."""
    second_location = _location(env.company, env.project, label="Блоки B")
    here = _defect(env.company, env.project, env.location, env.foreman)
    _defect(env.company, env.project, second_location, env.foreman)
    rows = env.client.get(f"{URL}?location={env.location.pk}").json()["results"]
    assert {row["id"] for row in rows} == {str(here.pk)}


def test_search_by_short_code(env):
    """Ҷустуҷӯи матнӣ рамзро низ мебинад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    rows = env.client.get(f"{URL}?search={defect.short_code}").json()["results"]
    assert [row["id"] for row in rows] == [str(defect.pk)]


# =============================================================================
# 14. Шарҳ ва далел
# =============================================================================
def test_comment_can_be_added_and_listed(env):
    """Шарҳ сохта мешавад ва дар рӯйхати ҳамон нуқс пайдо мешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    created = env.client.post(
        f"{URL}{defect.pk}/comments/",
        {"body": "Бо муҳандис маслиҳат шуд"},
        format="json",
    )
    assert created.status_code == 201
    listed = env.client.get(f"{URL}{defect.pk}/comments/")
    assert [row["body"] for row in listed.json()] == ["Бо муҳандис маслиҳат шуд"]


def test_empty_comment_is_rejected(env):
    """Шарҳи холӣ қабул намешавад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.post(f"{URL}{defect.pk}/comments/", {"body": "   "}, format="json")
    assert response.status_code == 400


def test_evidence_file_is_always_private(env):
    """Ҳамаи файлҳои Phase 5 private мебошанд — сурати нуқс истисно нест."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    response = env.client.post(
        f"{URL}{defect.pk}/evidence/",
        {
            "kind": DefectEvidence.Kind.BEFORE,
            "filename": "before.jpg",
            "content_type": "image/jpeg",
            "size": 4096,
        },
        format="json",
    )
    assert response.status_code == 201
    evidence = DefectEvidence.objects.get(pk=response.json()["evidence"]["id"])
    assert evidence.file.is_private is True
    assert "upload" in response.json()


def test_evidence_of_another_defect_returns_404(env):
    """Далели нуқси дигар аз ин нуқс дастрас нест."""
    first = _defect(env.company, env.project, env.location, env.foreman)
    second = _defect(env.company, env.project, env.location, env.foreman)
    evidence, _presign = services.request_evidence_upload(
        second,
        kind=DefectEvidence.Kind.BEFORE,
        filename="b.jpg",
        content_type="image/jpeg",
        size=1024,
        actor=env.foreman,
    )
    response = env.client.get(f"{URL}{first.pk}/evidence/{evidence.pk}/download/")
    assert response.status_code == 404


def test_evidence_complete_marks_file_ready(env):
    """Пас аз ``complete`` файл ба ҳолати ``ready`` мегузарад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    evidence, _presign = services.request_evidence_upload(
        defect,
        kind=DefectEvidence.Kind.AFTER,
        filename="after.png",
        content_type="image/png",
        size=1024,
        actor=env.foreman,
    )
    response = env.client.post(
        f"{URL}{defect.pk}/evidence/{evidence.pk}/complete/", {}, format="json"
    )
    assert response.status_code == 200
    assert response.json()["file_status"] == "ready"


def _post_evidence(env, defect, *, kind=DefectEvidence.Kind.AFTER):
    return env.client.post(
        f"{URL}{defect.pk}/evidence/",
        {
            "kind": kind,
            "filename": "after.jpg",
            "content_type": "image/jpeg",
            "size": 4096,
        },
        format="json",
    )


@pytest.mark.parametrize("closed_status", [S.VERIFIED, S.REJECTED, S.CANCELLED])
def test_evidence_cannot_be_added_to_a_closed_defect(env, closed_status):
    """Далел бо бастани нуқс ЯХ мекунад.

    Далел ҳуҷҷати МОДДИИ кор аст: илова кардани сурати «баъд» ба нуқси
    қабулшуда/радшуда/бекоршуда маънои тағйир додани далели акти таҳвил пас аз
    имзо шуданашро дошт.
    """
    defect = _defect_in_status(env, closed_status)
    response = _post_evidence(env, defect)
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "business_rule_violation"
    assert body["details"]["reason"] == "defect_closed"
    assert body["details"]["status"] == closed_status
    # Файл ҳатто presign ҳам нашудааст — вагарна дар анбор партов мемонд.
    assert DefectEvidence.objects.filter(defect=defect).count() == 0


def test_evidence_cannot_be_added_to_an_archived_defect(env):
    """Нуқси бойгонӣшуда сабти МӮҲРШУДА аст."""
    defect = _to_archived(_defect_in_status(env, S.VERIFIED), env.foreman)
    response = _post_evidence(env, defect)
    assert response.status_code == 422
    assert _error(response)["details"]["reason"] == "defect_archived"
    assert DefectEvidence.objects.filter(defect=defect).count() == 0


def test_comment_cannot_be_added_to_an_archived_defect(env):
    """Ба сабти мӯҳршуда шарҳ ҳам илова намешавад."""
    defect = _to_archived(_defect_in_status(env, S.VERIFIED), env.foreman)
    # Шарҳи ҳангоми ``resolve`` навишташуда аллакай ҳаст — маҳз ҳамин рақам
    # набояд тағйир ёбад, вагарна санҷиш «сифр» -и тасодуфиро месанҷид.
    before = DefectComment.objects.filter(defect=defect).count()
    response = env.client.post(
        f"{URL}{defect.pk}/comments/",
        {"body": "Пас аз имзои акт навишта шуд"},
        format="json",
    )
    assert response.status_code == 422
    body = _error(response)
    assert body["code"] == "business_rule_violation"
    assert body["details"]["reason"] == "defect_archived"
    assert DefectComment.objects.filter(defect=defect).count() == before
    assert not DefectComment.objects.filter(
        defect=defect, body="Пас аз имзои акт навишта шуд"
    ).exists()


def test_comment_on_a_closed_but_not_archived_defect_is_deliberately_allowed(env):
    """Марзи ҚАСДӢ: то лаҳзаи бойгонӣ муҳокима кушода мемонад.

    Худи қарори бастан аксар вақт муҳокима талаб мекунад ва ``reason``-и
    бозкушоӣ маҳз ба ҳамон муҳокима такя мекунад. Бастани шарҳ дар ин лаҳза
    одамонро маҷбур мекард, ки нуқсро танҳо барои як ҷумла аз нав кушоянд.
    """
    defect = _defect_in_status(env, S.CANCELLED)
    response = env.client.post(
        f"{URL}{defect.pk}/comments/",
        {"body": "Бо муштарӣ мувофиқа шуд"},
        format="json",
    )
    assert response.status_code == 201
    assert DefectComment.objects.filter(defect=defect).count() == 1


# =============================================================================
# 15. Санҷиши мустақими қабати service
# =============================================================================
def test_service_rejects_location_of_foreign_company(env, other):
    """Ҷойгиршавии ширкати дигар аз қабати service намегузарад."""
    with pytest.raises(err.ConstructionWrongTenant):
        services.validate_location(env.company, project=env.project, location=other.location)


def test_service_requires_manage_permission_for_resolve(env):
    """Бе ``has_permission`` қабати service ҳам иҷозат намедиҳад."""
    defect = _to_in_progress(
        _defect(env.company, env.project, env.location, env.foreman), env.foreman
    )
    with pytest.raises(err.PermissionDenied):
        services.resolve_defect(
            defect,
            expected_version=defect.row_version,
            actor=env.foreman,
            note="Ислоҳ шуд",
            has_permission=lambda _code: False,
        )


def test_service_rejects_unknown_update_field(env):
    """Майдони ғайри-рӯйхат аз ``update_defect`` намегузарад."""
    defect = _defect(env.company, env.project, env.location, env.foreman)
    with pytest.raises(err.ValidationError):
        services.update_defect(
            defect,
            expected_version=defect.row_version,
            actor=env.foreman,
            status=S.VERIFIED,
        )
