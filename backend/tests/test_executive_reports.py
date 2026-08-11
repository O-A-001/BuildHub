"""Phase 10.9 — ҳисоботҳо ва бастаи баррасӣ (§83, §84, §134).

Чор хатари ошкори содирот ин ҷо баста мешаванд:

* инъексияи формула (``=SUM(...)`` дар Excel иҷро мешавад);
* BOM ва нохунак — бе онҳо Excel файли кириллиро вайрон мехонад;
* §134 — сутуни ҳассос бе иҷозат набояд ҲАТТО ДАР САРЛАВҲА бошад;
* §106 — файли содирот набояд PII дошта бошад.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import uuid

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.executive import services_engine as engine
from apps.executive import services_reports as reports
from tests import executive_fixtures as fx

pytestmark = [pytest.mark.django_db, pytest.mark.security]


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def world(make_company):
    return fx.ready_portfolio(make_company)


def _now():
    return timezone.make_aware(dt.datetime.combine(fx.TODAY, dt.time(12, 0)))


def _query(world, membership=None, **kwargs):
    return engine.build_query(
        world["company"],
        membership=membership or world["membership"],
        now=_now(),
        **kwargs,
    )


def _without(query, *codes):
    return engine.ExecutiveQuery(
        **{**query.__dict__, "permissions": frozenset(query.permissions - set(codes))}
    )


# =============================================================================
# 1. Формати файл
# =============================================================================
def test_csv_has_bom_and_quotes_every_cell(world):
    """Excel бе BOM файли UTF-8-и кириллиро вайрон мехонад; ``QUOTE_ALL``
    ҳуҷайраи вергулдорро аз шикастани сутун нигоҳ медорад."""
    content, content_type, filename, rows = reports.build_report(
        slug="portfolio-review", export_format="csv", query=_query(world)
    )

    assert content.startswith(b"\xef\xbb\xbf"), "BOM-и utf-8-sig нест"
    assert content_type == "text/csv"
    assert filename.startswith("executive-portfolio-review-")
    assert filename.endswith(".csv")
    assert rows == 3

    text = content.decode("utf-8-sig")
    first_line = text.splitlines()[0]
    assert first_line.startswith('"') and first_line.endswith('"')
    assert "\r\n" in text


def test_xlsx_is_produced_for_the_same_report(world):
    content, content_type, filename, _rows = reports.build_report(
        slug="portfolio-review", export_format="xlsx", query=_query(world)
    )
    assert content[:2] == b"PK"  # zip-и OOXML
    assert "spreadsheetml" in content_type
    assert filename.endswith(".xlsx")


def test_unknown_format_is_rejected(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ValidationError):
        reports.build_report(slug="finance", export_format="pdf", query=_query(world))


def test_unknown_slug_is_rejected(world):
    from apps.common import exceptions as err

    with pytest.raises(err.NotFound):
        reports.resolve_report("no-such-report")


# =============================================================================
# 2. Инъексияи формула
# =============================================================================
def test_formula_like_cell_is_prefixed_with_an_apostrophe(world):
    """``=SUM(A1:A9)`` дар номи лоиҳа набояд дар Excel формула шавад.

    Номи лоиҳа матни ДОХИЛКАРДАИ корбар аст — маҳз ҳамин роҳ ба
    CSV-инъексия мебарад.
    """
    project = world["healthy"]
    project.name = "=SUM(A1:A9)"
    project.save(update_fields=["name"])

    content, _type, _name, _rows = reports.build_report(
        slug="portfolio-review", export_format="csv", query=_query(world)
    )
    text = content.decode("utf-8-sig")
    parsed = list(csv.reader(io.StringIO(text)))
    header = parsed[0]
    column = header.index("project_name")
    values = [row[column] for row in parsed[1:]]

    assert "'=SUM(A1:A9)" in values
    assert "=SUM(A1:A9)" not in values


@pytest.mark.parametrize("prefix", ["=", "+", "-", "@"])
def test_every_dangerous_prefix_is_neutralised(world, prefix):
    project = world["at_risk"]
    project.name = f"{prefix}cmd|calc"
    project.save(update_fields=["name"])

    content, _type, _name, _rows = reports.build_report(
        slug="portfolio-review", export_format="csv", query=_query(world)
    )
    text = content.decode("utf-8-sig")
    assert f"'{prefix}cmd|calc" in text


# =============================================================================
# 3. §134 — сутуни ҳассос бе иҷозат УМУМАН нест
# =============================================================================
def test_financial_columns_are_absent_without_view_financial(world):
    """Бе ``view_financial`` сутуни молиявӣ на дар сарлавҳа ва на дар сатр.

    Сарлавҳаи холӣ низ маълумот аст: он мегӯяд «чунин сутун вуҷуд дорад».
    """
    spec = reports.resolve_report("portfolio-review")
    allowed = reports.visible_columns(spec, _query(world))
    restricted = reports.visible_columns(spec, _without(_query(world), "executive.view_financial"))

    financial = {"current_budget", "actual", "eac", "vac", "variance_percent", "currency"}
    assert financial <= set(allowed)
    assert financial & set(restricted) == set()
    # Сутунҳои ғайримолиявӣ ҷои худро нигоҳ медоранд.
    assert "project_code" in restricted
    assert "health" in restricted


def test_restricted_csv_has_no_financial_header(world):
    content, _type, _name, _rows = reports.build_report(
        slug="portfolio-review",
        export_format="csv",
        query=_without(_query(world), "executive.view_financial"),
    )
    # Сарлавҳа бо ``csv`` таҳлил мешавад, на бо ``in``: ``actual`` зерсатри
    # ``progress_actual`` аст ва санҷиши матнӣ тестро бардурӯғ сурх мекард.
    header = next(csv.reader(io.StringIO(content.decode("utf-8-sig"))))
    for column in ("current_budget", "actual", "eac", "vac"):
        assert column not in header
    assert "progress_actual" in header


def test_report_with_its_own_permission_is_denied(world):
    from apps.common import exceptions as err

    with pytest.raises(err.ExecutiveAccessDenied):
        reports.build_report(
            slug="finance",
            export_format="csv",
            query=_without(_query(world), "executive.view_financial"),
        )


def test_catalog_hides_reports_the_caller_cannot_run(world):
    """Каталог тугмаи ҳамеша-403 намесозад."""
    full = {item["slug"] for item in reports.report_catalog(_query(world))}
    reduced = {
        item["slug"]
        for item in reports.report_catalog(_without(_query(world), "executive.view_financial"))
    }

    assert "finance" in full
    assert "finance" not in reduced


def test_restricted_risk_rows_need_view_sensitive(world):
    """§108 — хатари ``restricted`` бе ``view_sensitive`` дар ҳисобот нест."""
    fx.make_risk(
        world["company"],
        project=world["critical"],
        title="Хатари пӯшида",
        visibility="restricted",
    )
    fx.make_risk(world["company"], project=world["critical"], title="Хатари оддӣ")

    full = list(reports._risk_rows(_query(world)))
    reduced = list(reports._risk_rows(_without(_query(world), "executive.view_sensitive")))

    assert {row["title"] for row in full} == {"Хатари пӯшида", "Хатари оддӣ"}
    assert {row["title"] for row in reduced} == {"Хатари оддӣ"}


def test_company_level_risk_is_visible_to_an_unrestricted_scope(world):
    """Доми ``Q()``-и холӣ: хатари лоиҳа набояд аз scope-и бемаҳдудият афтад."""
    fx.make_risk(world["company"], project=world["critical"], title="Хатари лоиҳа")
    fx.make_risk(world["company"], project=None, title="Хатари ширкат")

    titles = {row["title"] for row in reports._risk_rows(_query(world))}
    assert titles == {"Хатари лоиҳа", "Хатари ширкат"}


# =============================================================================
# 4. §106 — ҳеҷ PII дар файл
# =============================================================================
def test_customer_handover_report_has_no_pii(world):
    from apps.crm.models import CRMContact

    content, _type, _name, _rows = reports.build_report(
        slug="customer-handover", export_format="csv", query=_query(world)
    )
    text = content.decode("utf-8-sig")
    for contact in CRMContact.objects.for_company(world["company"]):
        assert contact.email not in text
        assert contact.primary_phone not in text
        assert contact.display_name not in text


def test_risk_report_does_not_expose_the_owner(world):
    """Соҳиби хатар корбари мушаххас аст — номи ӯ дар файл PII мебуд."""
    spec = reports.resolve_report("risk")
    assert "owner" not in {column.key for column in spec.columns}


# =============================================================================
# 5. Ҳадди сатр
# =============================================================================
def test_row_limit_raises_instead_of_streaming_the_whole_database(world, settings):
    from apps.common import exceptions as err

    settings.EXECUTIVE_REPORT_MAX_ROWS = 1
    with pytest.raises(err.BulkLimitExceeded):
        reports.build_report(slug="portfolio-review", export_format="csv", query=_query(world))


# =============================================================================
# 6. API — иҷозати ``executive.export``
# =============================================================================
def test_download_requires_the_export_permission(world, make_user, auth_client):
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])

    assert client.get(fx.REPORTS_URL).status_code == 403
    assert client.get(fx.report_url("portfolio-review")).status_code == 403


def test_download_works_for_an_exporter(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.report_url("portfolio-review"), {"format": "csv"})

    assert response.status_code == 200
    assert response["Content-Type"] == "text/csv"
    assert "attachment;" in response["Content-Disposition"]
    assert response["X-Report-Rows"] == "3"
    assert response.content.startswith(b"\xef\xbb\xbf")


def test_xlsx_format_survives_drf_content_negotiation(world, auth_client):
    """``?format=xlsx`` доми ``URL_FORMAT_OVERRIDE``-и DRF аст — бе
    ``_RawFileNegotiation`` он 404 медиҳад."""
    client = auth_client(world["owner"], world["company"])
    response = client.get(fx.report_url("finance"), {"format": "xlsx"})

    assert response.status_code == 200
    assert response.content[:2] == b"PK"


def test_catalog_lists_reports_with_their_columns(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(fx.REPORTS_URL).json()

    assert body["formats"] == ["csv", "xlsx"]
    slugs = {item["slug"] for item in body["reports"]}
    assert slugs == set(reports.REPORT_SLUGS)
    assert "pdf" not in body["formats"]


# =============================================================================
# 7. §84 — бастаи баррасӣ
# =============================================================================
def test_review_returns_all_nine_sections_in_a_stable_order(world, auth_client):
    client = auth_client(world["owner"], world["company"])
    body = client.get(fx.REVIEW_URL).json()

    assert body["sections_order"] == list(reports.REVIEW_SECTIONS)
    assert set(body["sections"]) == set(reports.REVIEW_SECTIONS)


def test_review_summary_is_rule_based_and_shows_its_inputs(world):
    """§84 — ҳеҷ AI: ҳар банд рақами воридӣ ва ҳадди худро мегӯяд."""
    payload = reports.review(_query(world))

    assert payload["summary"], "фикстура лоиҳаи бӯҳронӣ дорад — ҷамъбаст холӣ буда наметавонад"
    for item in payload["summary"]:
        assert item["reason_key"].startswith("executive.review.")
        assert item["value"] >= item["threshold"]
        assert item["severity"] in {"critical", "high"}
    assert set(payload["summary_inputs"]) >= {"critical", "at_risk", "delayed_projects"}


def test_review_hides_forbidden_sections(world):
    """Бахши манъшуда ``null`` мешавад — калид мемонад, то чоп нашиканад."""
    payload = reports.review(_without(_query(world), "executive.view_financial"))

    assert payload["sections"]["financial"] is None
    assert payload["sections"]["delivery"] is not None


def test_review_needs_no_export_permission(world, make_user, auth_client):
    """``/review/`` ҳеҷ файл намедиҳад — ``executive.export`` талаб намекунад."""
    user = make_user(f"pm-{uuid.uuid4().hex[:8]}@example.com")
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])

    response = client.get(fx.REVIEW_URL)
    assert response.status_code == 200
    assert response.json()["sections"]["financial"] is None
