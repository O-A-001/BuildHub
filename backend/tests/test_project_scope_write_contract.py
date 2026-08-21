"""Доираи ЛОИҲА дар роҳи НАВИШТ — ду СИНФИ холигоҳ ва гейтҳои онҳо.

*** ЧӢ ЧЕН ШУД (аудити мустақил, дар система ЗИНДА) ***

Доираи лоиҳа барои ``list``/``retrieve`` аллакай баста буд ва ҳамаи
``test_*_project_scope.py``-ҳо сабз буданд. Вале ду роҳи ПАҲЛУӢ кушода
монданд — ва ҳарду СИНФанд, на мисоли алоҳида::

    # СИНФИ А — амали `@action(detail=False)`-и мутатсионӣ
    GET   /api/v1/units/<воҳиди лоиҳаи бегона>/                      -> 404
    POST  /api/v1/units/bulk-update/ {"unit_ids": ["<ҳамон>"], …}    -> 200 updated=1
    GET   /api/v1/workforce/teams/<дастаи лоиҳаи бегона>/            -> 404
    POST  /api/v1/workforce/shifts/bulk-schedule/ {"team": "<ҳамон>"} -> 200, 4 баст

    # СИНФИ Б — FK дар сериализатори НАВИШТ
    GET   /api/v1/finance/budgets/<буҷети лоиҳаи бегона>/            -> 404
    POST  /api/v1/finance/budget-lines/ {"budget": "<ҳамон>", …}     -> 201
    POST  /api/v1/finance/invoice-lines/ {"invoice": "<бегона>", …}  -> 201
    # ҳисобномаи лоиҳаи бегона аз 0.00 ба 100.00 расид

Яъне ХОНДАН баста буд ва НАВИШТАН кушода.

*** ЧАРО ИН ФАЙЛ ГЕЙТ АСТ, НА РӮЙХАТИ МИСОЛҲО ***

Мисолҳоро ислоҳ кардан осон аст; синфро — не. Амали ГУРӮҲИИ фардо ва
сериализатори ГУРӮҲИИ фардо ҳамон холигоҳро аз нав месозанд, ва ҳеҷ тест
онро намебинад. Аз ин рӯ ин ҷо ду ГЕЙТ ҳаст, ки на рафтори мушаххас, балки
ҚОИДАро месанҷанд:

``test_every_mutating_list_action_of_a_project_scoped_viewset_is_declared``
    аз ``get_resolver()`` ҲАМАИ ``@action(detail=False)``-ҳои мутатсионии
    viewset-ҳои ``ProjectScopedViewSetMixin``-ро мешуморад ва талаб мекунад,
    ки ҳар яке дар ``SCOPED_LIST_ACTIONS`` бо МЕХАНИЗМИ ошкори доира эълон
    шуда бошад. Амали нав → тест СУРХ, то касе онро ошкоро ҳукм накунад.

``test_every_write_fk_to_a_project_scoped_model_is_project_scoped``
    маҷмӯи моделҳои «дар ХОНИШ ба лоиҳа маҳдуд»-ро аз ҳамон resolver
    мегирад ва талаб мекунад, ки ҳар ``TenantPrimaryKeyRelatedField``-и ба
    чунин модел ишоракунанда ``ProjectScopedPrimaryKeyRelatedField`` бошад.
    Қоида ЯК ҷумла аст: **агар хониш моделро ба лоиҳа маҳдуд кунад, навишт
    низ бояд маҳдуд кунад.** Гейт худаш нигоҳдорӣ мешавад — viewset-и нави
    лоиҳа-доира маҷмӯаро ХУДАШ васеъ мекунад.

Пас аз ҳар ду гейт худи РАФТОР дар сатҳи HTTP санҷида мешавад: ҳар шаш
камбудии дар боло ченшуда ин ҷо такрор мешавад ва ҷавоби дурустро талаб
мекунад.
"""

from __future__ import annotations

import datetime as dt
import inspect
from decimal import Decimal

import pytest
from django.urls import get_resolver
from rest_framework import serializers as drf_serializers

from apps.common.mixins import ProjectScopedViewSetMixin
from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.construction.models import ConstructionRoleAssignment
from apps.finance.models_budget import ProjectBudget
from apps.finance.models_estimate import Estimate, EstimateSection
from apps.finance.models_foundation import CostCategory, CostCode
from apps.finance.models_invoice import VendorInvoice
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit, UnitFeatureDefinition
from apps.workforce import services_worker
from apps.workforce.models_attendance import ShiftTemplate
from apps.workforce.models_org import WorkTeam, WorkTeamMember
from apps.workforce.models_worker import WorkerProfile

