"""Доираи ЛОИҲА дар МАРКАЗИ ҲУҶҶАТ + шартномаи денормализатсияи ``project_id``.

*** ЧАРО ИН МОДУЛ АЗ ҲАМА ФАРҚ МЕКУНАД ***

Ҳар домени дигар як ҷадвал ва як ``project_scope_field`` дорад. Маркази
ҳуҷҷат бошад рӯи ЯК ҷадвали ҲОСИЛАВӢ кор мекунад, ки 27 модели гуногунро
ҷамъ мекунад. Роҳи лоиҳа дар ҳар навъ дигар аст (``project``,
``unit.building.project``, ``downtime.equipment.current_project``), ва се
навъ умуман роҳ надорад. Ҳисоби доира ҳангоми ПУРСИШ маънои 27 ``JOIN``-и
шартиро дошт — маҳз ҳамон ``UNION``, ки ин ҷадвал барои гурехтан аз он сохта
шудааст. Аз ин рӯ ``project_id`` ДЕНОРМАЛИЗАТСИЯ шудааст.

*** НАРХИ ДЕНОРМАЛИЗАТСИЯ — ҲАМОҲАНГӢ. ДУ ҶОЙ ОНРО НИГОҲ МЕДОРАД ***

1. ``services_index.build_entry_fields`` — ЯГОНА ҷои ҳисоби ``project_id``.
   Ҳар се роҳи навиштани индекс (сигнали ``post_save``,
   ``schedule_reindex_many`` ва ``reindex_kind``) аз он мегузарад.
2. ``rebuild_document_index`` — тӯри бехатарӣ. Он ҷои ЯГОНАест, ки индекс аз
   сифр аз нав сохта мешавад, ва вазифаи шабонаи соати 04:15 онро ҳар рӯз
   медавонад. Агар он ``project_id``-ро пур намекард, ҲАР ИҶРО доираро
   хомӯшона мешикаст.

``test_the_nightly_rebuild_refreshes_the_project_column_instead_of_wiping_it``
маҳз банди 2-ро қулф мекунад — камбудие, ки дар лог ҲЕҶ ИЗ намегузошт.

*** МИГРАТСИЯ ВА BACKFILL ***

``0004`` сутунро илова мекунад, ``0005`` онро барои сатрҳои МАВҶУДА пур
мекунад. Бе ``0005`` ҳар сатри то ин мавҷ индексшуда ``NULL`` мемонд, ва
``NULL`` дар ин ҷадвал ДУ маънои гуногун дорад:

* навъи ``project_nullable=False`` → сатр аз доира БЕРУН → ҳуҷҷати дурусти
  лоиҳа барои мудири ҳамон лоиҳа НОПАДИД;
* навъи ``project_nullable=True`` → сатр ба ҲАМА намоён → худи камбудӣ боқӣ.

Ҳарду хомӯшанд. ``test_backfill_repairs_rows_indexed_before_the_column``
ҳамон ҳолати «сатри кӯҳна»-ро сунъӣ месозад ва ислоҳро месанҷад.
"""

from __future__ import annotations

import csv
import io
import uuid

import pytest
from django.core.management import call_command

from apps.documents import services_index
from apps.documents.models_index import DocumentIndexEntry
from apps.documents.registry import DOCUMENT_KINDS
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import authz, create_default_scope
from apps.subscriptions.models import Plan, Subscription

from .test_documents_index_wiring import KIND_BUILDERS, World

pytestmark = [pytest.mark.django_db, pytest.mark.security]

REGISTRY_URL = "/api/v1/documents/"
SEARCH_URL = "/api/v1/documents/search/"
EXPORT_URL = "/api/v1/documents/export/"

#: Навъҳое, ки реестр ошкоро БЕ лоиҳа эълон кардааст — сатри онҳо
#: умумиширкатист ва ба ҳеҷ доира намеафтад.
COMPANY_WIDE_KINDS = frozenset(
    code for code, kind in DOCUMENT_KINDS.items() if not kind.project_field
)
#: Навъҳое, ки пайванди лоиҳаи онҳо ИХТИЁРист ва сатри бе лоиҳа умумиширкатист.
NULLABLE_KINDS = frozenset(
    code for code, kind in DOCUMENT_KINDS.items() if kind.project_field and kind.project_nullable
)

