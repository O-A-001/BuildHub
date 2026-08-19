"""Сиёсати МАХФИЯТ дар сарҳади `/api/v1/files/presign-upload/`.

*** НУҚСОНИ АСЛӢ ***

``is_private`` майдони МИЗОҶ буд ва ҳеҷ сиёсати серверӣ аз рӯи категория вуҷуд
надошт. ``get_queryset`` бошад ``Q(is_private=False) | Q(uploaded_by=user)``
мекунад — яъне ``is_private=False`` файлро барои ҲАР дорандаи ``file.view``
(18 шаблони нақш аз 19) хондашаванда мекард. Як байрақи ғалат (ё дархости
дастӣ) шартнома, паспорт ё далели пардохтро ба тамоми ширкат мекушод.

Ҳоло қарорро СЕРВЕР мегирад: ``views.resolve_is_private`` танҳо категорияи
ошкоро эълоншударо оммавӣ мемонад, ҳамаи боқимонда — хусусӣ (fail-closed).

*** ЧАРО ДУ ТЕСТИ «РЕЕСТР» ҲАСТ ***

Худи рӯйхат низ метавонад кӯҳна шавад. Ду тести охирин онро ба реестрҳои
ВОҚЕИИ лоиҳа мебанданд (ҳамон нияти ``test_documents_registry``):
``PORTAL_UPLOAD_CATEGORIES`` ва ``DOMAIN_OWNED_CATEGORY_PREFIXES``. Бе онҳо
касе метавонист ``payment_proof``-ро ба рӯйхати оммавӣ илова кунад ва ҳеҷ тест
инро намедид.
"""

from __future__ import annotations

import pytest

from apps.files.models import FileObject
from apps.files.views import (
    DOMAIN_OWNED_CATEGORY_PREFIXES,
    PUBLIC_UPLOAD_CATEGORIES,
    resolve_is_private,
)
from apps.portal.services_upload import PORTAL_UPLOAD_CATEGORIES

pytestmark = [pytest.mark.django_db]

PRESIGN = "/api/v1/files/presign-upload/"


def presign(client, *, category: str, is_private: bool | None = None):
    body = {
        "filename": "contract.pdf",
        "content_type": "application/pdf",
        "size": 2048,
        "category": category,
    }
    if is_private is not None:
        body["is_private"] = is_private
    return client.post(PRESIGN, body, format="json")


# =============================================================================
# 1. Мизоҷ махфиятро интихоб карда НАМЕТАВОНАД
# =============================================================================
def test_an_unknown_category_is_forced_private(make_company, auth_client):
    """Пешфарзи БЕХАТАР: категорияи ношинос ҳеҷ гоҳ оммавӣ намешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    response = presign(auth_client(owner, company), category="general", is_private=False)

    assert response.status_code == 201
    assert response.json()["file"]["is_private"] is True
    assert FileObject.objects.get(id=response.json()["file"]["id"]).is_private is True


def test_a_sensitive_domain_category_cannot_be_opened_by_the_client(make_company, auth_client):
    """``payment_proof`` далели пардохти МУШТАРӢ аст — ҳеҷ гоҳ оммавӣ нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    response = presign(auth_client(owner, company), category="payment_proof", is_private=False)

    assert response.status_code == 201
    assert response.json()["file"]["is_private"] is True


def test_a_brand_new_category_defaults_to_private(make_company, auth_client):
    """Категорияе, ки ҳанӯз касе наофаридааст, набояд «умумӣ-дастрас» шавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    response = presign(auth_client(owner, company), category="hr-salary-slips", is_private=False)

    assert response.status_code == 201
    assert response.json()["file"]["is_private"] is True


# =============================================================================
# 2. Ҷараёни оммавии ВОҚЕӢ набояд шиканад
# =============================================================================
@pytest.mark.parametrize(
    "category",
    ["public-site", "public-projects", "public-buildings", "public-units", "branding"],
)
def test_a_genuinely_public_category_stays_public(category, make_company, auth_client):
    """Муқоваи вебсайт ва логотип бе авторизатсия дода мешаванд — онҳо оммавӣ."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    response = client.post(
        PRESIGN,
        {
            "filename": "cover.png",
            "content_type": "image/png",
            "size": 1024,
            "category": category,
            "is_private": False,
        },
        format="json",
    )
    assert response.status_code == 201
    assert response.json()["file"]["is_private"] is False


def test_the_client_may_always_narrow_even_in_a_public_category(make_company, auth_client):
    """Танг кардан ҳамеша иҷозат аст — маҳдудияти иловагӣ ҳеҷ гоҳ хатар нест."""
    company, owner, _ = make_company("Acme", slug="acme")
    response = presign(auth_client(owner, company), category="public-site", is_private=True)

    assert response.status_code == 201
    assert response.json()["file"]["is_private"] is True


def test_the_default_is_private_when_the_client_says_nothing(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    response = presign(auth_client(owner, company), category="public-site")

    assert response.status_code == 201
    assert response.json()["file"]["is_private"] is True


# =============================================================================
# 3. Реестр ба рӯйхат баста мешавад
# =============================================================================
def test_no_portal_upload_category_may_ever_be_public():
    """Ҳар се категорияи портал ба ФАЙЛИ МУШТАРӢ тааллуқ доранд.

    Агар касе яке аз онҳоро ба рӯйхати оммавӣ илова кунад, далели пардохти як
    муштарӣ ба ҳар кормандаи дорои ``file.view`` кушода мешуд.
    """
    overlap = PORTAL_UPLOAD_CATEGORIES & PUBLIC_UPLOAD_CATEGORIES
    assert not overlap, f"категорияи портал набояд оммавӣ бошад: {sorted(overlap)}"


def test_every_portal_upload_category_is_domain_owned():
    """Ҳамон се категория аз сарҳади УМУМИИ `/files/` низ пинҳон мемонанд."""
    missing = {
        category
        for category in PORTAL_UPLOAD_CATEGORIES
        if not category.startswith(DOMAIN_OWNED_CATEGORY_PREFIXES)
    }
    assert not missing, (
        "категорияи портал дар DOMAIN_OWNED_CATEGORY_PREFIXES нест: " + ", ".join(sorted(missing))
    )


def test_a_public_category_is_never_also_domain_owned():
    """Ду рӯйхат набояд ба ҳам зид бошанд.

    Категорияи ҳамзамон «оммавӣ» ва «доменӣ» маънои онро дошт, ки файл барои
    ҳама хондашаванда аст, вале худи саҳифаи домен онро идора карда наметавонад
    — ҳолати бадтарин аз ҳарду.
    """
    conflicting = sorted(
        category
        for category in PUBLIC_UPLOAD_CATEGORIES
        if category.startswith(DOMAIN_OWNED_CATEGORY_PREFIXES)
    )
    assert not conflicting, f"категория ҳам оммавӣ ҳам доменӣ: {conflicting}"


def test_resolve_is_private_is_pure_and_fails_closed():
    """Мантиқи қарор бе HTTP низ санҷида мешавад — он ҳастаи сиёсат аст."""
    assert resolve_is_private("general", False) is True
    assert resolve_is_private("public-site", False) is False
    assert resolve_is_private("public-site", True) is True
    # Пешванд кофӣ НЕСТ: категорияи нави `public-*` худбахуд оммавӣ намешавад.
    assert resolve_is_private("public-payroll", False) is True