pytestmark = [pytest.mark.django_db, pytest.mark.security]

UNITS_BULK_UPDATE_URL = "/api/v1/units/bulk-update/"
UNITS_BULK_CREATE_URL = "/api/v1/units/bulk-create/"
UNITS_PUBLIC_BULK_URL = "/api/v1/units/public/bulk/"
FEATURE_UPSERT_URL = "/api/v1/unit-feature-values/upsert/"
SHIFT_BULK_SCHEDULE_URL = "/api/v1/workforce/shifts/bulk-schedule/"
BUDGET_LINES_URL = "/api/v1/finance/budget-lines/"
ESTIMATE_SECTIONS_URL = "/api/v1/finance/estimate-sections/"
ESTIMATE_ITEMS_URL = "/api/v1/finance/estimate-items/"
INVOICE_LINES_URL = "/api/v1/finance/invoice-lines/"


# =============================================================================
# ГЕЙТИ СИНФИ А — реестри амалҳои `detail=False`-и мутатсионӣ
# =============================================================================
#: ``"<view>.<action>" -> механизми доира``. Эълон ҲАТМИСТ: агар амали нав
#: пайдо шавад ва ин ҷо набошад, гейт сурх мешавад. Матн барои одам аст —
#: тест худи рафторро дар поён месанҷад.
SCOPED_LIST_ACTIONS: dict[str, str] = {
    "apps.properties.views.UnitViewSet.bulk_update": (
        "`project_scope=self.get_project_scope_ids()` -> `bulk.scoped_units()`; "
        "ҳам `unit_ids`, ҳам `filters` аз ҳамон queryset-и танг мебароянд."
    ),
    "apps.properties.views.UnitViewSet.bulk_create": (
        "`project_scope=…` -> бинои берун аз доира 404; ҳар сатр аз "
        "`UnitWriteSerializer`-и ба доира маҳдудшуда мегузарад."
    ),
    "apps.properties.views.UnitViewSet.public_bulk": (
        "`project_scope=…` -> `public_bulk._collect_profiles` танҳо воҳидҳои "
        "доираро мегирад; ID-и бегона ҳамон `unit_not_found`-ро мегирад."
    ),
    "apps.properties.feature_views.UnitFeatureValueViewSet.upsert": (
        "`UnitFeatureValueWriteSerializer.unit` = "
        "`ProjectScopedPrimaryKeyRelatedField(Unit, 'building__project_id')` -> 400."
    ),
    "apps.workforce.views_attendance.WorkShiftViewSet.bulk_schedule": (
        "`ShiftBulkScheduleSerializer.team/project` ба доира маҳдуданд (400), ва "
        "`services_attendance.bulk_schedule_team` доираро ТАКРОР месанҷад (404) — "
        "то даъватгари бе сериализатор низ гузашта натавонад."
    ),
    # Домени БЕГОНА (`apps/reservations/**`) — эълон ин ҷост, зеро гейт
    # ҳамаи viewset-ҳои лоиҳа-доираро мешуморад, на танҳо домени ин вазифаро.
    "apps.reservations.views.ReservationViewSet.holds": (
        "`HoldCreateSerializer.unit` = "
        "`ProjectScopedPrimaryKeyRelatedField(Unit, 'building__project_id')`."
    ),
}

_MUTATING = {"post", "put", "patch", "delete"}


def _view_classes() -> dict[str, type]:
    classes: dict[str, type] = {}

    def walk(patterns):
        for pattern in patterns:
            if hasattr(pattern, "url_patterns"):
                walk(pattern.url_patterns)
                continue
            cls = getattr(pattern.callback, "cls", None) or getattr(
                pattern.callback, "view_class", None
            )
            if cls is not None:
                classes[f"{cls.__module__}.{cls.__name__}"] = cls

    walk(get_resolver().url_patterns)
    return classes


def _mutating_list_actions() -> dict[str, tuple[type, str]]:
    """``"<view>.<action>" -> (синф, url_path)`` барои viewset-ҳои лоиҳа-доира."""
    found: dict[str, tuple[type, str]] = {}
    for name, cls in _view_classes().items():
        if not issubclass(cls, ProjectScopedViewSetMixin):
            continue
        for attr in dir(cls):
            handler = getattr(cls, attr, None)
            mapping = getattr(handler, "mapping", None)
            if mapping is None or getattr(handler, "detail", None) is not False:
                continue
            if not (_MUTATING & set(mapping)):
                continue
            found[f"{name}.{attr}"] = (cls, getattr(handler, "url_path", attr))
    return found