_SEQ = {"n": 0}


def _tag() -> str:
    _SEQ["n"] += 1
    return f"{_SEQ['n']:05d}"


# --- ёридиҳандаҳо -------------------------------------------------------------
def _member(company, user, codes):
    """Нақши ФАРМОИШӢ бо маҷмӯи ДАҚИҚи кодҳо.

    Нақшҳои системии дорои ``document.export`` (``director``,
    ``document_controller``) ҳамзамон иҷозати дидани ҳар навъро доранд, вале
    ин ҷо маҷмӯи дақиқ лозим аст, то ҳеҷ навъ ба таври тасодуфӣ аз ҷавоб
    берун намонад ва тест «сабз»-и бардурӯғ надиҳад.
    """
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(company=company, code=f"doc{_tag()}", name="Нақши ҳуҷҷат")
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def _all_document_codes() -> list[str]:
    """Ҳар коди ``view_permission``/``confidential_permission``-и реестр."""
    codes = {"document.register_view", "document.search", "document.export"}
    for kind in DOCUMENT_KINDS.values():
        codes.add(kind.view_permission)
        if kind.confidential_permission:
            codes.add(kind.confidential_permission)
    return sorted(codes)


def _assign_to_project(company, user, project, role="engineer"):
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


def _build_everything(world: World, capture) -> dict[str, object]:
    """Як ҳуҷҷати ҲАР навъи реестр дар як дунё (як лоиҳа).

    ЯК блоки ``on_commit`` барои ҳамаи навъҳо: сигналҳо дар
    ``transaction.on_commit`` кор мекунанд ва ``pytest.mark.django_db``
    транзаксияро ҳеҷ гоҳ тасдиқ намекунад — бе ин fixture ҳар сатри индекс
    умуман навишта намешуд ва тест «сабз»-и бардурӯғ медод.
    """
    created: dict[str, object] = {}
    with capture(execute=True):
        for code in sorted(DOCUMENT_KINDS):
            created[code] = KIND_BUILDERS[code](world)
    return created


@pytest.fixture
def scene(make_company, make_user, auth_client, django_capture_on_commit_callbacks):
    """ДУ дунё дар ЯК ширкат: ҳар кадом лоиҳа, бино, объект ва муштарии худ.

    ``World`` гиреҳҳоро бо талабот месозад, бинобар ин ду нусхаи он ду ГРАФИ
    комилан ҷудо медиҳад — маҳз он чи барои санҷиши доира лозим аст.
    """
    company, owner, _ = make_company("Ҳуҷҷат ҶДММ", slug=f"docscope-{uuid.uuid4().hex[:8]}")
    world_a = World(company, owner)
    world_b = World(company, owner)
    objects_a = _build_everything(world_a, django_capture_on_commit_callbacks)
    objects_b = _build_everything(world_b, django_capture_on_commit_callbacks)

    scoped, stranger = make_user(), make_user()
    codes = _all_document_codes()
    _member(company, scoped, codes)
    _member(company, stranger, codes)
    _assign_to_project(company, scoped, world_a.project)

    return {
        "company": company,
        "owner": owner,
        "a": world_a,
        "b": world_b,
        "objects_a": objects_a,
        "objects_b": objects_b,
        "owner_client": auth_client(owner, company),
        "scoped_client": auth_client(scoped, company),
        "stranger_client": auth_client(stranger, company),
        "scoped_user": scoped,
    }


def _entry(scene, code, world_key):
    obj = scene[f"objects_{world_key}"][code]
    return DocumentIndexEntry.all_objects.get(company=scene["company"], kind=code, object_id=obj.pk)


def _kinds_in(response) -> set[str]:
    assert response.status_code == 200, response.data
    return {row["kind"] for row in response.json()["results"]}


def _entry_ids(response) -> set[str]:
    assert response.status_code == 200, response.data
    return {row["id"] for row in response.json()["results"]}


