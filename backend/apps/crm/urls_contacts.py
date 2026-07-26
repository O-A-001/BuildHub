"""Маршрутҳои контактҳои CRM.

Файли ҷудогона нигоҳ дошта мешавад, то ҳар зердомени CRM (контакт, lead, deal,
фаъолият) маршрутҳои худро дошта бошад ва васлкунии умумӣ дар як ҷои марказӣ
(``apps/crm/urls.py``) иҷро шавад — ин ба чанд агент имкон медиҳад бе низои
файлӣ кор кунанд.
"""

from rest_framework.routers import DefaultRouter

from .views_contacts import CRMContactViewSet

router = DefaultRouter()
router.register("crm/contacts", CRMContactViewSet, basename="crm-contact")

urlpatterns = [*router.urls]