def _project_scoped_models() -> dict[type, set[tuple[str, bool]]]:
    """``модел -> {(роҳи лоиҳа, nullable)}`` аз ХУДИ viewset-ҳои ХОНИШ.

    ``project_scope_field = None`` эълони ОШКОРи «ин ҷадвал умумиширкатист»
    аст (``integrations.ExtCompanyWideViewSet``) — чунин viewset ба маҷмӯа
    намеафтад. Ин фарқ муҳим аст: агар ҳамаи зерсинфҳои mixin ҳисоб мешуданд,
    гейт феҳристи умумиширкатиро (``Supplier``, ``WorkerProfile``) ҳамчун
    «лоиҳавӣ» эълон мекард ва ба ислоҳи ҒАЛАТ мебурд.
    """
    out: dict[type, set[tuple[str, bool]]] = {}
    for cls in _view_classes().values():
        if not issubclass(cls, ProjectScopedViewSetMixin):
            continue
        queryset = getattr(cls, "queryset", None)
        field = getattr(cls, "project_scope_field", None)
        if queryset is None or not field:
            continue
        out.setdefault(queryset.model, set()).add(
            (field, bool(getattr(cls, "project_scope_nullable", False)))
        )
    return out


def test_every_mutating_list_action_of_a_project_scoped_viewset_is_declared():
    """Гейт: амали ГУРӮҲИИ нав бе ҳукми ошкори доира зинда намемонад.

    Маҳз ин ҷо синф баста мешавад. ``@action(detail=False)`` ба
    ``get_object()`` намерасад, бинобар ин ``ProjectScopedViewSetMixin``
    барояш ҲЕҶ КОР намекунад — ва ин холигоҳ хомӯш аст: амал ``200`` бо
    маълумоти лоиҳаи бегона медиҳад.
    """
    found = set(_mutating_list_actions())
    undeclared = sorted(found - set(SCOPED_LIST_ACTIONS))
    assert not undeclared, (
        "Амали `@action(detail=False)`-и МУТАТСИОНИИ viewset-и лоиҳа-доира эълон "
        "нашудааст. Доираро татбиқ кунед (`self.get_project_scope_ids()` ё FK-и "
        f"`ProjectScopedPrimaryKeyRelatedField`) ва ба `SCOPED_LIST_ACTIONS` илова: {undeclared}"
    )
    # ЯКТАРАФА қасдан: сатри «эълоншуда, вале амал ҳоло нест» бехатар аст
    # (амал бардошта шуд ё viewset дигар доира надорад), ва санҷиши баръакс
    # ин файлро ба тағйироти домени БЕГОНА вобаста мекард. Дарвозаи амниятӣ
    # МАҲЗ самти боло аст: амали НАВИ эълоннашуда.


# =============================================================================
# ГЕЙТИ СИНФИ Б — ҳар FK-и навишт ба модели лоиҳа-доира
# =============================================================================
#: Истиснои ОШКОР: ``"<модул>.<сериализатор>.<майдон>" -> сабаб``.
#: Ҳар сатр як қарори ҳуҷҷатишуда аст, на «ҳоло вақт нест».
FK_SCOPE_EXEMPTIONS: dict[str, str] = {
    "apps.workforce.serializers_time.TimesheetEntryWriteSerializer.timesheet": (
        "Роҳи лоиҳаи `Timesheet` ЯК-БА-БИСЁР аст (`entries__project_id`). "
        "`PrimaryKeyRelatedField.to_internal_value` `.get()` мезанад ва JOIN-и "
        "такрорӣ `MultipleObjectsReturned` (500) медод — `.distinct()` дар ин "
        "майдон ҷой надорад. Доира дар ҳамон сериализатор тавассути майдони "
        "ҲАТМИИ `project` (ба лоиҳа маҳдуд) ва дар `TimesheetEntryViewSet` "
        "(`project_scope_field = 'project_id'`) татбиқ мешавад."
    ),
    "apps.integrations.serializers_ext.ExtLeadCreateSerializer.preferred_project": (
        "API-и БЕРУНӢ бо калиди дастгоҳ кор мекунад ва `request.membership` "
        "надорад — доираи лоиҳа он ҷо мафҳум надорад. Ҷудокунӣ бо tenant-и "
        "худи калид аст."
    ),
    "apps.integrations.serializers_ext.ExtLeadUpdateSerializer.preferred_project": (
        "Ҳамон сабаби `ExtLeadCreateSerializer.preferred_project`."
    ),
}

