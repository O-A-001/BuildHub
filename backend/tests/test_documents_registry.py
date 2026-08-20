"""Phase 13 W0-A — реестри ҳуҷҷат, индекс ва сарҳади федератсия.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад:

1. чор инварианти реестр ҳангоми import ``RuntimeError`` медиҳанд;
2. ҲАР модели дорои FK ба ``files.FileObject`` ё дар реестр аст, ё дар
   ``FILE_FK_EXCLUSIONS`` бо сабаб — пӯшиши ОШКОР;
3. корбари бе иҷозати навъ сатрҳои он навъро НАМЕБИНАД (қоидаи амниятии
   ягонаи модул);
4. ҳуҷҷати махфӣ бе ``*_view_confidential`` намоён нест;
5. ҷустуҷӯ дар ҳарду роҳ (FTS ва fallback) кор мекунад;
6. throttle пас аз ҳад ``429`` медиҳад;
7. кодҳои нави хато дар ҳар СЕ ҷой ҳастанд;
8. ``check_throttle_scopes`` тоза ва ``EVENT_CATALOG`` кодҳои навро дорад.

URL-ҳо аз URLconf-и ВОҚЕИИ лоиҳа гирифта мешаванд (``/api/v1/documents/…``) —
``pytest.mark.urls``-и хусусӣ истифода НАМЕШАВАД.
"""

from __future__ import annotations

import dataclasses
import uuid

import pytest
from django.apps import apps as django_apps
from django.db import connection

from apps.common import exceptions as err
from apps.common.api.errors import DEFAULT_HTTP_STATUS, ErrorCode
from apps.common.throttling import DOCUMENT_SCOPES, ThrottleScope, missing_throttle_scopes
from apps.documents import registry as registry_module
from apps.documents import services_index
from apps.documents.models_index import DocumentIndexEntry
from apps.documents.registry import (
    DOCUMENT_KINDS,
    FILE_FK_EXCLUSIONS,
    DocumentKind,
    kinds_for_permissions,
)
from apps.memberships.models import Membership
from apps.permissions.constants import ALL_CODES
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import create_default_scope

pytestmark = pytest.mark.django_db

KINDS_URL = "/api/v1/documents/kinds/"
REGISTRY_URL = "/api/v1/documents/"
SEARCH_URL = "/api/v1/documents/search/"


