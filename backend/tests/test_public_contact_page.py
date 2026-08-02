"""Phase 4.13 — формаи саҳифаи «Тамос» аз назари ҲАМИН фаза.

**Ин файл роҳи НАВ намесозад.** Phase 4.9 аллакай
``POST /api/public/v1/inquiries/`` дорад бо antispam, ҳадди суръат,
идемпотентӣ, рақами истинод, audit-и бе-PII ва занҷири пурраи CRM. Саҳифаи
«Тамос»-и Phase 4.13 ҲАМОН endpoint-ро истифода мебарад — бо ``topic=general``
ва ``source_page``-и саҳифаи тамос.

Чиро маҳз ин файл мебандад (он чи дар ``test_public_inquiry_*.py`` НЕСТ):

1. **Ягонагии роҳ.** Дар код ҳеҷ endpoint-и дуюми навиштани форма вуҷуд
   надорад. Ин тести МЕЪМОРӢ аст: агар касе фардо ``/contact/``-и алоҳида
   созад, ду маҷмӯи қоидаи antispam пайдо мешавад ва ҳар камбудӣ бояд ду бор
   ислоҳ шавад.
2. **Қарордоди саҳифаи тамос.** Маҳз ҳамон payload-е, ки frontend-и
   ``app/features/contact`` мефиристад, воқеан кор мекунад ва занҷири
   CRM месозад.
3. **Дарвозаи feature.** ``feature_contact_form`` хомӯш → 404, ва ҳеҷ сатр
   сохта намешавад.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from django.core.cache import cache
from django.test import override_settings

from apps.crm.models import CRMContact, Lead
from apps.public_site.models_inquiry import PublicInquiry
from tests.test_apartment_catalog_api import make_site

pytestmark = [pytest.mark.django_db, pytest.mark.api]

INQUIRIES = "/api/public/v1/inquiries/"
HOST = "alpha.localhost"

#: Ҳамон URLconf-и тестии Phase 4.9 — роҳи дуюм сохта намешавад.
pytest_urls = override_settings(ROOT_URLCONF="tests.public_inquiry_urls")

#: Payload-и МАҲЗи саҳифаи тамос (``app/features/contact/api.ts``).
CONTACT_PAGE_PAYLOAD = {
    "full_name": "Аҳмад Раҳимов",
    "phone": "+992 44 600 61 61",
    "email": "ahmad@example.tj",
    "topic": "general",
    "message": "Салом! Дар бораи нархи хонаи дуҳуҷрагӣ маълумот диҳед.",
    "consent": True,
    "source_page": "/tg/contact",
    "preferred_language": "tg",
}


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def tenant(make_company):
    company, owner, _membership = make_company(name="Alpha", slug="alpha")
    site = make_site(company)
    site.feature_contact_form = True
    site.save(update_fields=["feature_contact_form"])
    return company, owner, site


def post(api, payload=None, *, host=HOST, expect=201):
    body = CONTACT_PAGE_PAYLOAD if payload is None else payload
    response = api.post(INQUIRIES, body, format="json", HTTP_HOST=host)
    assert response.status_code == expect, response.content
    return response.json()


# --- қарордоди саҳифаи тамос -------------------------------------------------------
@pytest_urls
def test_contact_page_payload_creates_the_full_crm_chain(api, tenant):
    company, _owner, _site = tenant

    body = post(api)

    assert body["status"] == "received"
    assert body["reference"].startswith("INQ-")
    inquiry = PublicInquiry.objects.for_company(company).get()
    assert inquiry.topic == PublicInquiry.Topic.GENERAL
    assert inquiry.source_page == "/tg/contact"
    assert CRMContact.objects.for_company(company).count() == 1
    assert Lead.objects.for_company(company).count() == 1
    assert inquiry.lead_id == Lead.objects.for_company(company).get().id


@pytest_urls
def test_response_carries_only_i18n_keys_and_a_reference(api, tenant):
    body = post(api)

    assert set(body) == {"reference", "status", "message_key", "next_steps"}
    assert body["message_key"].startswith("public.inquiry.")
    assert all(key.startswith("public.inquiry.") for key in body["next_steps"])


@pytest_urls
def test_contact_page_submission_is_never_cached(api, tenant):
    response = api.post(INQUIRIES, CONTACT_PAGE_PAYLOAD, format="json", HTTP_HOST=HOST)

    assert response["Cache-Control"] == "private, no-store, max-age=0"
    assert response["X-Robots-Tag"] == "noindex, nofollow"


@pytest_urls
def test_missing_consent_is_refused_and_writes_nothing(api, tenant):
    company, _owner, _site = tenant

    post(api, {**CONTACT_PAGE_PAYLOAD, "consent": False}, expect=400)

    assert PublicInquiry.objects.for_company(company).count() == 0
    assert CRMContact.objects.for_company(company).count() == 0


@pytest_urls
def test_repeated_submission_returns_the_same_reference(api, tenant):
    company, _owner, _site = tenant

    first = post(api)
    second = post(api, expect=200)

    assert second["reference"] == first["reference"]
    assert PublicInquiry.objects.for_company(company).count() == 1


@pytest_urls
def test_disabled_contact_form_feature_returns_404(api, tenant):
    company, _owner, site = tenant
    site.feature_contact_form = False
    site.save(update_fields=["feature_contact_form"])

    post(api, expect=404)

    assert PublicInquiry.objects.for_company(company).count() == 0


@pytest_urls
def test_submission_lands_in_the_resolved_tenant_only(api, make_company, tenant):
    company, _owner, _site = tenant
    other, _other_owner, _m = make_company(name="Beta", slug="beta")
    other_site = make_site(other)
    other_site.feature_contact_form = True
    other_site.save(update_fields=["feature_contact_form"])

    post(api, host="beta.localhost")

    assert PublicInquiry.objects.for_company(other).count() == 1
    assert PublicInquiry.objects.for_company(company).count() == 0


# --- муҳофизати меъморӣ --------------------------------------------------------------
def test_phase_4_13_adds_no_second_public_submission_endpoint():
    """Дар ``apps/public_site`` ЯГОНА қабулкунандаи форма мемонад.

    Тест номи роҳро ҷустуҷӯ мекунад, на файлро: агар касе ``contact/``-и
    навиштанро дар ҳар модули роҳ эълон кунад, ин ҷо фавран сурх мешавад.
    """
    package = Path(__file__).resolve().parents[1] / "apps" / "public_site"
    offenders: list[str] = []
    for module in package.glob("urls*.py"):
        text = module.read_text(encoding="utf-8")
        if '"contact/"' in text or "'contact/'" in text:
            offenders.append(module.name)
    assert offenders == []


def test_office_views_do_not_import_a_second_submission_service():
    """``views_office`` танҳо ба ``services_office`` такя мекунад."""
    module = Path(__file__).resolve().parents[1] / "apps" / "public_site" / "views_office.py"
    text = module.read_text(encoding="utf-8")

    assert "services_contact" not in text
    assert "serializers_contact" not in text