#: Холигоҳҳои ҲАНӮЗ КУШОДА, ки ба ин мавҷи кор ДОХИЛ НЕСТАНД.
#:
#: *** ЧАРО ИН РӮЙХАТ ҲАСТ ВА ЧАРО ВАЙ ИСТИСНО НЕСТ ***
#:
#: `FK_SCOPE_EXEMPTIONS` мегӯяд «доира ин ҷо лозим НЕСТ, ва ин сабабаш».
#: Ин рӯйхат чизи дигар мегӯяд: «доира ин ҷо ЛОЗИМ аст ва ҳанӯз нест».
#: Онҳо ба ҳам омехта карда намешаванд, вагарна қарзи кушода ҳамчун қарори
#: меъморӣ ниқоб мезад.
#:
#: Рӯйхат RATCHET аст: КАМ шудан иҷозат (соҳиби домен ислоҳ кард), ЗИЁД
#: шудан — сурх. Яъне FK-и нави бе доира ҳеҷ гоҳ хомӯшона намегузарад, вале
#: ин файл ба тағйироти домени БЕГОНА вобаста намемонад.
#:
#: Ҳоло рӯйхат ХОЛӢ аст: дар лаҳзаи охирин чен ҳеҷ FK-и кушода намонд.
KNOWN_OPEN_WRITE_FKS: dict[str, str] = {}


def _serializer_classes() -> list[type]:
    """Ҳамаи сериализаторҳои ``apps.*``-и аллакай import-шуда.

    Ҳеҷ import-и иловагӣ лозим нест: гирифтани ``get_resolver()`` дар боло
    ҳамаи модулҳои ``urls``/``views``/``serializers``-ро аллакай бор кардааст.
    """
    _view_classes()  # кафолати боркунии URLconf
    seen: set[type] = set()
    stack = [drf_serializers.BaseSerializer]
    while stack:
        parent = stack.pop()
        for child in parent.__subclasses__():
            if child in seen:
                continue
            seen.add(child)
            stack.append(child)
    return [cls for cls in seen if cls.__module__.startswith("apps.")]


def _declared_related_fields():
    """``(калид, майдон)`` барои ҳар FK-и ``Tenant``/``ProjectScoped``."""
    for cls in _serializer_classes():
        for name, field in getattr(cls, "_declared_fields", {}).items():
            inner = getattr(field, "child_relation", field)
            if isinstance(
                inner, TenantPrimaryKeyRelatedField | ProjectScopedPrimaryKeyRelatedField
            ):
                yield f"{cls.__module__}.{cls.__name__}.{name}", inner


def test_every_write_fk_to_a_project_scoped_model_is_project_scoped():
    """Гейт: агар ХОНИШ моделро ба лоиҳа маҳдуд кунад, НАВИШТ низ бояд.

    Маҷмӯаи моделҳо аз худи resolver ҳисоб мешавад, бинобар ин viewset-и
    нави лоиҳа-доира ин гейтро ХУДАШ васеъ мекунад — ҳеҷ рӯйхати дастӣ нест,
    ки кӯҳна шавад.
    """
    scoped_models = _project_scoped_models()
    offenders: list[str] = []
    for key, field in _declared_related_fields():
        model = field._model
        if model not in scoped_models:
            continue
        if isinstance(field, ProjectScopedPrimaryKeyRelatedField):
            continue
        if key in FK_SCOPE_EXEMPTIONS:
            continue
        offenders.append(f"{key} -> {model.__name__}")
    assert not (set(offenders) - set(KNOWN_OPEN_WRITE_FKS)), (
        "FK-и НАВИШТ ба модели дар ХОНИШ лоиҳа-доира бо "
        "`TenantPrimaryKeyRelatedField` эълон шудааст — корбари доираш танг "
        "волиди лоиҳаи бегонаро нишон дода метавонад. Ба "
        "`ProjectScopedPrimaryKeyRelatedField` гузаронед, ё дар "
        "`FK_SCOPE_EXEMPTIONS` (доира лозим НЕСТ) ё дар `KNOWN_OPEN_WRITE_FKS` "
        f"(қарзи кушода) бо сабаб эълон кунед. Ёфт шуд: {sorted(offenders)}"
    )