# =============================================================================
# ёридиҳандаҳо
# =============================================================================
def _member_with_permissions(company, user, codes, *, role_code="doc-custom"):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо — ҳамон намунаи ``test_crm_notes``.

    *** ЧАРО ``project.view_all`` ҲАМЕША ИЛОВА МЕШАВАД ***

    Ин файл дарвозаи НАВЪ ва МАХФИЯТро мустаҳкам мекунад, на доираи лоиҳаро.
    Сатрҳои ``_entry()`` ҚАСДАН бе объекти домен сохта мешаванд ва
    ``project_id`` надоранд — пас аз мавҷи доира онҳо барои навъи ба лоиҳа
    баста «маълум нест → пинҳон» мешаванд ва чор тести ин файл ба сабаби
    доира сурх мешуданд, яъне дарвозаи навъ дигар санҷида намешуд.

    Актёр ошкоро УМУМИШИРКАТӢ карда мешавад — доира ҳеҷ ҷо хомӯш намешавад.
    Худи доира дар ``tests/test_documents_project_scope.py`` санҷида мешавад.
    """
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in (*codes, "project.view_all"):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    from apps.permissions.models import MembershipRole

    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def _entry(company, kind, **overrides):
    """Сатри индекс мустақим — бе объекти домен.

    Индекс ҶАДВАЛИ ҲОСИЛАВӢ аст ва сарҳад ТАНҲО аз он мехонад, бинобар ин
    санҷиши филтр объекти воқеии доменро талаб намекунад. Ин қасдан аст:
    сохтани 24 фикстураи домен тестро ба такрори ҳар як домен табдил медод.
    """
    data = {
        "company": company,
        "kind": kind,
        "object_id": uuid.uuid4(),
        "module": DOCUMENT_KINDS[kind].module,
        "title": "Ҳуҷҷати озмоишӣ",
        "number": "",
        "filename": "",
        "owner_label": "",
        "is_confidential": False,
    }
    data.update(overrides)
    return DocumentIndexEntry.objects.create(**data)


def _replace(kind: DocumentKind, **changes) -> DocumentKind:
    return dataclasses.replace(kind, **changes)


# =============================================================================
# 1. Чор инварианти реестр
# =============================================================================
def _build_with(kind: DocumentKind):
    """``_build``-ро бо ЯК навъи иваз шуда медавонад."""
    original = registry_module._KINDS
    registry_module._KINDS = (kind,)
    try:
        return registry_module._build()
    finally:
        registry_module._KINDS = original


@pytest.fixture
def sample_kind() -> DocumentKind:
    return DOCUMENT_KINDS["unit_document"]


def test_invariant_unknown_model_path_raises(sample_kind):
    with pytest.raises(RuntimeError, match="import намешавад|модели Django нест"):
        _build_with(_replace(sample_kind, model_path="apps.properties.models.NoSuchDocument"))


def test_invariant_unknown_permission_raises(sample_kind):
    with pytest.raises(RuntimeError, match="apps/permissions/constants.py"):
        _build_with(_replace(sample_kind, view_permission="unit_document.view_typo"))


def test_invariant_unknown_confidential_permission_raises(sample_kind):
    with pytest.raises(RuntimeError, match="confidential_permission"):
        _build_with(_replace(sample_kind, confidential_permission="unit_document.secret"))


def test_invariant_unknown_field_raises(sample_kind):
    with pytest.raises(RuntimeError, match="чунин майдон надорад|title_field"):
        _build_with(_replace(sample_kind, title_field="no_such_field"))


def test_invariant_file_field_must_reach_file_object(sample_kind):
    """``file_field``-и ба FK-и дигар ишоракунанда қабул НАМЕШАВАД."""
    with pytest.raises(RuntimeError, match="files.FileObject"):
        _build_with(_replace(sample_kind, file_field="unit"))


def test_invariant_duplicate_code_raises(sample_kind):
    original = registry_module._KINDS
    registry_module._KINDS = (sample_kind, sample_kind)
    try:
        with pytest.raises(RuntimeError, match="такрор"):
            registry_module._build()
    finally:
        registry_module._KINDS = original


def test_dotted_file_path_is_accepted_for_construction_document():
    """``ConstructionDocument`` файлро тавассути ``current_revision`` дорад."""
    kind = DOCUMENT_KINDS["construction_document"]
    assert kind.file_field == "current_revision.file"
    # Реестр аллакай сохта шудааст — яъне занҷир воқеан ба FileObject мерасад.
    assert kind.code in DOCUMENT_KINDS


# =============================================================================
# 2. Пӯшиш — ҳеҷ модели файлдор хомӯшона берун намемонад
# =============================================================================
def _file_fk_paths() -> set[str]:
    """Ҳамаи ``app.Model.field``-ҳое, ки FK ба ``files.FileObject`` доранд."""
    paths: set[str] = set()
    for model in django_apps.get_models():
        if model._meta.label == "files.FileObject":
            continue
        for field in model._meta.get_fields():
            related = getattr(field, "related_model", None)
            if related is None or not getattr(field, "concrete", False):
                continue
            if related._meta.label == "files.FileObject":
                paths.add(f"{model._meta.app_label}.{model.__name__}.{field.name}")
    return paths


def _registered_file_paths() -> set[str]:
    """``app.Model.field``-и ҳар навъи реестр (қадами ОХИРини ``file_field``)."""
    from importlib import import_module

    paths: set[str] = set()
    for kind in DOCUMENT_KINDS.values():
        module_path, _, class_name = kind.model_path.rpartition(".")
        model = getattr(import_module(module_path), class_name)
        current = model
        for part in kind.file_field.split("."):
            field = current._meta.get_field(part)
            related = getattr(field, "related_model", None)
            if related is not None and related._meta.label == "files.FileObject":
                paths.add(f"{current._meta.app_label}.{current.__name__}.{part}")
            if related is not None:
                current = related
    return paths


def test_every_file_fk_is_registered_or_excluded():
    """ҲАР FK ба ``files.FileObject`` ё дар реестр аст, ё дар истиснопҳо.

    Ин тести ПӮШИШИ ОШКОР аст. Бе он модели нави дорои файл (масалан
    ``ContractAddendum`` дар мавҷи оянда) ба маркази ҳуҷҷат намеафтод ва ҳеҷ
    кас инро пай намебурд — корбар танҳо мебинад, ки ҳуҷҷаташ «дар ҷустуҷӯ
    нест», бе ҳеҷ хато.
    """
    actual = _file_fk_paths()
    covered = _registered_file_paths() | set(FILE_FK_EXCLUSIONS)
    missing = sorted(actual - covered)
    assert missing == [], (
        "Ин моделҳо FK ба files.FileObject доранд, вале на дар DOCUMENT_KINDS "
        "ҳастанд, на дар FILE_FK_EXCLUSIONS: " + ", ".join(missing)
    )


def test_exclusions_are_real_and_explained():
    """Ҳар истисноп бояд ба FK-и ҲАҚИҚӢ ишора кунад ва САБАБ дошта бошад."""
    actual = _file_fk_paths()
    stale = sorted(set(FILE_FK_EXCLUSIONS) - actual)
    assert stale == [], f"истиснопи кӯҳна (чунин FK дигар нест): {stale}"
    for path, reason in FILE_FK_EXCLUSIONS.items():
        assert len(reason.strip()) >= 20, f"сабаби «{path}» хеле кӯтоҳ аст"


def test_registry_metadata_is_consistent():
    """Код, калиди i18n, модул ва шаблони URL — қарордоди оммавӣ."""
    for code, kind in DOCUMENT_KINDS.items():
        assert kind.code == code
        assert kind.label_key == f"documents.kinds.{code}.label"
        assert kind.module, f"«{code}» модул надорад"
        assert kind.url_template.startswith("/"), f"«{code}» URL-и нисбӣ надорад"
        assert kind.view_permission in ALL_CODES
        if kind.confidential_permission:
            assert kind.confidential_permission in ALL_CODES


def test_every_kind_url_template_renders():
    """Шаблони вайрон набояд то браузери корбар зинда монад."""
    from apps.documents.serializers import DocumentIndexEntrySerializer

    serializer = DocumentIndexEntrySerializer()
    for code in DOCUMENT_KINDS:
        entry = DocumentIndexEntry(
            kind=code, object_id=uuid.uuid4(), owner_id=uuid.uuid4(), module="x"
        )
        assert serializer.get_url(entry), f"«{code}» URL насохт"


# =============================================================================
# 2.5. ``url_template`` бояд ба роҳи ВОҚЕИИ Next.js расад
# =============================================================================
# *** ЧАРО ИН ТЕСТ ҲАСТ ***
#
# ``test_every_kind_url_template_renders`` танҳо месанҷад, ки шаблон ба САТР
# табдил меёбад, ва ``test_registry_metadata_is_consistent`` танҳо месанҷад, ки
# он бо «/» сар мешавад. Ҳарду тест «сабз» буданд, дар ҳоле ки 16 навъ аз 27 ба
# роҳе мебурданд, ки дар `app/(protected)/` УМУМАН ВУҶУД НАДОШТ — корбар дар
# маркази ҳуҷҷат танҳо саҳифаи 404-и Next.js-ро мегирифт.
#
# Ин тест реестрро бо сохтори ФАЙЛИИ router-и Next.js муқоиса мекунад: барои ҳар
# ``url_template`` бояд ФАЙЛИ ``page.tsx``-и мувофиқ бошад.
#
# *** ЧАРО СЕГМЕНТИ СТАТИКӢ БА СЕГМЕНТИ ДИНАМИКӢ МУВОФИҚ НАМЕШАВАД ***
#
# Next.js роҳи `/customers/requests`-ро ба route-и `/customers/[customerId]`
# мувофиқ мекунад ва 200 бармегардонад — яъне саҳифаи муштарии ДУРӮҒИН кушода
# мешавад, бе ҳеҷ хато. Танҳо `curl` бо коди 200 ин хатогиро ҳеҷ гоҳ намебинад.
# Бинобар ин қоидаи мувофиқат САХТ аст: матн танҳо ба матн, `{...}` танҳо ба
# `[...]`. Маҳз ҳамин қоида ҳамон «200-и нодуруст»-ро сурх мекунад.
_NEXT_APP_DIR = "frontend/apps/dashboard/app/(protected)"


def _next_app_dir():
    """Каталоги route-и dashboard-ро меёбад — на аз ``cwd``, на аз роҳи собит.

    Тест аз ``backend/``, аз реши repo ва дар контейнери ``buildhub-backend:test``
    (``BASE_DIR=/app``) давонда мешавад. Ҷустуҷӯ аз ҲАМИН ФАЙЛ ва аз ``BASE_DIR``
    боло меравад — ҳамон намунаи ``tests/test_deployment.py::_repo_file``.

    ``docker-compose.test.yml`` ин каталогро танҳо-барои-хониш васл мекунад, то
    санҷиш дар CI ВОҚЕАН иҷро шавад, на хомӯшона skip гардад.
    """
    from pathlib import Path

    from django.conf import settings

    starts = [Path(__file__).resolve(), Path(settings.BASE_DIR).resolve()]
    for start in starts:
        for parent in start.parents:
            candidate = parent / _NEXT_APP_DIR
            if candidate.is_dir():
                return candidate
    pytest.skip(
        f"«{_NEXT_APP_DIR}» дастрас нест — ин санҷиш аз host ё аз stack-и "
        "docker-compose.test.yml (ки ин каталогро васл мекунад) иҷро шавад"
    )
    raise AssertionError("unreachable")  # pragma: no cover


def _next_route_segments():
    """Ҳар ``page.tsx``-и ``app/(protected)`` → tuple-и сегментҳои роҳ.

    Гурӯҳҳои route (``(protected)``, ``(field)``) сегменти URL НЕСТАНД ва
    партофта мешаванд — маҳз ҳамон коре, ки худи Next.js мекунад.
    """
    app_dir = _next_app_dir()
    routes = set()
    for page in app_dir.rglob("page.tsx"):
        relative = page.relative_to(app_dir).parent
        segments = tuple(
            part for part in relative.parts if not (part.startswith("(") and part.endswith(")"))
        )
        routes.add(segments)
    assert routes, f"дар {app_dir} ягон page.tsx нест — тест маънои худро гум кард"
    return routes


def _template_segments(url_template: str) -> tuple[str, ...]:
    """Роҳи шаблон бе query-string → сегментҳо (``?doc={id}`` сарф намешавад)."""
    path = url_template.split("?", 1)[0].split("#", 1)[0]
    return tuple(part for part in path.split("/") if part)


def _route_matches(template: tuple[str, ...], route: tuple[str, ...]) -> bool:
    if len(template) != len(route):
        return False
    for want, have in zip(template, route):
        is_placeholder = want.startswith("{") and want.endswith("}")
        is_dynamic = have.startswith("[") and have.endswith("]")
        if is_placeholder != is_dynamic:
            # `{owner_id}` бояд ба `[unitId]` афтад ва матни собит — ба матни
            # собит. Ҳар омехта ё 404 аст, ё саҳифаи НОДУРУСТи хомӯш.
            return False
        if not is_placeholder and want != have:
            return False
    return True


def test_every_kind_url_template_points_at_a_real_next_route():
    """Ҳар ``url_template`` бояд ``page.tsx``-и ВОҚЕӢ дошта бошад."""
    routes = _next_route_segments()
    broken = []
    for code, kind in DOCUMENT_KINDS.items():
        segments = _template_segments(kind.url_template)
        if not any(_route_matches(segments, route) for route in routes):
            broken.append(f"{code} → {kind.url_template}")
    assert broken == [], (
        "Ин навъҳо ба роҳе мебаранд, ки дар frontend/apps/dashboard/app/(protected) "
        "ВУҶУД НАДОРАД (корбар 404 ё саҳифаи нодуруст мегирад):\n  " + "\n  ".join(broken)
    )


def test_url_template_placeholders_are_only_id_and_owner_id():
    """``entry_url`` танҳо ``id``/``owner_id``/``kind``-ро медиҳад.

    Ҳар калиди дигар ``KeyError`` мешавад ва ``entry_url`` сатри ХОЛӢ
    бармегардонад — яъне истиноди «мурда» дар UI, бе ҳеҷ хатои сервер.
    """
    import re

    allowed = {"id", "owner_id", "kind"}
    for code, kind in DOCUMENT_KINDS.items():
        used = set(re.findall(r"\{([a-z_]+)\}", kind.url_template))
        assert (
            used <= allowed
        ), f"«{code}» калиди ношиносро истифода мебарад: {sorted(used - allowed)}"


def test_kinds_without_owner_field_never_use_owner_id_in_the_url():
    """Навъи бе ``owner_field`` ҳеҷ гоҳ ``{owner_id}``-ро дар роҳ нагирад.

    ``entry_url`` ``owner_id``-и холиро ба сатри холӣ табдил медиҳад, яъне
    `/a/{owner_id}/b` ба `/a//b` мубаддал мешуд — 404-и хомӯш.
    """
    for code, kind in DOCUMENT_KINDS.items():
        if kind.owner_field is None:
            assert "{owner_id}" not in kind.url_template, (
                f"«{code}» ``owner_field`` надорад, вале роҳи он ба ``{{owner_id}}`` "
                f"такя мекунад: {kind.url_template}"
            )


# =============================================================================
# 3. Иҷозат — сатри навъи иҷозатнадошта УМУМАН нест
# =============================================================================
def test_kinds_for_permissions_drops_kinds_without_view_permission():
    allowed = kinds_for_permissions(lambda code: code == "unit_document.view")
    assert set(allowed) == {"unit_document"}
    # Иҷозати махфият нест — сатрҳои махфӣ намоён намешаванд.
    assert allowed["unit_document"] is False


def test_kinds_for_permissions_reports_confidential_access():
    allowed = kinds_for_permissions(
        lambda code: code in {"unit_document.view", "unit_document.view_confidential"}
    )
    assert allowed == {"unit_document": True}


def test_registry_hides_rows_of_kinds_the_user_cannot_view(make_company, make_user, auth_client):
    """Бе ``unit_document.view`` сатрҳои он навъ дар ҷавоб НЕСТАНД."""
    company, _owner, _ = make_company("Acme", slug="acme-doc-perm")
    user = make_user("engineer@example.com")
    _member_with_permissions(
        company, user, ["document.register_view", "construction.view"], role_code="eng"
    )
    _entry(company, "unit_document", title="Шартномаи объект")
    visible = _entry(company, "daily_report_attachment", title="Акси ҳисоботи рӯзона")

    resp = auth_client(user, company).get(REGISTRY_URL)

    assert resp.status_code == 200
    ids = {row["id"] for row in resp.data["results"]}
    assert ids == {str(visible.pk)}


def test_registry_entry_point_permission_is_required(make_company, make_user, auth_client):
    """Бе ``document.register_view`` дари вуруд УМУМАН кушода намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme-doc-gate")
    user = make_user("nobody@example.com")
    _member_with_permissions(company, user, ["unit_document.view"], role_code="nogate")

    resp = auth_client(user, company).get(REGISTRY_URL)

    assert resp.status_code == 403
    assert resp.data["error"]["code"] == ErrorCode.PERMISSION_DENIED


