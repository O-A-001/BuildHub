"""Маршрути timeline-и CRM.

Файли алоҳида нигоҳ дошта мешавад (ҳамон қоидаи ``urls_interests.py``), то
``apps/crm/urls.py``-и умумӣ танҳо ин модулро ҳамроҳ кунад ва зердоменҳои CRM
дар як файл бо ҳам бархӯрд накунанд.

Ин ҷо ``Router`` НЕСТ, балки як ``path``: timeline модел надорад ва танҳо як
амали хониши рӯйхат дорад — router барои он ``detail``-и бемаъно ва
``basename``-и сохта талаб мекард.
"""

from django.urls import path

from .views_timeline import CRMTimelineView

urlpatterns = [
    path("crm/timeline/", CRMTimelineView.as_view(), name="crm-timeline"),
]