def test_every_project_scoped_fk_uses_the_same_orm_path_as_the_read_side():
    """Роҳи ORM ду таъриф надорад: навишт ҳамон роҳи хонишро мегирад.

    Бе ин тест ду роҳ метавонанд оҳиста аз ҳам дур шаванд — масалан хониш ба
    ``building__project_id`` мегузарад, навишт бошад дар ``project_id``-и
    денормализатсияшуда мемонад — ва фарқ ҲЕҶ ҷо намоён намешавад.
    """
    scoped_models = _project_scoped_models()
    mismatched: list[str] = []
    for key, field in _declared_related_fields():
        if not isinstance(field, ProjectScopedPrimaryKeyRelatedField):
            continue
        expected = scoped_models.get(field._model)
        # Агар ду viewset ду роҳи гуногун эълон кунанд, ин масъалаи ҚАБАТИ
        # ХОНИШ аст ва ин ҷо ҳал намешавад — тест танҳо ҳолати ЯКМАЪНОро
        # қулф мекунад.
        if expected is None or len(expected) != 1:
            continue
        actual = (field._project_field, field._nullable)
        if actual != next(iter(expected)):
            mismatched.append(f"{key}: {actual} != {expected}")
    assert not mismatched, (
        "Роҳи доираи FK бо роҳи ``project_scope_field``-и viewset-и ҳамон модел "
        f"мувофиқ нест: {sorted(mismatched)}"
    )


def test_the_shared_field_fails_closed_when_the_scope_is_empty():
    """``()`` ва ``None`` ду чизи ГУНОГУНанд — ҳатто дар сатҳи майдон.

    Корбари БЕ ягон таъинот ``()`` мегирад. Як ``if not scope:``-и бепарво
    тамоми ширкатро мекушод. Ин ҷо санҷиши мустақими қарордод аст.
    """
    source = inspect.getsource(ProjectScopedPrimaryKeyRelatedField.get_queryset)
    assert "if scope is None:" in source, (
        "`ProjectScopedPrimaryKeyRelatedField` бояд МАҲЗ `None`-ро ҳамчун «бе "
        "маҳдудият» бифаҳмад; `if not scope:` доираи ХОЛИРО ба «ҳама сатр» "
        "табдил медиҳад."
    )


# =============================================================================
# Саҳна — ду лоиҳа, корбари ба ЯКЕ таъиншуда
# =============================================================================
_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


def _member(company, user, codes):
    """Нақши ФАРМОИШӢ бо маҷмӯи дақиқи кодҳо — ҳатман БЕ ``project.view_all``.

    Нақши системии дорои ин кодҳо (``_INVENTORY_FULL``, ``_ACCOUNTING``)
    ``project.view_all`` низ дорад, яъне бо он доираи танг умуман сохта
    намешуд.
    """
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"wcs{_tag()}", name="Нақши маҳдуд")
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


_WRITE_CODES = (
    "building.view",
    "unit.view",
    "unit.create",
    "unit.bulk_create",
    "unit.bulk_update",
    "units.public_view_config",
    "units.public_bulk_manage",
    "units.public_publish",
    "unit_feature.view",
    "unit_feature.manage",
    "workforce.view",
    "workforce.view_attendance",
    "workforce.manage_attendance",
    "finance.view",
    "finance.manage_budget",
    "finance.manage_estimate",
    "finance.manage_invoice",
)


def _project(company, name) -> Project:
    tag = _tag()
    return Project.objects.create(
        company=company, name=name, code=f"WS{tag}", slug=f"ws{tag}-{company.slug}"
    )


def _branch(company, name, *, cost_code, template, worker):
    """Як лоиҳа бо ҲАМАИ волидоне, ки санҷишҳои поён ба онҳо ишора мекунанд."""
    tag = _tag()
    project = _project(company, name)
    building = Building.objects.create(
        company=company, project=project, name=f"Бинои {name}", code=f"B{tag}"
    )
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=f"U{tag}",
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("50000.00"),
    )
    budget = ProjectBudget.objects.create(
        company=company, project=project, number=f"BUD-{tag}", name="Буҷет"
    )
    estimate = Estimate.objects.create(
        company=company, project=project, number=f"EST-{tag}", name="Смета"
    )
    section = EstimateSection.objects.create(
        company=company, estimate=estimate, code="S1", name="Бахш"
    )
    invoice = VendorInvoice.objects.create(
        company=company,
        project=project,
        counterparty_name=f"Таъминкунандаи {name}",
        number=f"INV-{tag}",
        invoice_number=f"IN-{tag}",
        invoice_date=dt.date(2026, 5, 4),
    )
    team = WorkTeam.objects.create(
        company=company, project=project, code=f"TM{tag}", name=f"Дастаи {name}"
    )
    WorkTeamMember.objects.create(
        company=company, team=team, worker=worker, joined_at=dt.date(2026, 5, 4)
    )
    return {
        "project": project,
        "building": building,
        "unit": unit,
        "budget": budget,
        "estimate": estimate,
        "section": section,
        "invoice": invoice,
        "team": team,
        "template": template,
        "cost_code": cost_code,
    }


