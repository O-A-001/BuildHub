"""Доираи ЛОИҲА дар реестри лоиҳа/бино/объект — ва ИСБОТИ он, ки САЙТИ
ОММАВӢ ва ПОРТАЛИ МУШТАРӢ доира НАМЕГИРАНД.

*** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***

``/projects/`` ЯГОНА ҷоест, ки доираи ҳамаи доменҳои дигар аз он ном ва рамз
мегирад. То ин мавҷ он танҳо ба tenant маҳдуд буд: муҳандиси МАҲЗ ба як лоиҳа
таъиншуда рӯйхати ПУРРАИ лоиҳаҳои ширкатро мехонд ва аз он ID мегирифт, то
ба ``?project=``-и ҳар домени дигар занад. Ҳамин тавр ``/buildings/``,
``/units/`` ва ``/inventory/stats/`` рақами лоиҳаҳои бегонаро медоданд.

*** ЧАРО ``building__project_id`` ВА НА ``Unit.project_id`` ***

``Unit`` ҲАРДУ майдонро дорад ва ``services.validate_unit_parents`` баробарии
онҳоро ҳангоми сохтан талаб мекунад. Роҳи СОХТОРӢ ``building`` аст, ва
``project`` нусхаи денормализатсияшуда. Тести
``test_unit_scope_follows_the_building_not_the_denormalised_column`` маҳз
инро қулф мекунад: агар касе рӯзе роҳро ба нусха иваз кунад, он сурх мешавад.

*** САРҲАДҲОЕ, КИ ДОИРА НАМЕГИРАНД (қасдан) ***

``/api/public/v1/**`` (сайти оммавӣ) ва ``/api/v1/portal/**`` (кабинети
муштарӣ) ба узвияти КОРМАНД асос надоранд. ``authz.project_scope_ids(None)``
маҳз ``()`` медиҳад — «ҲЕҶ лоиҳа». Агар доира ба он ду сарҳад зада мешуд,
вебсайт ва кабинет ЯКБОРА холӣ мешуданд ва ҳеҷ хато дар лог намемонд. Се
тести охири файл маҳз ҳаминро исбот мекунанд, на «эҳтимол».
"""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest

from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import ConstructionStage, Project
from apps.properties.attachment_models import (
    BuildingDocument,
    BuildingMedia,
    ProjectDocument,
    ProjectMedia,
)
from apps.properties.models import (
    Block,
    Building,
    Entrance,
    Floor,
    ImportJob,
    Unit,
    UnitDocument,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitMedia,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PROJECTS_URL = "/api/v1/projects/"
STAGES_URL = "/api/v1/construction-stages/"
BUILDINGS_URL = "/api/v1/buildings/"
BLOCKS_URL = "/api/v1/blocks/"
ENTRANCES_URL = "/api/v1/entrances/"
FLOORS_URL = "/api/v1/floors/"
UNITS_URL = "/api/v1/units/"
UNIT_MEDIA_URL = "/api/v1/unit-media/"
UNIT_DOCUMENTS_URL = "/api/v1/unit-documents/"
UNIT_FEATURE_VALUES_URL = "/api/v1/unit-feature-values/"
UNIT_FEATURES_URL = "/api/v1/unit-features/"
PROJECT_MEDIA_URL = "/api/v1/project-media/"
PROJECT_DOCUMENTS_URL = "/api/v1/project-documents/"
BUILDING_MEDIA_URL = "/api/v1/building-media/"
BUILDING_DOCUMENTS_URL = "/api/v1/building-documents/"
IMPORTS_URL = "/api/v1/unit-imports/"
STATS_URL = "/api/v1/inventory/stats/"

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


# --- ёридиҳандаҳо -------------------------------------------------------------
def _member(company, user, role="engineer"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _custom_member(company, user, codes):
    """Нақши ФАРМОИШӢ бо маҷмӯи дақиқи кодҳо — бе ``project.view_all``.

    Барои сарҳадҳое лозим аст, ки ягон нақши СИСТЕМИИ маҳдуд онҳоро надорад
    (``unit_import.view`` танҳо дар ``_INVENTORY_FULL`` аст, ва он нақш
    ``project.view_all`` низ дорад — яъне бе нақши фармоишӣ доираи маҳдудро
    умуман сохта наметавонистем).
    """
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"cst{_tag()}", name="Нақши маҳдуд")
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def _assign_to_project(company, user, project, role="engineer"):
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _file(company) -> FileObject:
    return FileObject.objects.create(
        company=company,
        original_filename="plan.pdf",
        object_key=f"companies/{company.id}/props/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        status=FileObject.Status.READY,
    )


def _branch(company, name, feature):
    """Як лоиҳа бо тамоми дарахти он — то ҳар роҳи доира сатр дошта бошад."""
    tag = _tag()
    project = Project.objects.create(
        company=company, name=name, code=f"PS{tag}", slug=f"ps{tag}-{company.slug}"
    )
    ConstructionStage.objects.create(company=company, project=project, name="Пойдевор")
    building = Building.objects.create(
        company=company, project=project, name=f"Бинои {name}", code=f"B{tag}"
    )
    block = Block.objects.create(company=company, building=building, name="Блок", code=f"BK{tag}")
    entrance = Entrance.objects.create(company=company, building=building, code=f"E{tag}")
    floor = Floor.objects.create(company=company, building=building, entrance=entrance, number=1)
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        block=block,
        entrance=entrance,
        floor=floor,
        number=f"{tag}",
        status=Unit.Status.AVAILABLE,
    )
    UnitMedia.objects.create(company=company, unit=unit, file=_file(company))
    UnitDocument.objects.create(company=company, unit=unit, file=_file(company))
    UnitFeatureValue.objects.create(company=company, unit=unit, feature=feature, value_boolean=True)
    ProjectMedia.objects.create(company=company, project=project, file=_file(company))
    ProjectDocument.objects.create(company=company, project=project, file=_file(company))
    BuildingMedia.objects.create(company=company, building=building, file=_file(company))
    BuildingDocument.objects.create(company=company, building=building, file=_file(company))
    ImportJob.objects.create(
        company=company,
        kind=ImportJob.Kind.UNITS,
        project=project,
        building=building,
        status=ImportJob.Status.VALIDATED,
    )
    return {
        "project": project,
        "building": building,
        "block": block,
        "entrance": entrance,
        "floor": floor,
        "unit": unit,
    }


@pytest.fixture
def scene(make_company, make_user, auth_client):
    company, owner, _ = make_company("Амлок ҶДММ", slug=f"prscope-{_tag()}")
    feature = UnitFeatureDefinition.objects.create(
        company=company, code=f"f{_tag()}", name="Ҳаммоми алоҳида"
    )
    a = _branch(company, "A", feature)
    b = _branch(company, "B", feature)

    scoped, stranger, wide = make_user(), make_user(), make_user()
    _member(company, scoped)
    _member(company, stranger)
    # ``accountant`` реестри объектҳоро мебинад ВА ``project.view_all`` дорад.
    _member(company, wide, role="accountant")
    _assign_to_project(company, scoped, a["project"])

    # Сарҳади ВОРИДОТ нақши системии маҳдуд надорад — фармоишӣ сохта мешавад.
    importer_scoped, importer_stranger = make_user(), make_user()
    _custom_member(company, importer_scoped, ["unit_import.view"])
    _custom_member(company, importer_stranger, ["unit_import.view"])
    _assign_to_project(company, importer_scoped, a["project"])

    return {
        "company": company,
        "owner": owner,
        "a": a,
        "b": b,
        "feature": feature,
        "scoped_user": scoped,
        "stranger_user": stranger,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(scoped, company),
        "stranger_client": auth_client(stranger, company),
        "wide_client": auth_client(wide, company),
        "importer_scoped_client": auth_client(importer_scoped, company),
        "importer_stranger_client": auth_client(importer_stranger, company),
    }


def _ids(response) -> set[str]:
    assert response.status_code == 200, response.data
    return {row["id"] for row in response.json()["results"]}


# =============================================================================
# 1. Реестри лоиҳаҳо — сарчашмаи доираи ҳамаи доменҳо
# =============================================================================
def test_owner_sees_every_project(scene):
    assert _ids(scene["owner_client"].get(PROJECTS_URL)) == {
        str(scene["a"]["project"].pk),
        str(scene["b"]["project"].pk),
    }