def _project_map(scene) -> dict[tuple[str, str], object]:
    """``(навъ, дунё) -> project_id`` — акси ҲОЛАТИ ҳозираи индекс.

    Интизории тестҳои поён аз ҲАМИН акс гирифта мешавад, на аз рӯйхати
    дастии навъҳо: реестр меафзояд, ва рӯйхати дастӣ рӯзи аввали афзоиш
    кӯҳна мешуд.
    """
    return {
        (code, world): _entry(scene, code, world).project_id
        for code in sorted(DOCUMENT_KINDS)
        for world in ("a", "b")
    }


# =============================================================================
# 1. Реестр — ҳар навъ роҳи худро эълон мекунад ва он ВОҚЕАН кор мекунад
# =============================================================================
def test_every_kind_declares_an_explicit_project_decision():
    """Ҳеҷ навъ бе қарори ошкор намемонад — ``project_nullable`` бе роҳ маъно надорад."""
    for code, kind in DOCUMENT_KINDS.items():
        if kind.project_nullable:
            assert kind.project_field, f"«{code}»: ``project_nullable`` бе ``project_field``"


def test_the_indexed_project_matches_the_registry_path_for_every_kind(scene):
    """Роҳи ЭЪЛОНШУДА бо ҳисоби ВОҚЕИИ индекс рост меояд — ҳар 27 навъ.

    Роҳи хато дар ``resolve_path`` хомӯшона ``None`` медиҳад, ва ``None``
    маънои «ҳуҷҷати бе лоиҳа» дорад. Бе ин тест навъи хатодор ё аз доира
    берун меафтод, ё ба ҳама намоён мешуд — ҳарду дар лог ИЗ намегузоранд.

    *** СЕ ҲОЛАТИ ИҶОЗАТДОДАШУДА ***

    1. навъи БЕ ``project_field`` → ҳамеша ``NULL``;
    2. навъи ``project_nullable`` → метавонад ``NULL`` бошад, зеро худи
       пайванд ихтиёрист (``payment_proof`` бе ``property``, техникаи бе
       лоиҳа, анбори марказӣ). Ин ҳолати ВОҚЕИИ маҳсулот аст, на камбудии
       фикстура;
    3. навъи ба лоиҳа БАСТА → ҳатман МАҲЗ лоиҳаи дунёи худ.

    Банди 3 сахттарин аст: он ҳар роҳи дуҳалқа ва сеҳалқаро
    (``unit.building.project``, ``handover.property.project``) бо маълумоти
    ВОҚЕӢ месанҷад. Навъе, ки роҳашро иваз кунад, фавран сурх мешавад.
    """
    for code, kind in DOCUMENT_KINDS.items():
        entry_a = _entry(scene, code, "a")
        entry_b = _entry(scene, code, "b")
        if code in COMPANY_WIDE_KINDS:
            assert entry_a.project_id is None, code
            assert entry_b.project_id is None, code
            continue
        if entry_a.project_id is None:
            assert kind.project_nullable, (
                f"«{code}» ба лоиҳа БАСТА аст, вале роҳи «{kind.project_field}» "
                "дар маълумоти воқеӣ ба ``None`` расид"
            )
            assert entry_b.project_id is None, code
            continue
        assert entry_a.project_id == scene["a"].project.pk, f"{code} ({kind.project_field})"
        assert entry_b.project_id == scene["b"].project.pk, f"{code} ({kind.project_field})"


def test_at_least_one_kind_of_each_shape_exists(scene):
    """Муҳофизи ПӮШИШ: се шакли боло бояд ҲАР СЕ дар фикстура вуҷуд дошта бошанд.

    Бе ин тест шохаи «навъи ба лоиҳа баста» метавонист рӯзе ХОЛӢ монад ва
    тести боло бе ягон assert-и воқеӣ сабз мешуд.
    """
    bound = {
        code
        for code in DOCUMENT_KINDS
        if code not in COMPANY_WIDE_KINDS and _entry(scene, code, "a").project_id is not None
    }
    assert COMPANY_WIDE_KINDS, "реестр ягон навъи умумиширкатӣ надорад"
    assert NULLABLE_KINDS, "реестр ягон навъи ``project_nullable`` надорад"
    assert len(bound) >= 10, sorted(bound)


