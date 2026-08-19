"""Роҳҳои сарҳади БЕРУНӢ — ``/api/ext/v1/``.

Ҳар ресурси ин ҷо қисми қарордоди ОММАВИСТ: ном, шакли ҷавоб ва доираи он
пас аз нашр тағйирнопазир ҳисоб мешаванд (ниг. docstring-и ``views_ext.py``).
Аз ин рӯ рӯйхат қасдан кӯтоҳ аст ва ҳар илова қарори ошкор мехоҳад.

*** ЧАРО ``crm/leads``, НА ``leads`` ***

Доменҳое, ки як scope-и умумӣ доранд, дар URL низ як префикс мегиранд. Ин ба
мизоҷ имкон медиҳад, ки аз худи роҳ доираи заруриро гумон кунад
(``/crm/**`` → ``crm.*``) ва ҳамзамон номи умумии ``leads`` барои домени
дигар (масалан ``procurement``) озод мемонад.

*** ЧАРО ``deals``, НА ``opportunities`` ***

Модели мо ``Opportunity`` ном дорад, вале қарордоди оммавӣ бо луғати МИЗОҶ
навишта мешавад: дар ҳар CRM-и бегона ин «deal» аст. Номи дохилии модел
набояд ба URL-и оммавӣ дарояд — вагарна тағйири номи модел шикастани мизоҷ
мешуд.
"""

from django.urls import include, path
from rest_framework.routers import APIRootView, DefaultRouter

from .permissions_api import HasApiKeyIdentity
from .views_ext import (
    ExtBuildingViewSet,
    ExtContactViewSet,
    ExtCustomerViewSet,
    ExtDealViewSet,
    ExtLeadViewSet,
    ExtProjectViewSet,
    ExtUnitViewSet,
)


class ExtApiRootView(APIRootView):
    """Решаи ``/api/ext/v1/`` — рӯйхати роҳҳо ТАНҲО барои соҳиби калид.

    *** ЧАРО ИН СИНФ ВУҶУД ДОРАД ***

    ``DefaultRouter`` решаро ХУДАШ месозад ва он ``permission_classes``-и
    пешфарзи DRF (``IsAuthenticated``) мегирад — на ``HasApiKeyScope``-и
    ``ExtApiViewSet``. Дар натиҷа токени МУҚАРРАРИИ dashboard 200 бо номи
    ҳамаи ҳафт ресурси сарҳади берунӣ мегирифт: харитаи пурраи API-и мошинӣ
    ба ҳар корбари воридшуда. Ин на дарзи маълумоти домен буд, вале
    харитаро ошкор мекард ва ҳамон дарвозаеро, ки ҳар ресурси зерин дорад,
    давр мезад.

    ``HasApiKeyIdentity``, на ``HasApiKeyScope``: реша ҳеҷ доира эълон
    намекунад ва ``HasApiKeyScope`` fail-closed аст — вай решаро барои
    соҳиби калиди ҲАҚИҚӢ низ 403 мекард.
    """

    permission_classes = [HasApiKeyIdentity]


class ExtApiRouter(DefaultRouter):
    """``DefaultRouter`` бо решаи муҳофизатшуда — ниг. ``ExtApiRootView``."""

    APIRootView = ExtApiRootView


router = ExtApiRouter()
router.register("projects", ExtProjectViewSet, basename="ext-project")
router.register("buildings", ExtBuildingViewSet, basename="ext-building")
router.register("units", ExtUnitViewSet, basename="ext-unit")
router.register("crm/leads", ExtLeadViewSet, basename="ext-lead")
router.register("crm/deals", ExtDealViewSet, basename="ext-deal")
router.register("crm/contacts", ExtContactViewSet, basename="ext-contact")
router.register("customers", ExtCustomerViewSet, basename="ext-customer")

urlpatterns = [
    path("", include(router.urls)),
    # Доменҳои АМАЛИЁТӢ (сохтмон, таъминот, анбор, молия, кадрҳо) дар модули
    # ҷудо ҷамъ мешаванд: онҳо як гурӯҳи мустақиланд ва як файлро ду мавҷ
    # ҳамзамон таҳрир накунад. Ҳамеша дар ОХИР — router-и боло аллакай
    # префиксҳои худро гирифтааст.
    path("", include("apps.integrations.urls_ext_ops")),
]