def test_kinds_catalog_only_lists_allowed_kinds(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-doc-kinds")
    user = make_user("catalog@example.com")
    _member_with_permissions(
        company, user, ["document.register_view", "unit_document.view"], role_code="cat"
    )

    resp = auth_client(user, company).get(KINDS_URL)

    assert resp.status_code == 200
    assert [row["code"] for row in resp.data] == ["unit_document"]
    assert resp.data[0]["can_view_confidential"] is False
    assert resp.data[0]["label_key"] == "documents.kinds.unit_document.label"


def test_cross_tenant_rows_are_invisible(make_company, make_user, auth_client):
    """Сатри ширкати бегона намоён нест — изолятсияи tenant."""
    company_a, _owner_a, _ = make_company("Acme", slug="acme-doc-a")
    company_b, _owner_b, _ = make_company("Beta", slug="beta-doc-b")
    user = make_user("tenant@example.com")
    _member_with_permissions(
        company_a, user, ["document.register_view", "unit_document.view"], role_code="ta"
    )
    _entry(company_b, "unit_document", title="Ҳуҷҷати ширкати дигар")

    resp = auth_client(user, company_a).get(REGISTRY_URL)

    assert resp.status_code == 200
    assert resp.data["results"] == []


def test_customer_membership_cannot_reach_the_registry(make_company, make_user, auth_client):
    """Узвияти муштарӣ ба маркази ҳуҷҷат роҳ НАДОРАД."""
    company, _owner, _ = make_company("Acme", slug="acme-doc-cust")
    user = make_user("client@example.com")
    membership = _member_with_permissions(
        company, user, ["document.register_view"], role_code="cust"
    )
    membership.member_type = Membership.MemberType.CUSTOMER
    membership.save(update_fields=["member_type"])

    resp = auth_client(user, company).get(REGISTRY_URL)

    assert resp.status_code == 403


# =============================================================================
# 4. Махфият
# =============================================================================
def test_confidential_rows_need_the_confidential_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-doc-conf")
    user = make_user("plain@example.com")
    _member_with_permissions(
        company, user, ["document.register_view", "unit_document.view"], role_code="plain"
    )
    _entry(company, "unit_document", title="Махфӣ", is_confidential=True)
    plain = _entry(company, "unit_document", title="Оддӣ", is_confidential=False)

    resp = auth_client(user, company).get(REGISTRY_URL)

    assert [row["id"] for row in resp.data["results"]] == [str(plain.pk)]


def test_confidential_rows_are_visible_with_the_extra_permission(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company("Acme", slug="acme-doc-conf2")
    user = make_user("trusted@example.com")
    _member_with_permissions(
        company,
        user,
        ["document.register_view", "unit_document.view", "unit_document.view_confidential"],
        role_code="trusted",
    )
    _entry(company, "unit_document", title="Махфӣ", is_confidential=True)

    resp = auth_client(user, company).get(REGISTRY_URL)

    assert resp.data["count"] == 1


def test_kind_is_confidential_uses_the_declared_field():
    """``confidential_field``/``confidential_values`` мантиқи сатрро месозанд."""
    unit_kind = DOCUMENT_KINDS["unit_document"]
    assert unit_kind.is_confidential(type("O", (), {"is_confidential": True})()) is True
    assert unit_kind.is_confidential(type("O", (), {"is_confidential": False})()) is False

    # Навъи бе махфият — ҳамеша ``False``.
    assert DOCUMENT_KINDS["daily_report_attachment"].is_confidential(object()) is False

    # ``visibility`` матнист: танҳо қиматҳои эълоншуда махфӣ мешаванд.
    handover = DOCUMENT_KINDS["handover_document"]
    assert handover.is_confidential(type("O", (), {"visibility": "internal"})()) is True
    assert handover.is_confidential(type("O", (), {"visibility": "customer_visible"})()) is False

    # Навъи ПУРРА махфӣ (``confidential_field`` нест).
    assert DOCUMENT_KINDS["worker_document"].is_confidential(object()) is True


# =============================================================================
# 5. Ҷустуҷӯ — ҳарду роҳ
# =============================================================================
def test_search_finds_rows_on_the_current_backend(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-doc-search")
    user = make_user("search@example.com")
    _member_with_permissions(
        company,
        user,
        ["document.register_view", "document.search", "unit_document.view"],
        role_code="search",
    )
    match = _entry(company, "unit_document", title="Шартномаи хариду фурӯш", number="DOC-42")
    _entry(company, "unit_document", title="Санади қабул", number="ACT-7")
    if services_index.supports_full_text_search():
        services_index.reindex_document  # noqa: B018 — vector аз сатрҳо навсозӣ мешавад
        services_index._apply_search_vector(
            list(DocumentIndexEntry.objects.filter(company=company).values_list("pk", flat=True))
        )

    resp = auth_client(user, company).get(SEARCH_URL, {"q": "Шартномаи"})

    assert resp.status_code == 200
    assert [row["id"] for row in resp.data["results"]] == [str(match.pk)]


def test_search_backend_choice_matches_the_database_vendor():
    """Роҳи ҷустуҷӯ ҲАМЕША аз vendor ҳисоб мешавад, на аз тахмин."""
    assert services_index.supports_full_text_search() == (connection.vendor == "postgresql")


def test_search_fallback_matches_all_four_weighted_fields(make_company):
    """Роҳи ``icontains`` ҳамон чор майдонро мепӯшонад, ки FTS вазн медиҳад."""
    if services_index.supports_full_text_search():
        pytest.skip("Ин тест роҳи fallback-и SQLite-ро месанҷад")
    company, _owner, _ = make_company("Acme", slug="acme-doc-fb")
    by_title = _entry(company, "unit_document", title="Нақшаи ошёна")
    by_number = _entry(company, "unit_document", title="x", number="PLN-99")
    by_filename = _entry(company, "unit_document", title="y", filename="plan_final.pdf")
    by_owner = _entry(company, "unit_document", title="z", owner_label="Блоки Plan-A")
    allowed = {"unit_document": True}
    base = services_index.index_queryset(company, allowed)

    assert set(services_index.search_index(base, "Нақшаи").values_list("pk", flat=True)) == {
        by_title.pk
    }
    assert set(services_index.search_index(base, "PLN-99").values_list("pk", flat=True)) == {
        by_number.pk
    }
    assert set(services_index.search_index(base, "plan_final").values_list("pk", flat=True)) == {
        by_filename.pk
    }
    assert set(services_index.search_index(base, "Plan-A").values_list("pk", flat=True)) == {
        by_owner.pk
    }


def test_empty_query_returns_the_unfiltered_queryset(make_company):
    company, _owner, _ = make_company("Acme", slug="acme-doc-empty")
    _entry(company, "unit_document")
    base = services_index.index_queryset(company, {"unit_document": True})
    assert services_index.search_index(base, "   ").count() == 1


def test_index_queryset_with_no_allowed_kinds_returns_nothing(make_company):
    """Луғати ХОЛӢ ``none()`` медиҳад — на «ҳама» (хатои классикии филтр)."""
    company, _owner, _ = make_company("Acme", slug="acme-doc-none")
    _entry(company, "unit_document")
    assert services_index.index_queryset(company, {}).count() == 0


# =============================================================================
# 6. Throttle
# =============================================================================
def test_search_is_throttled(make_company, make_user, auth_client, settings):
    """Аз ҳад зиёд → 429 бо коди устувори ``rate_limited``."""
    settings.REST_FRAMEWORK = {
        **settings.REST_FRAMEWORK,
        "DEFAULT_THROTTLE_RATES": {
            **settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],
            ThrottleScope.DOCUMENT_SEARCH: "2/min",
        },
    }
    from django.core.cache import cache

    cache.clear()
    company, _owner, _ = make_company("Acme", slug="acme-doc-throttle")
    user = make_user("throttle@example.com")
    _member_with_permissions(
        company,
        user,
        ["document.register_view", "document.search", "unit_document.view"],
        role_code="thr",
    )
    client = auth_client(user, company)

    assert client.get(SEARCH_URL, {"q": "a"}).status_code == 200
    assert client.get(SEARCH_URL, {"q": "a"}).status_code == 200
    blocked = client.get(SEARCH_URL, {"q": "a"})

    assert blocked.status_code == 429
    assert blocked.data["error"]["code"] == ErrorCode.RATE_LIMITED


def test_document_throttle_scopes_are_configured():
    assert missing_throttle_scopes(DOCUMENT_SCOPES) == ()


def test_check_throttle_scopes_is_clean():
    from apps.common.throttling import check_throttle_scopes

    assert check_throttle_scopes() == []


# =============================================================================
# 7. Кодҳои хато — ҳар СЕ ҷой
# =============================================================================
_NEW_ERROR_CODES = {
    "DOCUMENT_KIND_UNKNOWN": (422, err.DocumentKindUnknown),
    "DOCUMENT_NOT_FOUND": (404, err.DocumentNotFound),
    "DOCUMENT_ACCESS_DENIED": (403, err.DocumentAccessDenied),
    "DOCUMENT_INDEX_STALE": (409, err.DocumentIndexStale),
    "APPROVAL_DELEGATION_INVALID": (422, err.ApprovalDelegationInvalid),
    "APPROVAL_DELEGATION_CYCLE": (422, err.ApprovalDelegationCycle),
    "APPROVAL_NOT_PENDING": (422, err.ApprovalNotPending),
    "APPROVAL_SELF_DECISION": (403, err.ApprovalSelfDecision),
}


@pytest.mark.parametrize(("name", "expected"), sorted(_NEW_ERROR_CODES.items()))
def test_new_error_codes_exist_in_all_three_places(name, expected):
    status, exception_class = expected
    code = getattr(ErrorCode, name)
    assert DEFAULT_HTTP_STATUS[code] == status
    assert exception_class.code == code
    assert exception_class().http_status == status
    assert exception_class().message


def test_unknown_kind_raises_the_stable_code():
    with pytest.raises(err.DocumentKindUnknown) as excinfo:
        registry_module.require_kind("no_such_kind")
    assert excinfo.value.details["kind"] == "no_such_kind"
    assert "unit_document" in excinfo.value.details["known"]


def test_require_kind_returns_the_registered_kind():
    assert registry_module.require_kind("unit_document") is DOCUMENT_KINDS["unit_document"]


# =============================================================================
# 8. Каталоги рӯйдод ва иҷозатҳо
# =============================================================================
def test_event_catalog_contains_the_new_domain_codes():
    from apps.documents import events as documents_events
    from apps.integrations.event_catalog import EVENT_CATALOG

    for code in documents_events.EVENTS:
        assert code in EVENT_CATALOG, f"«{code}» ба каталог наафтод"
        assert EVENT_CATALOG[code].domain == "documents"


def test_new_permission_codes_are_registered():
    for code in (
        "document.register_view",
        "document.search",
        "document.export",
        "approval.inbox_view",
        "approval.delegate_manage",
        "approval.delegate_for_others",
    ):
        assert code in ALL_CODES


def test_document_controller_role_gets_the_new_permissions():
    from apps.permissions.constants import ROLE_TEMPLATES

    _name, codes = ROLE_TEMPLATES["document_controller"]
    assert "document.register_view" in codes
    assert "document.search" in codes
    assert "document.export" in codes
    assert "approval.delegate_manage" in codes


def test_delegate_for_others_is_in_no_role_template():
    """Ҳамон қарори ``integration.manage_api_keys`` — танҳо ``owner`` (бо ``*``)."""
    from apps.permissions.constants import ROLE_TEMPLATES

    for role_code, (_name, codes) in ROLE_TEMPLATES.items():
        if codes == "*":
            continue
        assert (
            "approval.delegate_for_others" not in codes
        ), f"нақши «{role_code}» ҳуқуқи делегатсия барои каси дигарро гирифт"


def test_documents_event_payload_drops_free_text():
    """``reason``/``comment``/``title`` ба payload-и оммавии ширкат намераванд."""
    from apps.documents import events as documents_events

    clean = documents_events.scrub_payload(
        {
            "delegation_id": uuid.uuid4(),
            "scope": "all",
            "reason": "ба рухсатӣ меравам",
            "comment": "матни озод",
            "title": "Шартномаи 2.4 млн",
        }
    )
    assert set(clean) == {"delegation_id", "scope"}


# =============================================================================
# 9. Индексатсия — сохти сатр аз объекти домен
# =============================================================================
def test_build_entry_fields_reads_the_declared_paths(make_company, make_user):
    """``build_entry_fields`` функсияи ТОЗА аст ва мустақим санҷида мешавад."""
    from apps.files.models import FileObject
    from apps.projects.models import Project
    from apps.properties.attachment_models import ProjectDocument

    company, owner, _ = make_company("Acme", slug="acme-doc-build")
    project = Project.objects.create(company=company, name="Лоиҳаи Наврӯз", code="NVR")
    file_obj = FileObject.objects.create(
        company=company,
        original_filename="tender.pdf",
        object_key=f"companies/{company.pk}/documents/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        uploaded_by=owner,
    )
    document = ProjectDocument.objects.create(
        company=company,
        project=project,
        file=file_obj,
        title="Ҳуҷҷати тендер",
        is_confidential=True,
    )

    fields = services_index.build_entry_fields(DOCUMENT_KINDS["project_document"], document)

    assert fields["title"] == "Ҳуҷҷати тендер"
    assert fields["filename"] == "tender.pdf"
    assert fields["owner_id"] == project.pk
    assert fields["owner_label"] == str(project)
    assert fields["module"] == "properties"
    assert fields["is_confidential"] is True
    assert fields["file_id"] == file_obj.pk
    # ``date_field`` эълон нашудааст — ``created_at`` истифода мешавад.
    assert fields["document_date"] is not None


def test_reindex_is_idempotent_and_prunes_orphans(make_company, make_user):
    from apps.files.models import FileObject
    from apps.projects.models import Project
    from apps.properties.attachment_models import ProjectDocument

    company, owner, _ = make_company("Acme", slug="acme-doc-reindex")
    project = Project.objects.create(company=company, name="P", code="P1")
    file_obj = FileObject.objects.create(
        company=company,
        original_filename="a.pdf",
        object_key=f"companies/{company.pk}/documents/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        uploaded_by=owner,
    )
    document = ProjectDocument.objects.create(
        company=company, project=project, file=file_obj, title="A"
    )

    assert services_index.reindex_kind(company, "project_document") == 1
    # Такрор — сатри ДУБОРА намесозад.
    assert services_index.reindex_kind(company, "project_document") == 1
    assert DocumentIndexEntry.objects.filter(company=company).count() == 1

    document.delete()
    assert services_index.reindex_kind(company, "project_document") == 0
    assert DocumentIndexEntry.objects.filter(company=company).count() == 0


def test_remove_from_index_deletes_the_row_completely(make_company):
    company, _owner, _ = make_company("Acme", slug="acme-doc-remove")
    entry = _entry(company, "unit_document")

    assert services_index.remove_from_index("unit_document", entry.object_id, company) >= 1
    assert DocumentIndexEntry.all_objects.filter(pk=entry.pk).count() == 0


def test_rebuild_task_is_registered_under_its_stable_name():
    """Доми ``process_crm_import``: task бояд дар barrel-и ``tasks.py`` бошад."""
    import importlib

    from celery import current_app

    importlib.import_module("apps.documents.tasks")
    assert "apps.documents.tasks.rebuild_document_index" in current_app.tasks


# =============================================================================
# 10. ``owner_id``/``owner_label`` — сутуни «СОҲИБ» ва истиноди он
# =============================================================================
# *** ЧАРО ИН ЧОР ТЕСТ ҲАСТ ***
#
# QA-и браузерӣ дар `/documents`-и зинда ду сатрро ёфт, ки ду камбудиро ЯКҶОЯ
# нишон медоданд:
#
#   СОҲИБ: «BuildingPublicProfile object (3fb107db-…)»
#   «Кушодан дар модул» → /buildings/3fb107db-…/public → «Ёфт нашуд.»
#
# Ҳарду камбудӣ ЯК реша доранд: ``owner_field`` ба объекти НОДУРУСТ мебурд
# (профили оммавӣ ба ҷои худи бино), ва ҳамон объект ҳам ``owner_id``-и роҳро
# медод, ҳам матни ``owner_label``-ро. Роҳ ба ID-и профил мерафт — саҳифаи
# `/buildings/[buildingId]` онро бо ID-и БИНО мехонад ва 404 мегирад; тамға
# бошад ба ``__str__``-и ПЕШФАРЗи Django меафтод, зеро профил ``__str__``-и
# худро надошт.
#
# Ҳеҷ яке аз тестҳои мавҷуда инро гирифта наметавонист:
# ``test_every_kind_url_template_points_at_a_real_next_route`` танҳо мепурсид,
# оё ``page.tsx`` вуҷуд дорад (вуҷуд дошт!), ва ҳеҷ тест умуман намепурсид, оё
# ``{owner_id}`` объекти ҲАМОН НАВЪеро медиҳад, ки ҳамон саҳифа бор мекунад.
#
# Аз ин рӯ чор кафолати ҶУДОГОНА:
#
#   A. ҳеҷ модели реестр ``__str__``-и пешфарзи Django надорад — тамға ҳеҷ гоҳ
#      «X object (uuid)» шуда наметавонад;
#   B. модели ``owner_field`` ба сегменти статикии роҳ МУВОФИҚ аст — ``owner_id``
#      ҳамон чизест, ки саҳифаи мақсад мехонад;
#   C. барои ду навъи «public» сатри индекс ба худи БИНО/ЛОИҲА ишора мекунад,
#      на ба профили он (тести маълумотии банди A ва B якҷоя);
#   D. ``reindex_kind`` сатри КӮҲНАи индексро дар ҷояш ислоҳ мекунад — маҳз ин
#      роҳи барқарорсозист, зеро худи бозёфти QA на нуқсони код, балки индекси
#      пас аз тағйири ``owner_field`` аз нав НАСОХТАШУДА буд.


def _owner_model(kind: DocumentKind):
    """``owner_field``-и нуқтадорро тавассути майдонҳои ORM то модели СОҲИБ мебарад.

    ``resolve_path`` рӯи ОБЪЕКТ кор мекунад ва фикстура талаб мекунад; ин ҷо
    роҳ рӯи МЕТАДАННЫЕ гузашта мешавад, бинобар ин ҳар 27 навъ бе ягон сатри
    база санҷида мешаванд.
    """
    model = services_index.load_model(kind)
    for part in kind.owner_field.split("."):
        model = model._meta.get_field(part).related_model
    return model


def _label_complaint(label: str) -> str | None:
    """Чаро ин тамға ба корбар нишон дода намешавад; ``None`` — тамға хуб аст.

    Ду шакли манъшуда:

    * ``"X object (uuid)"`` — ``__str__``-и пешфарзи Django: матни англисии
      debug плюс UUID-и дохилӣ дар сутуни корбар;
    * тамғаи танҳо-UUID — техникӣ дуруст, вале барои одам ҳамон қадар бемаънӣ.
    """
    text = (label or "").strip()
    if " object (" in text:
        return "``__str__``-и ПЕШФАРЗи Django (матни debug + UUID)"
    try:
        uuid.UUID(text)
    except (ValueError, AttributeError, TypeError):
        return None
    return "танҳо UUID-и дохилӣ, бе ҳеҷ матни хондашаванда"


def test_every_registry_model_has_a_human_readable_str():
    """ҲАР модели реестр — ҳам ҳуҷҷат, ҳам соҳиб — ``__str__``-и худро дорад.

    Санҷиш ДУҚАБАТА аст ва ин қасдан:

    1. ``cls.__str__ is not models.Model.__str__`` — санҷиши СТАТИКӢ, ки
       имконияти «X object (…)»-ро аз реша мебандад;
    2. ``str(Model())`` рӯи объекти НАМУНАВИИ ҳар модел — санҷиши ВОҚЕӢ, ки
       ҳамон матнро месозад. Объект дар ХОТИРА сохта мешавад, бе ``save()``:
       ҳамаи ин ``__str__``-ҳо танҳо майдонҳои худи сатр ва ``*_id``-ро мехонанд,
       яъне базаро намезананд. Агар касе ``__str__``-е нависад, ки FK-ро
       dereference кунад, тест ҳамин ҷо меафтад — ва ин ХУБ аст: чунин
       ``__str__`` дар ҳалқаи индексатсия N+1 месохт.
    """
    from django.db import models as django_models

    broken = []
    for code, kind in DOCUMENT_KINDS.items():
        targets = {"ҳуҷҷат": services_index.load_model(kind)}
        if kind.owner_field:
            targets["соҳиб"] = _owner_model(kind)
        for role, model in targets.items():
            name = f"{model._meta.app_label}.{model.__name__}"
            if model.__str__ is django_models.Model.__str__:
                broken.append(f"{code} · {role} · {name}: ``__str__`` эълон нашудааст")
                continue
            complaint = _label_complaint(str(model()))
            if complaint:
                broken.append(f"{code} · {role} · {name}: {complaint}")
    assert broken == [], (
        "Ин моделҳо дар сутуни «СОҲИБ»-и маркази ҳуҷҷат (ва дар ҳар лог, "
        "audit ва саҳифаи admin) матни debug-и Django нишон медиҳанд:\n  " + "\n  ".join(broken)
    )


# Сегменти СТАТИКИИ роҳ, ки пеш аз ``{owner_id}`` меистад → модели ВОҚЕӢ, ки
# саҳифаи ҳамон роҳ бо ҳамон ID бор мекунад. ЯК ҷадвал, на 27 санҷиши пароканда
# — ҳамон қарори худи ``url_template``.
_OWNER_ROUTE_MODELS: dict[str, str] = {
    "construction/daily-reports": "construction.DailySiteReport",
    "construction/tasks": "construction.ConstructionTask",
    "construction/defects": "construction.ConstructionDefect",
    "construction/inspections": "construction.Inspection",
    "construction/projects": "projects.Project",
    "projects": "projects.Project",
    "buildings": "properties.Building",
    "units": "properties.Unit",
    "customers": "portal.CustomerProfile",
    "procurement/suppliers": "procurement.Supplier",
    "finance/invoices": "finance.VendorInvoice",
    "equipment": "equipment.Equipment",
    "warehouse/receipts": "warehouse.GoodsReceipt",
    "workforce/workers": "workforce.WorkerProfile",
}


def _owner_route_prefix(url_template: str) -> str | None:
    """Сегментҳои то ``{owner_id}``; ``None`` — навъ ``{owner_id}`` намебарад."""
    segments = _template_segments(url_template)
    if "{owner_id}" not in segments:
        return None
    return "/".join(segments[: segments.index("{owner_id}")])


def test_owner_id_points_at_the_model_the_target_page_loads():
    """``{owner_id}`` бояд ID-и ҲАМОН навъе бошад, ки саҳифаи мақсад мехонад.

    Ин ягона тестест, ки истиноди «кӯчаи мурда»-ро ПЕШ аз браузер мегирад.
    ``page.tsx`` вуҷуд доштанаш кофӣ НЕСТ: `/buildings/[buildingId]/public`
    бо ID-и ``BuildingPublicProfile`` саҳифаро мекушояд ва ҳамон саҳифа
    `GET /api/v1/buildings/<id>/public-profile/` → 404 мегирад. Барои корбар ин
    «Ёфт нашуд.»-и холист, барои мониторинг — 200-и тоза.
    """
    covered = {
        prefix
        for kind in DOCUMENT_KINDS.values()
        if (prefix := _owner_route_prefix(kind.url_template)) is not None
    }
    assert covered == set(_OWNER_ROUTE_MODELS), (
        "``_OWNER_ROUTE_MODELS`` бо реестр мувофиқ нест — навъи нав бе интизор "
        f"мемонад.\n  дар реестр, вале дар ҷадвал не: {sorted(covered - set(_OWNER_ROUTE_MODELS))}"
        f"\n  дар ҷадвал, вале дар реестр не: {sorted(set(_OWNER_ROUTE_MODELS) - covered)}"
    )

    broken = []
    for code, kind in DOCUMENT_KINDS.items():
        prefix = _owner_route_prefix(kind.url_template)
        if prefix is None:
            continue
        model = _owner_model(kind)
        actual = f"{model._meta.app_label}.{model.__name__}"
        expected = _OWNER_ROUTE_MODELS[prefix]
        if actual != expected:
            broken.append(
                f"{code}: роҳ `/{prefix}/{{owner_id}}` объекти «{expected}» мехоҳад, вале "
                f"``owner_field={kind.owner_field!r}`` «{actual}» медиҳад"
            )
    assert broken == [], "Ин навъҳо корбарро ба саҳифаи холӣ мебаранд:\n  " + "\n  ".join(broken)


@pytest.fixture
def public_document_fixtures(make_company):
    """Ду ҳуҷҷати «оммавӣ» бо занҷири ПУРРАИ домен: лоиҳа → бино → профил → ҳуҷҷат."""
    from apps.files.models import FileObject
    from apps.projects.models import Project, ProjectPublicDocument, ProjectPublicProfile
    from apps.properties.models import Building, BuildingPublicDocument, BuildingPublicProfile

    company, owner, _ = make_company("Acme", slug="acme-doc-public-owner")
    project = Project.objects.create(company=company, name="Боғи Ирам", code="IRAM")
    building = Building.objects.create(company=company, project=project, name="Блоки А", code="A1")

    def _file(name):
        return FileObject.objects.create(
            company=company,
            original_filename=name,
            object_key=f"companies/{company.pk}/documents/{uuid.uuid4()}",
            bucket="test",
            content_type="application/pdf",
            uploaded_by=owner,
        )

    building_profile = BuildingPublicProfile.objects.create(
        company=company, building=building, public_slug="bloki-a"
    )
    project_profile = ProjectPublicProfile.objects.create(
        company=company, project=project, public_slug="boghi-iram"
    )
    return {
        "company": company,
        "building": building,
        "project": project,
        "building_profile": building_profile,
        "project_profile": project_profile,
        "building_document": BuildingPublicDocument.objects.create(
            company=company,
            profile=building_profile,
            file=_file("brochure.pdf"),
            title_tg="Брошюраи бино",
        ),
        "project_document": ProjectPublicDocument.objects.create(
            company=company,
            profile=project_profile,
            file=_file("plan.pdf"),
            title_tg="Брошюраи лоиҳа",
        ),
    }


@pytest.mark.parametrize(
    ("kind_code", "document_key", "owner_key", "profile_key"),
    [
        ("building_public_document", "building_document", "building", "building_profile"),
        ("project_public_document", "project_document", "project", "project_profile"),
    ],
)
def test_public_document_rows_point_at_the_object_itself_not_its_profile(
    public_document_fixtures, kind_code, document_key, owner_key, profile_key
):
    """Сатри индекси ҳуҷҷати оммавӣ = ID ва НОМИ худи бино/лоиҳа.

    ``*PublicProfile.<owner>`` ``OneToOneField``-и ОДДӢ аст (на ``primary_key``),
    яъне ``profile.pk != owner.pk`` — маҳз ҳамин фарқ ду ID-ро дар QA-и зинда
    ҷудо кард.
    """
    fixtures = public_document_fixtures
    owner_obj = fixtures[owner_key]
    profile = fixtures[profile_key]
    assert profile.pk != owner_obj.pk, "фикстура маънои тестро гум кард"

    fields = services_index.build_entry_fields(DOCUMENT_KINDS[kind_code], fixtures[document_key])

    assert fields["owner_id"] == owner_obj.pk, "``owner_id`` ба профил ишора мекунад, на ба объект"
    assert fields["owner_label"] == str(owner_obj)
    assert _label_complaint(fields["owner_label"]) is None, fields["owner_label"]
    # Ва матн воқеан номи объектро дорад, на танҳо коди техникиро.
    assert owner_obj.name in fields["owner_label"]


def test_reindex_repairs_a_stale_row_in_place(public_document_fixtures):
    """``rebuild_document_index`` сатри КӮҲНАро ислоҳ мекунад, на дубора месозад.

    Маҳз ин роҳи барқарорсозии бозёфти QA буд: коди ``owner_field`` аллакай
    дуруст буд, вале сатрҳои индекс аз ПЕШ аз тағйир монда буданд ва ID-и
    ПРОФИЛро нигоҳ медоштанд. Бе кафолати «дар ҷояш иваз мешавад» reindex ё
    сатри дубора месохт (ҳуҷҷат ду бор дар рӯйхат), ё сатри кӯҳнаро мегузошт
    (истиноди мурда абадӣ мешуд).
    """
    fixtures = public_document_fixtures
    company = fixtures["company"]
    document = fixtures["building_document"]
    profile = fixtures["building_profile"]
    building = fixtures["building"]

    stale = DocumentIndexEntry.objects.create(
        company=company,
        kind="building_public_document",
        object_id=document.pk,
        module="properties",
        title="Брошюраи бино",
        owner_id=profile.pk,
        owner_label=f"BuildingPublicProfile object ({profile.pk})",
    )
    assert _label_complaint(stale.owner_label) is not None, "фикстура сатри «кӯҳна» насохт"

    assert services_index.reindex_kind(company, "building_public_document") == 1

    entries = DocumentIndexEntry.objects.filter(company=company, kind="building_public_document")
    assert entries.count() == 1, "reindex сатри ДУБОРА сохт"
    refreshed = entries.get()
    assert refreshed.pk == stale.pk, "сатр дар ҷояш иваз нашуд"
    assert refreshed.owner_id == building.pk
    assert refreshed.owner_label == str(building)
    assert _label_complaint(refreshed.owner_label) is None