# =============================================================================
# 2. Феҳрист ва ҷустуҷӯ — доира ба ҳар навъ ҶУДО зада мешавад
# =============================================================================
def test_owner_sees_both_projects(scene):
    listed = scene["owner_client"].get(f"{REGISTRY_URL}?page_size=200")
    assert _kinds_in(listed) == set(DOCUMENT_KINDS)
    assert listed.json()["count"] == 2 * len(DOCUMENT_KINDS)


def test_scoped_user_loses_the_foreign_project_but_keeps_the_company_wide_rows(scene):
    """Қоида ЯК ҷумла аст: сатр бо лоиҳаи БЕГОНА меравад, сатри ``NULL`` мемонад.

    Интизорӣ аз ХУДИ сатр гирифта мешавад, на аз рӯйхати дастӣ: рӯйхат рӯзи
    аввали иваз шудани реестр кӯҳна мешуд ва тест ба «сабз»-и бемаънӣ
    мегузашт.
    """
    listed = scene["scoped_client"].get(f"{REGISTRY_URL}?page_size=200")
    ids = _entry_ids(listed)

    for code in sorted(DOCUMENT_KINDS):
        own = _entry(scene, code, "a")
        assert str(own.pk) in ids, f"{code}: сатри лоиҳаи ХУД гум шуд"
        foreign = _entry(scene, code, "b")
        if foreign.project_id is None:
            assert str(foreign.pk) in ids, f"{code}: сатри умумиширкатӣ пинҳон шуд"
        else:
            assert str(foreign.pk) not in ids, f"{code}: сатри лоиҳаи БЕГОНА фош шуд"


def test_user_without_any_assignment_keeps_only_the_project_less_rows(scene):
    """``()`` ≠ «филтр нест» — вале сатри ``NULL``-и умумиширкатӣ мемонад."""
    listed = scene["stranger_client"].get(f"{REGISTRY_URL}?page_size=200")
    expected = {
        str(entry.pk)
        for entry in DocumentIndexEntry.all_objects.filter(company=scene["company"])
        if entry.project_id is None
    }
    assert expected, "фикстура ягон сатри бе лоиҳа надорад"
    assert _entry_ids(listed) == expected


def test_a_document_of_a_foreign_project_is_404_not_403(scene):
    entry = _entry(scene, "unit_document", "b")
    response = scene["scoped_client"].get(f"{REGISTRY_URL}{entry.pk}/")
    assert response.status_code == 404, response.data


def test_search_goes_through_the_same_scope_as_the_list(scene):
    """Ҷустуҷӯ роҳи ДУЮМи хониш аст — ва аз ҳамон ``index_queryset`` мегузарад."""
    owner = scene["owner_client"].get(f"{SEARCH_URL}?q=&page_size=200")
    scoped = scene["scoped_client"].get(f"{SEARCH_URL}?q=&page_size=200")
    assert _entry_ids(scoped) < _entry_ids(owner)
    assert str(_entry(scene, "unit_document", "b").pk) not in _entry_ids(scoped)


def test_a_nullable_kind_is_narrowed_when_it_has_a_project_and_shared_when_it_has_none(scene):
    """``project_nullable`` ДУ шоха дорад — ҳарду дар ЯК тест санҷида мешаванд.

    Танҳо ҳамин ҷуфт исбот мекунад, ки ``NULL`` «ба ҳама» аст ва қимати
    ВОҚЕӢ ҳамоно танг мекунад. Тести як-шоха метавонист бо филтри умуман
    ношуда низ сабз шавад.
    """
    code = sorted(NULLABLE_KINDS)[0]
    entry = _entry(scene, code, "b")
    url = f"{REGISTRY_URL}?page_size=200&kind={code}"

    DocumentIndexEntry.all_objects.filter(pk=entry.pk).update(project_id=scene["b"].project.pk)
    assert str(entry.pk) not in _entry_ids(scene["scoped_client"].get(url))

    DocumentIndexEntry.all_objects.filter(pk=entry.pk).update(project_id=None)
    assert str(entry.pk) in _entry_ids(scene["stranger_client"].get(url))


