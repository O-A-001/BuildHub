"""Роҳҳои BuildHub Field — ``/api/v1/field/…`` (Phase 15).

Ҳоло як роҳи СОБИТ ҳаст ва router нест. Қарордоди Phase 5–13 ҳамоно ошкоро
нигоҳ дошта мешавад: рӯзе, ки ``DefaultRouter`` илова шавад, роҳҳои собит
ҲАТМАН пеш аз ``router.urls`` меистанд — вагарна router калимаи «today»-ро
ҳамчун ``pk`` мехонад (доми Phase 4/5).
"""

from __future__ import annotations

from django.urls import path

from .views import FieldTodayView

urlpatterns = [
    path("today/", FieldTodayView.as_view(), name="field-today"),
]
