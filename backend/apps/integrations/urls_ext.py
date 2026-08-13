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
from rest_framework.routers import DefaultRouter

from .views_ext import (
    ExtBuildingViewSet,
    ExtContactViewSet,
    ExtCustomerViewSet,
    ExtDealViewSet,
    ExtLeadViewSet,
    ExtProjectViewSet,
    ExtUnitViewSet,
)

router = DefaultRouter()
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