def test_non_nullable_kinds_hide_the_project_less_row(scene):
    """``project_nullable=False`` → ``NULL`` маънои «маълум нест» ва fail-closed.

    Ҳамон ҳолати сатри КӮҲНАи то мигратсияи ``0005``. Он ба ҳама намоён
    НАМЕШАВАД — ва маҳз барои ҳамин backfill дар занҷири деплой меистад.
    """
    code = "unit_document"
    assert not DOCUMENT_KINDS[code].project_nullable
    entry = _entry(scene, code, "a")
    DocumentIndexEntry.all_objects.filter(pk=entry.pk).update(project_id=None)

    listed = scene["scoped_client"].get(f"{REGISTRY_URL}?page_size=200&kind={code}")
    assert str(entry.pk) not in _entry_ids(listed)
    # Соҳиб ҳамоно мебинад: доираи ӯ ``None`` аст ва филтр умуман зада намешавад.
    assert str(entry.pk) in _entry_ids(
        scene["owner_client"].get(f"{REGISTRY_URL}?page_size=200&kind={code}")
    )


# =============================================================================
# 3. ДЕНОРМАЛИЗАТСИЯ — ду ҷои ҳамоҳангӣ
# =============================================================================
def test_the_nightly_rebuild_refreshes_the_project_column_instead_of_wiping_it(scene):
    """⚠️ Камбудии ХОМӮШТАРИН: ``rebuild_document_index`` сутунро тоза кунад.

    Фармон (ва вазифаи шабонаи соати 04:15) ҳар сатрро аз нав менависад. Агар
    он ``project_id``-ро намедонист, ҳар субҳ доира ба ҳолати «ҳама ``NULL``»
    бармегашт: навъҳои ба лоиҳа баста барои мудирон нопадид, навъҳои
    ``nullable`` ба ҳама намоён. Ҳеҷ хато, ҳеҷ лог.

    Аз ин рӯ ин ҷо сутун ошкоро ВАЙРОН карда мешавад ва баъд фармон давонда
    мешавад — сабзии тест маънои «фармон онро ПУР мекунад»-ро дорад.
    """
    before = _project_map(scene)
    assert any(value is not None for value in before.values())

    DocumentIndexEntry.all_objects.filter(company=scene["company"]).update(project_id=None)
    call_command("rebuild_document_index", company=str(scene["company"].pk))

    assert _project_map(scene) == before

    # Ва ҷавоби API дубора танг аст — на «ҳама» ва на «ҳеҷ».
    listed = _entry_ids(scene["scoped_client"].get(f"{REGISTRY_URL}?page_size=200"))
    assert str(_entry(scene, "unit_document", "b").pk) not in listed
    assert str(_entry(scene, "unit_document", "a").pk) in listed


def test_backfill_repairs_rows_indexed_before_the_column(scene):
    """Ҳамон коре, ки мигратсияи ``0005`` дар деплой мекунад.

    ``backfill_project_ids`` роҳи СЕЮМи навиштани индекс НЕСТ: он ҳамон
    ``registry.project_field`` ва ҳамон ``resolve_path``-ро истифода мебарад
    ва танҳо як сутунро мегузорад (``search_vector`` даст намехӯрад).
    """
    before = _project_map(scene)
    filled = sum(1 for value in before.values() if value is not None)
    assert filled, "фикстура ягон сатри ба лоиҳа баста надорад"

    DocumentIndexEntry.all_objects.filter(company=scene["company"]).update(project_id=None)

    assert services_index.backfill_project_ids() == filled
    assert _project_map(scene) == before


def test_backfill_is_idempotent(scene):
    """Иҷрои такрорӣ ҳеҷ сатрро тағйир намедиҳад — фармон бехатар такрор мешавад."""
    services_index.backfill_project_ids()
    assert services_index.backfill_project_ids() == 0


def test_backfill_on_an_empty_index_touches_no_domain_table(scene):
    """Насби НАВ: ҷадвал холӣ → ҳеҷ модели домен хонда намешавад.

    Маҳз ин хосият мигратсияи ``0005``-ро дар базаи нав (ва дар ҳар тест)
    бехатар мекунад: тартиби мигратсияҳои аппҳои дигар ба он таъсир надорад.
    """
    DocumentIndexEntry.all_objects.all().delete()
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    with CaptureQueriesContext(connection) as captured:
        assert services_index.backfill_project_ids() == 0
    foreign = [
        query["sql"]
        for query in captured.captured_queries
        if "documents_index_entry" not in query["sql"]
    ]
    assert foreign == [], foreign