def test_scoped_user_sees_only_the_assigned_project(scene):
    assert _ids(scene["scoped_client"].get(PROJECTS_URL)) == {str(scene["a"]["project"].pk)}


def test_user_without_assignment_sees_an_empty_project_registry(scene):
    """``()`` ≠ «филтр нест» — маҳз ин фарқ тамоми ширкатро баста нигоҳ медорад."""
    assert _ids(scene["stranger_client"].get(PROJECTS_URL)) == set()


def test_company_wide_role_sees_every_project(scene):
    assert _ids(scene["wide_client"].get(PROJECTS_URL)) == {
        str(scene["a"]["project"].pk),
        str(scene["b"]["project"].pk),
    }


def test_a_project_outside_the_scope_is_404_not_403(scene):
    response = scene["scoped_client"].get(f"{PROJECTS_URL}{scene['b']['project'].pk}/")
    assert response.status_code == 404, response.data


def test_project_scope_uses_the_primary_key_not_a_foreign_key(scene):
    """Дар ҷадвали ХУДИ лоиҳа роҳ калиди ибтидоист — ин эълон қулф мешавад."""
    from apps.projects.views import ProjectViewSet

    assert ProjectViewSet.project_scope_field == "id"
    assert ProjectViewSet.project_scope_nullable is False


# =============================================================================
# 2. Сохтори бино — ҳар се сатҳ тавассути ``building__project_id``
# =============================================================================
@pytest.mark.parametrize(
    "url,key",
    [
        (BUILDINGS_URL, "building"),
        (BLOCKS_URL, "block"),
        (ENTRANCES_URL, "entrance"),
        (FLOORS_URL, "floor"),
        (UNITS_URL, "unit"),
    ],
)
def test_structure_rows_are_narrowed_to_the_assigned_project(scene, url, key):
    assert _ids(scene["owner_client"].get(url)) == {
        str(scene["a"][key].pk),
        str(scene["b"][key].pk),
    }
    assert _ids(scene["scoped_client"].get(url)) == {str(scene["a"][key].pk)}
    assert _ids(scene["stranger_client"].get(url)) == set()


def test_a_building_outside_the_scope_is_404(scene):
    response = scene["scoped_client"].get(f"{BUILDINGS_URL}{scene['b']['building'].pk}/")
    assert response.status_code == 404, response.data


def test_the_chessboard_of_a_foreign_building_is_404_before_it_aggregates(scene):
    """Шахматка ҷамъбандист — вале бино аз ``get_object()`` меояд.

    Яъне «аввал филтр, баъд ҷамъбандӣ» ин ҷо на бо филтри дуюм, балки бо
    ҳамон 404-и queryset таъмин мешавад. Такрори филтр дар ``analytics``
    манбаи дуюми ҳақиқат месохт.
    """
    response = scene["scoped_client"].get(f"{BUILDINGS_URL}{scene['b']['building'].pk}/chessboard/")
    assert response.status_code == 404, response.data

    allowed = scene["scoped_client"].get(f"{BUILDINGS_URL}{scene['a']['building'].pk}/chessboard/")
    assert allowed.status_code == 200, allowed.data


def test_unit_scope_follows_the_building_not_the_denormalised_column(scene):
    """Роҳ бояд СОХТОРӢ бошад — ``building``, на нусхаи ``Unit.project``.

    Тест бо ДАСТ нусхаро ба лоиҳаи иҷозатдодашуда мегузорад ва бинои воқеиро
    даст намерасонад. Агар доира аз ``project_id``-и денормализатсияшуда
    мехонд, объекти лоиҳаи B ба рӯйхат меафтод.
    """
    foreign_unit = scene["b"]["unit"]
    Unit.all_objects.filter(pk=foreign_unit.pk).update(project=scene["a"]["project"])

    listed = _ids(scene["scoped_client"].get(UNITS_URL))
    assert str(foreign_unit.pk) not in listed
    assert listed == {str(scene["a"]["unit"].pk)}


