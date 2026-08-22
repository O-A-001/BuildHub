"""Реестри router-и тарафи КОРМАНД — ``/api/v1/customers/…`` (Phase 9).

*** ЧАРО ДУ ФАЙЛИ URL ДАР ЯК APP ***

Як домен — ду сарҳади амниятӣ. ``urls.py`` порталест, ки ТАНҲО муштарӣ
мебинад (``IsCustomerMembership``); ин файл бошад мизи кории КОРМАНД аст ва бо
иҷозатҳои ``customers.*`` (RBAC) муҳофизат мешавад. Онҳоро дар як router
гузоштан маънои онро дошт, ки як хатои permission_classes фавран ду тарафро
мекушояд — ҷудо будани файлҳо ин хаторо дар review намоён мекунад.

ТАРТИБ: ``CustomerViewSet`` бо префикси ХОЛӢ сабт мешавад (роҳи ниҳоӣ
``/api/v1/customers/``), бинобар ин route-и detail-и он ``^(?P<pk>[^/.]+)/$``
аст ва ҲАР префикси дигар барояш ба ``pk`` монанд аст. Аз ин рӯ ҳамаи
префиксҳои собит (``property-links/``) ҲАТМАН ПЕШ аз он сабт мешаванд —
ҳамон доми ``DefaultRouter``-и Phase 4/5.
"""

from __future__ import annotations

from rest_framework.routers import DefaultRouter

from .views_staff_billing import (
    CustomerContractViewSet,
    CustomerDocumentViewSet,
    CustomerPaymentViewSet,
    InstallmentPlanViewSet,
    PaymentProofViewSet,
)
from .views_staff_customer import CustomerPropertyViewSet, CustomerViewSet
from .views_staff_handover import (
    CustomerHandoverViewSet,
    CustomerWarrantyRequestViewSet,
    HandoverChecklistTemplateItemViewSet,
    HandoverChecklistTemplateViewSet,
    PortalHandoverPolicyViewSet,
    WarrantyPeriodViewSet,
)
from .views_staff_progress import CustomerProgressPublicationViewSet
from .views_staff_request import CustomerRequestViewSet

router = DefaultRouter()

# --- 9.2: рӯйхати умумии алоқаҳо (префикси СОБИТ — аввал) ---------------------
router.register("property-links", CustomerPropertyViewSet, basename="customer-property-links")

# --- 9.3–9.5: ҳамаи префиксҳои СОБИТ пеш аз ``CustomerViewSet``-и холӣ --------
router.register("contracts", CustomerContractViewSet, basename="customer-contracts")
router.register("documents", CustomerDocumentViewSet, basename="customer-documents")
router.register("installment-plans", InstallmentPlanViewSet, basename="customer-installment-plans")
router.register("payments", CustomerPaymentViewSet, basename="customer-payments")
router.register("payment-proofs", PaymentProofViewSet, basename="customer-payment-proofs")

# --- 9.6–9.7: нашри пешрафт ва дархостҳо (боз ҳам префикси СОБИТ) ------------
router.register(
    "progress-publications",
    CustomerProgressPublicationViewSet,
    basename="customer-progress-publications",
)
router.register("requests", CustomerRequestViewSet, basename="customer-requests")

# --- 9.8: супоридан ва кафолат (боз ҳам префикси СОБИТ) ----------------------
# ``handover-policy`` ПЕШ аз ``handovers`` намеистад ва набояд истад: ҳарду
# префикси СОБИТанд ва бо ҳам бархӯрд намекунанд (``handover-policy/`` ба
# ``handovers/`` мувофиқ намешавад). Муҳим танҳо он аст, ки ҳарду ПЕШ аз
# сабти ХОЛИИ ``CustomerViewSet`` бошанд — ниг. сарлавҳаи файл.
router.register(
    "handover-policy",
    PortalHandoverPolicyViewSet,
    basename="customer-handover-policy",
)

# Шаблони рӯйхати санҷиш — ДУ префикси СОБИТ.
#
# 【ЧАРО ПЕШ АЗ ``handovers``】Бархӯрд нест (``handover-templates/`` ба
# ``handovers/`` мувофиқ намешавад), вале тартиби мантиқӣ хонандаро ба хатои
# «шояд ин зерроҳи ``handovers/`` бошад» намебарад. Муҳим ҳамон як қоида
# мемонад: ҳарду ПЕШ аз сабти ХОЛИИ ``CustomerViewSet``.
router.register(
    "handover-templates",
    HandoverChecklistTemplateViewSet,
    basename="customer-handover-templates",
)
router.register(
    "handover-template-items",
    HandoverChecklistTemplateItemViewSet,
    basename="customer-handover-template-items",
)

router.register("handovers", CustomerHandoverViewSet, basename="customer-handovers")
router.register("warranty-periods", WarrantyPeriodViewSet, basename="customer-warranty-periods")
router.register(
    "warranty-requests",
    CustomerWarrantyRequestViewSet,
    basename="customer-warranty-requests",
)

# --- 9.1: муштариён, даъват ва ҳолати портал ---------------------------------
# Префикси холӣ: router аллакай зери ``customers/`` сабт шудааст
# (``apps/common/api/urls_v1.py``), бинобар ин такрори ном лозим нест.
router.register("", CustomerViewSet, basename="customers")

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    *router.urls,
]