def test_the_index_writer_is_the_single_place_that_computes_the_project(scene):
    """Сатри НАВ бе лоиҳа сохта намешавад — ҳар роҳ аз ``build_entry_fields``.

    Ин ҷо ҳамон роҳи сигнали ``post_save`` месанҷад: объекти домен лоиҳаи
    худро иваз мекунад ва индекс бе ҳеҷ фармони дастӣ ҳамроҳ меравад.
    """
    kind = DOCUMENT_KINDS["equipment_document"]
    document = scene["objects_a"]["equipment_document"]
    equipment = document.equipment
    assert kind.project_field == "equipment.current_project"

    equipment.current_project = scene["b"].project
    equipment.save(update_fields=["current_project", "updated_at"])
    # Ҳуҷҷат бо худи техника кӯчид — индекс аз ҳамон ҷо мехонад.
    services_index.reindex_document("equipment_document", document)

    assert _entry(scene, "equipment_document", "a").project_id == scene["b"].project.pk


# =============================================================================
# 4. Содирот — ҲАМОН маҷмӯа, ки экран
# =============================================================================
def _csv_rows(response) -> list[dict[str, str]]:
    body = b"".join(response.streaming_content).decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(body)))


def test_the_export_file_carries_exactly_the_rows_of_the_screen(scene):
    """Содирот ва феҳрист як функсияро даъват мекунанд — фарқ имконнопазир."""
    listed = scene["scoped_client"].get(f"{REGISTRY_URL}?page_size=500")
    exported = scene["scoped_client"].get(EXPORT_URL)
    assert exported.status_code == 200, exported

    assert len(_csv_rows(exported)) == listed.json()["count"]


def test_the_export_of_a_scoped_user_is_smaller_than_the_owner_export(scene):
    owner_rows = _csv_rows(scene["owner_client"].get(EXPORT_URL))
    scoped_rows = _csv_rows(scene["scoped_client"].get(EXPORT_URL))
    assert len(scoped_rows) < len(owner_rows)


# =============================================================================
# 5. Дарвозаи ``Feature.EXPORTS`` — ХОНИШ кушода, СОДИРОТ фурӯхташаванда
# =============================================================================
@pytest.fixture
def seeded_plans(db):
    call_command("seed_plans")


def _attach_plan(company, code: str) -> Subscription:
    plan = Plan.objects.get(code=code)
    subscription = Subscription.objects.get(company=company)
    subscription.plan = plan
    subscription.plan_code = plan.code
    subscription.status = Subscription.Status.ACTIVE
    subscription.save()
    return subscription


def test_starter_cannot_export_the_document_registry(seeded_plans, scene):
    """`starter` (490 сомонӣ) содиротро НАМЕХАРАД — ниг. `seed_plans`."""
    _attach_plan(scene["company"], "starter")
    refused = scene["owner_client"].get(EXPORT_URL)
    assert refused.status_code == 403, refused
    assert refused.json()["error"]["code"] == "feature_not_available"


def test_professional_can_export_the_document_registry(seeded_plans, scene):
    _attach_plan(scene["company"], "professional")
    allowed = scene["owner_client"].get(EXPORT_URL)
    assert allowed.status_code == 200, allowed


def test_starter_still_reads_and_searches_the_registry(seeded_plans, scene):
    """Дарвоза дар СОДИРОТ аст, на дар хониш.

    Маркази ҳуҷҷат ҳастаи маҳсул аст: бастани хониш ба план маънои онро
    дошт, ки ширкати `starter` ҳуҷҷатҳои ХУДРО намебинад.
    """
    _attach_plan(scene["company"], "starter")
    assert scene["owner_client"].get(REGISTRY_URL).status_code == 200
    assert scene["owner_client"].get(f"{SEARCH_URL}?q=").status_code == 200


def test_authz_contract_none_is_not_the_empty_tuple(scene):
    membership = Membership.objects.get(company=scene["company"], user=scene["scoped_user"])
    scope = authz.project_scope_ids(membership)
    assert scope == (scene["a"].project.pk,)
    assert authz.project_scope_ids(None) == ()
    assert (
        authz.project_scope_ids(
            Membership.objects.get(company=scene["company"], user=scene["owner"])
        )
        is None
    )