# =============================================================================
# 3. Замимаҳо — медиа, ҳуҷҷат, хусусият
# =============================================================================
@pytest.mark.parametrize(
    "url,model,parent",
    [
        (UNIT_MEDIA_URL, UnitMedia, "unit"),
        (UNIT_DOCUMENTS_URL, UnitDocument, "unit"),
        (UNIT_FEATURE_VALUES_URL, UnitFeatureValue, "unit"),
        (PROJECT_MEDIA_URL, ProjectMedia, "project"),
        (PROJECT_DOCUMENTS_URL, ProjectDocument, "project"),
        (BUILDING_MEDIA_URL, BuildingMedia, "building"),
        (BUILDING_DOCUMENTS_URL, BuildingDocument, "building"),
    ],
)
def test_attachments_are_narrowed_to_the_assigned_project(scene, url, model, parent):
    allowed = model.objects.get(**{parent: scene["a"][parent]})
    forbidden = model.objects.get(**{parent: scene["b"][parent]})

    assert _ids(scene["owner_client"].get(url)) == {str(allowed.pk), str(forbidden.pk)}
    assert _ids(scene["scoped_client"].get(url)) == {str(allowed.pk)}
    assert _ids(scene["stranger_client"].get(url)) == set()

    detail = scene["scoped_client"].get(f"{url}{forbidden.pk}/")
    assert detail.status_code == 404, detail.data


def test_the_feature_dictionary_itself_is_not_project_scoped(scene):
    """ТАЪРИФИ хусусият луғати умумиширкатист — бастани он хато мебуд.

    Корбари БЕ ягон таъинот бояд луғатро бинад: вагарна формаи объект бе
    рӯйхати хусусиятҳо мемонд, ҳарчанд он ба ҳеҷ лоиҳа тааллуқ надорад.
    """
    listed = _ids(scene["stranger_client"].get(UNIT_FEATURES_URL))
    assert str(scene["feature"].pk) in listed


# =============================================================================
# 4. Воридот — ``project`` ``null=True`` аст, вале ``nullable`` НЕСТ
# =============================================================================
def test_import_jobs_are_narrowed_to_the_assigned_project(scene):
    a_job = ImportJob.objects.get(project=scene["a"]["project"])
    b_job = ImportJob.objects.get(project=scene["b"]["project"])

    assert _ids(scene["owner_client"].get(IMPORTS_URL)) == {str(a_job.pk), str(b_job.pk)}
    assert _ids(scene["importer_scoped_client"].get(IMPORTS_URL)) == {str(a_job.pk)}
    assert _ids(scene["importer_stranger_client"].get(IMPORTS_URL)) == set()


def test_an_orphan_import_job_stays_hidden_from_scoped_users(scene):
    """``SET_NULL``-и ҳазфи лоиҳа ятим мегузорад — на «дороии умумиширкатӣ».

    ``project_scope_nullable`` ин ҷо ҚАСДАН гузошта нашудааст: сатри ятим
    таърихи воридоти лоиҳаи НОБУДШУДА аст ва фош кардани он ба ҳама маъно
    надорад. Соҳиб онро ҳамоно мебинад.
    """
    orphan = ImportJob.objects.create(
        company=scene["company"], kind=ImportJob.Kind.UNITS, status=ImportJob.Status.PENDING
    )
    assert str(orphan.pk) in _ids(scene["owner_client"].get(IMPORTS_URL))
    assert str(orphan.pk) not in _ids(scene["importer_scoped_client"].get(IMPORTS_URL))


# =============================================================================
# 5. ``/inventory/stats/`` — АВВАЛ филтр, БАЪД ҷамъбандӣ
# =============================================================================
def test_inventory_stats_are_narrowed_before_aggregation(scene):
    owner = scene["owner_client"].get(STATS_URL)
    scoped = scene["scoped_client"].get(STATS_URL)
    stranger = scene["stranger_client"].get(STATS_URL)
    assert owner.status_code == 200, owner.data
    assert scoped.status_code == 200, scoped.data
    assert stranger.status_code == 200, stranger.data

    assert owner.data["unit_count"] == 2
    assert scoped.data["unit_count"] == 1
    # ``()`` → ``IN ()`` → ҷамъи СИФР, на «филтр нест».
    assert stranger.data["unit_count"] == 0


