"""Дастрасӣ ба схемаи OpenAPI (`/api/schema/`, `/api/docs/`, `/api/redoc/`).

*** ЧАРО МОДУЛИ ҶУДО, НА `config/urls.py` ***

`SPECTACULAR_SETTINGS["SERVE_PERMISSIONS"]` дар лаҳзаи ИМПОРТИ
`drf_spectacular.views` ҳал мешавад, ва худи он импорт аз `config/urls.py`
меояд. Гузоштани синф дар `config/urls.py` ҳалқаи импорт месохт: `urls` →
`drf_spectacular.views` → ҳалли `SERVE_PERMISSIONS` → `config.urls`, ки ҳанӯз
то сатри синф нарасидааст → `ImportError`. Ин модул ба ҳеҷ чизи DRF-и сатҳи
боло вобаста нест, пас ҳалқа надорад.
"""

from __future__ import annotations

from django.conf import settings
from rest_framework.permissions import BasePermission


class SchemaAccessPermission(BasePermission):
    """Дар dev ба ҳама кушода, дар ҳар муҳити дигар танҳо ба кормандон.

    *** ЧАРО СХЕМА УМУМАН БАСТА МЕШАВАД ***

    Бе ин синф drf-spectacular пешфарзи `AllowAny` мегирифт, яъне дар
    истеҳсол ҳар кас харитаи ПУРРАИ API-ро гирифта метавонист: ҳамаи роҳҳо
    (аз ҷумла `/api/v1/platform/...`-и супер-админ), номи ҳар майдон, ҳар
    enum ва ҳар қоидаи валидатсия. Ин ҳуҷҷат не, балки харитаи сатҳи ҳамла
    аст. Қарордоди мизоҷони БЕРУНӢ марзи ҷудои худро дорад —
    `/api/ext/v1/` — ва ба ин схема вобаста нест.

    *** ЧАРО `settings.DEBUG` ДАР ВАҚТИ ДАРХОСТ ХОНДА МЕШАВАД ***

    Варианти содда `["AllowAny"] if DEBUG else ["IsAdminUser"]` дар худи
    `SPECTACULAR_SETTINGS` менавишт — ва он ХОМӮШОНА нодуруст мебуд. `DEBUG`
    дар `base.py` дар лаҳзаи импорт аз `DJANGO_DEBUG` ҳисоб мешавад, вале
    `production.py` (ва `test.py`) `DEBUG = False`-ро ПАС аз
    `from .base import *` мегузоранд. Яъне бо `DJANGO_DEBUG=true`-и тасодуфан
    дар муҳити истеҳсолӣ мондагӣ рӯйхат ҳанӯз дар `base.py` ҳамчун `AllowAny`
    мустаҳкам мешуд ва маҷбуран `False` кардани `DEBUG` дигар ба он ТАЪСИР
    НАМЕКАРД — схема кушода мемонд.

    Ин ҳамон доми ҳосилшавист, ки `config/settings/test.py` барои
    `WEBHOOK_ALLOW_LOCAL` ва `PORTAL_EXPOSE_INVITE_TOKEN` ошкоро тавсиф
    мекунад. Хондани `settings.DEBUG` дар вақти дархост қимати НИҲОӢ ва
    ҳақиқиро мегирад, на нимкораи лаҳзаи импорти `base.py`.
    """

    def has_permission(self, request, view) -> bool:
        if settings.DEBUG:
            return True
        user = getattr(request, "user", None)
        return bool(user and user.is_authenticated and user.is_staff)
