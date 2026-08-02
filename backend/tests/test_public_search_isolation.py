"""Phase 4.7 — изолятсияи tenant дар ҷустуҷӯи ягонаи оммавӣ.

Ҳар тест дар ин файл ду tenant-и ПУРРА месозад ва тасдиқ мекунад, ки ҳеҷ сатр,
ҳеҷ шумора ва ҳеҷ пешниҳод аз ширкати дигар намегузарад. Маълумоти ҳарду
tenant ҚАСДАН ҳамономанд (``Tower``, ``Sitora``): агар филтри ширкат дар ягон
шоха фаромӯш шавад, тест фавран сурх мешавад.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache

from apps.public_site import search

from .public_search_fixtures import SEARCH_URL, build_tenant, groups_of

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.api,
    pytest.mark.isolation,
    pytest.mark.urls("tests.urls_public_search"),
]


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def pair(make_company):
    alpha = build_tenant(make_company, name="Alpha", slug="alpha")
    beta = build_tenant(make_company, name="Beta", slug="beta")
    return alpha, beta


def ok(api, env, **params):
    response = api.get(SEARCH_URL, params, HTTP_HOST=env["host"])
    assert response.status_code == 200, response.data
    return response.data


def public_ids(payload) -> set[str]:
    """``public_id``-и сатрҳои базавӣ.

    Блоки ``content`` ҚАСДАН ҳисоб намешавад: калиди бахши CMS (``anchor``) дар
    доираи як САҲИФА ягона аст, на дар миқёси платформа, бинобар ин ду tenant
    метавонанд ҳарду ``hero`` дошта бошанд. Изолятсияи он бо МАТН санҷида
    мешавад (``test_content_group_never_mixes_homepages``).
    """
    return {
        row["public_id"]
        for group in payload["groups"]
        if group["type"] != "content"
        for row in group["results"]
    }


class TestTenantIsolation:
    def test_each_tenant_sees_only_its_own_rows(self, api, pair):
        alpha, beta = pair
        alpha_ids = public_ids(ok(api, alpha, q="Tower"))
        beta_ids = public_ids(ok(api, beta, q="Tower"))
        assert alpha_ids and beta_ids
        assert alpha_ids.isdisjoint(beta_ids)

    def test_counts_are_not_inflated_by_the_other_tenant(self, api, pair):
        alpha, _beta = pair
        data = ok(api, alpha, q="Tower")
        assert data["counts"]["buildings"] == 1
        assert data["counts"]["apartments"] == 2
        assert data["counts"]["content"] == 1
        # Лоиҳа сарлавҳаи дигар дорад — ҷустуҷӯи алоҳида.
        assert ok(api, alpha, q="Sitora")["counts"]["projects"] == 1

    def test_the_other_tenant_project_slug_matches_nothing(self, api, pair):
        alpha, beta = pair
        # Slug-ҳо дар ду tenant якхелаанд (``project-p1``), бинобар ин филтр
        # набояд ба сатри ширкати дигар роҳ диҳад — вале ҳамчунин набояд
        # рӯйхати худи tenant-ро гум кунад.
        data = ok(api, alpha, q="Tower", project=beta["project_profile"].public_slug)
        assert public_ids(data).isdisjoint(
            {str(beta["building_profile"].public_id), str(beta["project_profile"].public_id)}
        )

    def test_suggestions_stay_inside_the_tenant(self, api, pair):
        alpha, beta = pair
        data = ok(api, alpha, q="Tower")
        alpha_titles = {row["title"] for group in data["groups"] for row in group["results"]}
        for suggestion in data["suggestions"]:
            assert suggestion["text"] in alpha_titles

    def test_disabling_one_tenant_feature_does_not_touch_the_other(self, api, pair):
        alpha, beta = pair
        alpha["site"].feature_apartments = False
        alpha["site"].save()
        assert "apartments" not in groups_of(ok(api, alpha, q="Tower"))
        assert "apartments" in groups_of(ok(api, beta, q="Tower"))

    def test_unpublishing_one_tenant_site_does_not_touch_the_other(self, api, pair):
        alpha, beta = pair
        alpha["site"].status = alpha["site"].Status.UNPUBLISHED
        alpha["site"].save()
        assert api.get(SEARCH_URL, {"q": "Tower"}, HTTP_HOST=alpha["host"]).status_code == 404
        assert ok(api, beta, q="Tower")["count"] > 0

    def test_content_group_never_mixes_homepages(self, api, pair):
        alpha, beta = pair
        alpha_content = groups_of(ok(api, alpha, q="Tower", locale="en"))["content"]
        beta_content = groups_of(ok(api, beta, q="Tower", locale="en"))["content"]
        assert alpha_content["count"] == beta_content["count"] == 1
        assert alpha_content["results"][0]["title"] == "Tower of Alpha"
        assert beta_content["results"][0]["title"] == "Tower of Beta"

    def test_every_search_type_is_covered_by_this_file(self):
        # Муҳофиз: навъи нав бе тести изолятсия илова карда намешавад.
        assert set(search.SEARCH_TYPES) == {
            "projects",
            "buildings",
            "apartments",
            "content",
        }