def test_inventory_stats_project_parameter_outside_the_scope_is_404(scene):
    """Бе ин санҷиш параметр 200-и ХОЛӢ медод — яъне мавҷудияти лоиҳаро тасдиқ."""
    allowed = scene["scoped_client"].get(f"{STATS_URL}?project={scene['a']['project'].pk}")
    assert allowed.status_code == 200, allowed.data

    refused = scene["scoped_client"].get(f"{STATS_URL}?project={scene['b']['project'].pk}")
    assert refused.status_code == 404, refused.data


def test_inventory_stats_building_parameter_outside_the_scope_is_404(scene):
    refused = scene["scoped_client"].get(f"{STATS_URL}?building={scene['b']['building'].pk}")
    assert refused.status_code == 404, refused.data


# =============================================================================
# 6. Марҳилаҳои сохтмон
# =============================================================================
def test_construction_stages_are_narrowed(scene):
    a_stage = ConstructionStage.objects.get(project=scene["a"]["project"])
    b_stage = ConstructionStage.objects.get(project=scene["b"]["project"])

    assert _ids(scene["owner_client"].get(STAGES_URL)) == {str(a_stage.pk), str(b_stage.pk)}
    assert _ids(scene["scoped_client"].get(STAGES_URL)) == {str(a_stage.pk)}
    detail = scene["scoped_client"].get(f"{STAGES_URL}{b_stage.pk}/")
    assert detail.status_code == 404, detail.data


# =============================================================================
# 7. САЙТИ ОММАВӢ ва ПОРТАЛ доира НАМЕГИРАНД
# =============================================================================
def test_project_scope_of_an_anonymous_request_is_the_empty_tuple(scene):
    """Худи қимате, ки сайтро холӣ мекард — ошкоро сабт мешавад.

    Ин на «эҳтимол», балки худи механизм аст: сарҳади оммавӣ ва портал
    ``request.membership`` НАДОРАНД, ва ``project_scope_ids(None)`` маҳз
    ``()`` медиҳад. Аз ин рӯ ҳар қабати доираи ба он ду сарҳад зада ЯКБОРА
    сифр сатр медод.
    """
    assert authz.project_scope_ids(None) == ()


@pytest.mark.parametrize("app_dir", ["public_site", "portal"])
def test_the_public_and_portal_boundaries_never_import_the_project_scope(app_dir):
    """Муҳофизи сохторӣ: рӯзе ки касе доираро ба он ҷо занад — сурх мешавад.

    ``grep``-и зинда, на рӯйхати дастӣ: файли НАВ дар ҳамон апп худ ба худ
    зери ин санҷиш меафтад.
    """
    root = Path(__file__).resolve().parent.parent / "apps" / app_dir
    assert root.is_dir(), root
    offenders = [
        str(path.relative_to(root))
        for path in root.rglob("*.py")
        for text in [path.read_text(encoding="utf-8")]
        if "project_scope_ids" in text
        or "ProjectScopedViewSetMixin" in text
        or "project_scope_q" in text
    ]
    assert offenders == [], (
        f"apps/{app_dir} қабати доираи лоиҳаро истифода мебарад: {offenders}. "
        "Ин ду сарҳад ба узвияти корманд асос надоранд — доира онҳоро ХОЛӢ мекунад."
    )


def test_the_public_project_catalog_still_returns_rows_after_the_scope_wave(
    make_company, api, settings
):
    """Сарҳади ОММАВӢ — анонимӣ, бе узвият, бе ширкати фаъол.

    Агар ``ProjectViewSet``-и мизи корӣ доираро ба қабати ОММАВӢ мебурд, ин
    ҷавоб ``count == 0`` медод.
    """
    from django.core.cache import cache

    from tests.test_public_projects import make_project, make_site

    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    company, owner, _ = make_company("Оммавӣ ҶДММ", slug=f"pub{_tag()}")
    make_site(company)
    make_project(company, owner, code=f"PB{_tag()}")

    response = api.get("/api/public/v1/projects/?locale=tg", HTTP_HOST=f"{company.slug}.localhost")
    assert response.status_code == 200, getattr(response, "data", response)
    assert response.json()["count"] == 1
    cache.clear()