@pytest.fixture
def scene(make_company, make_user, auth_client):
    """Ду лоиҳа; ``scoped`` МАҲЗ ба A таъин аст, ``owner`` маҳдудият надорад."""
    company, owner, _ = make_company("Сохтмон ҶДММ", slug=f"wscope-{_tag()}")
    category = CostCategory.objects.create(
        company=company, code=f"CAT{_tag()}", name="Мавод", kind=CostCategory.Kind.MATERIAL
    )
    cost_code = CostCode.objects.create(
        company=company, code=f"CC{_tag()}", name="Масолеҳ", category=category
    )
    template = ShiftTemplate.objects.create(
        company=company,
        name=f"Смена {_tag()}",
        start_time=dt.time(8, 0),
        end_time=dt.time(17, 0),
    )
    worker = services_worker.create_worker(
        company, actor=None, first_name="Фаррух", last_name="Раҳимов"
    )
    # ``bulk_schedule_team`` узви ғайрифаъолро мегузаронад — бе ин сатр тести
    # «дар доираи ХУД кор мекунад» бо `created: []` сабз мешуд, яъне ҳеҷ чизро
    # исбот намекард.
    worker.status = WorkerProfile.Status.ACTIVE
    worker.save(update_fields=["status"])
    feature = UnitFeatureDefinition.objects.create(
        company=company, code=f"f{_tag()}", name="Балкон"
    )
    common = {"cost_code": cost_code, "template": template, "worker": worker}
    a = _branch(company, "A", **common)
    b = _branch(company, "B", **common)

    scoped_user = make_user()
    _member(company, scoped_user, _WRITE_CODES)
    ConstructionRoleAssignment.objects.create(
        company=company, project=a["project"], user=scoped_user, role="engineer"
    )
    return {
        "company": company,
        "a": a,
        "b": b,
        "feature": feature,
        "worker": worker,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(scoped_user, company),
    }


# =============================================================================
# СИНФИ А — рафтори ҳар панҷ амали `detail=False`
# =============================================================================
def test_bulk_update_cannot_touch_a_unit_of_a_foreign_project(scene):
    """``GET`` 404 буд, вале ``bulk-update`` НАРХро иваз мекард."""
    client, foreign = scene["scoped_client"], scene["b"]["unit"]
    assert client.get(f"/api/v1/units/{foreign.pk}/").status_code == 404

    response = client.post(
        UNITS_BULK_UPDATE_URL,
        {"unit_ids": [str(foreign.pk)], "changes": {"sort_order": 77}, "mode": "commit"},
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    # ID-и берун аз доира ва ID-и тамоман набуда ЯК натиҷа медиҳанд — оракул нест.
    assert body["matched"] == 0
    assert body["updated"] == 0
    foreign.refresh_from_db()
    assert foreign.sort_order == 0


def test_bulk_update_by_filters_stays_inside_the_scope(scene):
    """``filters`` роҳи дуюми ҳамон амал буд — он ҳам аз доира намебарояд.

    Дар аудит ``{"filters": {"is_active": true}}`` ``matched: 5`` медод, дар
    ҳоле ки ``GET /units/`` ҳамон корбар ``count: 1`` мегирифт.
    """
    client = scene["scoped_client"]
    listed = client.get("/api/v1/units/").json()["count"]
    response = client.post(
        UNITS_BULK_UPDATE_URL,
        {"filters": {"is_active": True}, "changes": {"sort_order": 5}, "mode": "preview"},
        format="json",
    )
    assert response.status_code == 200
    assert response.json()["matched"] == listed == 1


def test_bulk_create_cannot_write_into_a_building_of_a_foreign_project(scene):
    """Навишти КӮР: воҳид сохта мешуд ва баъд худи муаллиф онро намедид."""
    client, foreign_building = scene["scoped_client"], scene["b"]["building"]
    assert client.get(f"/api/v1/buildings/{foreign_building.pk}/").status_code == 404

    before = Unit.objects.filter(building=foreign_building).count()
    response = client.post(
        UNITS_BULK_CREATE_URL,
        {"building": str(foreign_building.pk), "items": [{"number": "HAX-1"}], "mode": "commit"},
        format="json",
    )
    # ҲАМОН 404-и `GET /buildings/<id>/` — мавҷудият фош намешавад.
    assert response.status_code == 404
    assert Unit.objects.filter(building=foreign_building).count() == before


def test_bulk_create_cannot_be_redirected_by_a_per_item_building(scene):
    """Роҳи дуюм: ``building`` дар ХУДИ сатр, на дар параметри даста."""
    client, foreign_building = scene["scoped_client"], scene["b"]["building"]
    before = Unit.objects.filter(building=foreign_building).count()
    response = client.post(
        UNITS_BULK_CREATE_URL,
        {
            "items": [
                {
                    "number": "HAX-2",
                    "building": str(foreign_building.pk),
                    "project": str(scene["b"]["project"].pk),
                }
            ],
            "mode": "commit",
        },
        format="json",
    )
    assert response.status_code == 422
    assert response.json()["items"][0]["valid"] is False
    assert Unit.objects.filter(building=foreign_building).count() == before


def test_public_bulk_is_not_an_existence_oracle_for_a_foreign_unit(scene):
    """``matched: 1`` + ҳолати муфассали волидон оракули пурра буд."""
    client, foreign = scene["scoped_client"], scene["b"]["unit"]
    response = client.post(
        UNITS_PUBLIC_BULK_URL,
        {
            "unit_ids": [str(foreign.pk)],
            "action": "set_features",
            "is_featured": True,
            "mode": "preview",
        },
        format="json",
    )
    assert response.status_code == 200
    body = response.json()
    assert body["matched"] == 0
    assert body["items"] == []
    assert [row["reason"] for row in body["errors"]] == ["unit_not_found"]


def test_feature_upsert_rejects_a_unit_of_a_foreign_project(scene):
    """``PATCH /unit-feature-values/upsert/`` -> 400, на 201."""
    client, foreign = scene["scoped_client"], scene["b"]["unit"]
    response = client.patch(
        FEATURE_UPSERT_URL,
        {"unit": str(foreign.pk), "feature": str(scene["feature"].pk), "value": True},
        format="json",
    )
    assert response.status_code == 400
    assert response.json()["error"]["details"][0]["field"] == "unit"


def test_feature_upsert_still_works_inside_the_scope(scene):
    """Гейт набояд кори ҲАЛОЛРО бибандад — вагарна ин регрессия аст."""
    client, mine = scene["scoped_client"], scene["a"]["unit"]
    response = client.patch(
        FEATURE_UPSERT_URL,
        {"unit": str(mine.pk), "feature": str(scene["feature"].pk), "value": True},
        format="json",
    )
    assert response.status_code == 201


def test_bulk_schedule_cannot_create_shifts_in_a_foreign_project(scene):
    """Дар аудит ин амал 4 басти воқеиро дар лоиҳаи бегона сохт."""
    from apps.workforce.models_attendance import WorkShift

    client, foreign = scene["scoped_client"], scene["b"]
    assert client.get(f"/api/v1/workforce/teams/{foreign['team'].pk}/").status_code == 404

    response = client.post(
        SHIFT_BULK_SCHEDULE_URL,
        {
            "team": str(foreign["team"].pk),
            "project": str(foreign["project"].pk),
            "template": str(foreign["template"].pk),
            "dates": ["2026-09-01", "2026-09-02"],
        },
        format="json",
    )
    assert response.status_code == 400
    assert WorkShift.objects.filter(project=foreign["project"]).count() == 0


def test_bulk_schedule_service_enforces_the_scope_without_a_serializer(scene):
    """Қабати дуюм: даъватгари БЕ сериализатор низ гузашта наметавонад.

    Сериализатор дарвозаи ЯКУМ аст, вале сервис аз management command,
    Celery ва ҳар view-и нав низ даъват мешавад — ва он ҷо ҳеҷ сериализатор
    нест.
    """
    from apps.common import exceptions as err
    from apps.workforce import services_attendance

    membership = Membership.objects.get(
        company=scene["company"], user__construction_roles__project=scene["a"]["project"]
    )
    with pytest.raises(err.NotFound):
        services_attendance.bulk_schedule_team(
            scene["company"],
            membership=membership,
            team=scene["b"]["team"],
            project=scene["b"]["project"],
            template=scene["b"]["template"],
            dates=[dt.date(2026, 9, 1)],
        )


def test_bulk_schedule_still_works_inside_the_scope(scene):
    """Дарвоза набояд ҷадвали лоиҳаи ХУДРО бибандад."""
    client, mine = scene["scoped_client"], scene["a"]
    response = client.post(
        SHIFT_BULK_SCHEDULE_URL,
        {
            "team": str(mine["team"].pk),
            "project": str(mine["project"].pk),
            "template": str(mine["template"].pk),
            "dates": ["2026-09-01"],
        },
        format="json",
    )
    assert response.status_code == 200
    assert len(response.json()["created"]) == 1


# =============================================================================
# СИНФИ Б — FK-и сериализатори навишт
# =============================================================================
@pytest.mark.parametrize(
    ("url", "payload_key", "extra"),
    [
        (BUDGET_LINES_URL, "budget", {"amount": "999.00"}),
        (ESTIMATE_SECTIONS_URL, "estimate", {"code": "S9", "name": "HAX"}),
    ],
)
def test_write_fk_rejects_a_parent_of_a_foreign_project(scene, url, payload_key, extra):
    """``GET`` волид 404 медиҳад, вале ``POST`` бо ҳамон ID 201 медод."""
    client, foreign = scene["scoped_client"], scene["b"]
    parent = foreign["budget"] if payload_key == "budget" else foreign["estimate"]
    payload = {payload_key: str(parent.pk), **extra}
    if url == BUDGET_LINES_URL:
        payload["cost_code"] = str(foreign["cost_code"].pk)

    response = client.post(url, payload, format="json")
    assert response.status_code == 400
    assert response.json()["error"]["details"][0]["field"] == payload_key


def test_estimate_item_cannot_be_attached_to_a_foreign_estimate(scene):
    client, foreign = scene["scoped_client"], scene["b"]
    response = client.post(
        ESTIMATE_ITEMS_URL,
        {
            "estimate": str(foreign["estimate"].pk),
            "section": str(foreign["section"].pk),
            "cost_code": str(foreign["cost_code"].pk),
            "name": "HAX",
            "quantity": "1.000",
            "unit_rate": "5.0000",
        },
        format="json",
    )
    assert response.status_code == 400
    assert {row["field"] for row in response.json()["error"]["details"]} <= {
        "estimate",
        "section",
    }


def test_invoice_line_cannot_change_the_total_of_a_foreign_invoice(scene):
    """Далели гаронтарин: ҷамъи МОЛИЯВИИ лоиҳаи бегона тағйир меёфт."""
    client, foreign = scene["scoped_client"], scene["b"]
    invoice = foreign["invoice"]
    before = invoice.total_amount

    response = client.post(
        INVOICE_LINES_URL,
        {
            "invoice": str(invoice.pk),
            "cost_code": str(foreign["cost_code"].pk),
            "description": "HAX",
            "quantity": "1.000",
            "unit_rate": "100.0000",
        },
        format="json",
    )
    assert response.status_code == 400
    assert response.json()["error"]["details"][0]["field"] == "invoice"
    invoice.refresh_from_db()
    assert invoice.total_amount == before


def test_write_fk_still_accepts_a_parent_inside_the_scope(scene):
    """Ҳамон дархост дар лоиҳаи ХУД бояд кор кунад."""
    client, mine = scene["scoped_client"], scene["a"]
    response = client.post(
        BUDGET_LINES_URL,
        {
            "budget": str(mine["budget"].pk),
            "cost_code": str(mine["cost_code"].pk),
            "amount": "999.00",
        },
        format="json",
    )
    assert response.status_code == 201


def test_a_company_wide_role_keeps_every_project(scene, make_user, auth_client):
    """``None`` (бе маҳдудият) набояд бо ``()`` (ҳеҷ чиз) омехта шавад.

    Бе ин тест «ҳама чизро бибанд» ҳам гейтро сабз мекард — ва система
    барои соҳиб/муҳосиб хомӯшона мешикаст.
    """
    client, foreign = scene["owner_client"], scene["b"]
    response = client.post(
        BUDGET_LINES_URL,
        {
            "budget": str(foreign["budget"].pk),
            "cost_code": str(foreign["cost_code"].pk),
            "amount": "1000.00",
        },
        format="json",
    )
    assert response.status_code == 201
