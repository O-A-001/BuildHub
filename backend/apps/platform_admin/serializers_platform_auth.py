"""Serializer-ҳои ВУРУД ва профили «ман»-и КОНСОЛИ платформа (11.W4-A).

*** ЧАРО ФАЙЛИ ҶУДО АЗ ``serializers_platform.py`` ***

``serializers_platform.py`` шакли МАЪЛУМОТи домен (ширкат, обуна, аудит)-ро
тавсиф мекунад ва тести қарордоди frontend ҳар синфи онро сатр ба сатр бо
типи TypeScript муқоиса менамояд. Сарҳади АУТЕНТИФИКАТСИЯ бошад чизи дигар
аст: он парол ва рамзи 2FA қабул мекунад. Омехтани онҳо дар як файл маънои
онро медошт, ки дар review диққат байни «рӯйхати ширкатҳо» ва «майдони
парол» тақсим шавад — ҳамон далели ``views_support.py``.

*** ЧАРО ҶАВОБИ ВУРУД ВА ҶАВОБИ ``me/`` ЯК ШАКЛ ДОРАНД ***

Консол пас аз вуруд ФАВРАН ҳамон се чизро мехоҳад: корбар, нақш ва
иҷозатҳо. Агар вуруд танҳо токен медод, мизоҷ маҷбур мешуд дарҳол
``GET /platform/me/``-ро занад — як рафту омади иловагӣ дар ҳар логин.
``PlatformSessionSerializer`` ҳамон ``PlatformMeSerializer`` + ду майдони
токен аст, бинобар ин ду шакл ҳеҷ гоҳ аз ҳам дур намешаванд.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.serializers import UserSerializer

__all__ = [
    "PlatformLoginSerializer",
    "PlatformMeSerializer",
    "PlatformMembershipInfoSerializer",
    "PlatformRefreshResponseSerializer",
    "PlatformSessionSerializer",
]


class PlatformLoginSerializer(serializers.Serializer):
    """Бадани ``POST /api/v1/platform/auth/login/``.

    ``totp_code`` дар шакли serializer ИХТИЁРӢ аст, вале дарвозаи view онро
    амалан ҲАТМӢ мекунад: ҳар узви платформа бояд дастгоҳи 2FA-и тасдиқшуда
    дошта бошад (``IsPlatformStaff``), ва барои чунин корбар вуруди бе рамз
    ``mfa_required`` мегирад. Ҳатмӣ кардани он дар serializer коди хатои
    ``validation_error``-и умумиро медод ва мизоҷ фарқи «рамзро нанавиштӣ»-ро
    аз «рамз нодуруст» намедид.
    """

    identifier = serializers.CharField()
    password = serializers.CharField(trim_whitespace=False, style={"input_type": "password"})
    totp_code = serializers.CharField(required=False, allow_blank=True)


class PlatformMembershipInfoSerializer(serializers.Serializer):
    """Узвияти платформа дар шакли КӮТОҲ — танҳо он чи консол лозим дорад.

    ``PlatformMembershipSerializer``-и домен (``serializers_platform.py``)
    сатри ИДОРАШАВАНДА-ро тавсиф мекунад (кӣ дод, кай бекор кард, чаро) ва ба
    саҳифаи «Дастаи платформа» тааллуқ дорад. Ин ҷо савол дигар аст: «ман кӣ
    ҳастам?» — ва ҷавоб ду майдон аст.
    """

    role = serializers.CharField(read_only=True)
    granted_at = serializers.DateTimeField(read_only=True)


class PlatformMeSerializer(serializers.Serializer):
    """``GET /api/v1/platform/me/`` — корбар + нақш + иҷозатҳо.

    ``permissions`` кодҳои ``platform.*``-и ҲАМИН нақшанд
    (``PLATFORM_PERMISSIONS``), на кодҳои tenant-ии ``/auth/me/``. Ду реестр
    ҳеҷ гоҳ омехта намешаванд — namespace-и ``platform.`` маҳз барои ҳамин
    ҷудо аст (ниг. ``constants.py``).
    """

    user = UserSerializer(read_only=True)
    platform_membership = PlatformMembershipInfoSerializer(read_only=True)
    permissions = serializers.ListField(child=serializers.CharField(), read_only=True)


class PlatformSessionSerializer(PlatformMeSerializer):
    """Ҷавоби вуруд: ҳамон ``me`` + ҷуфти токен.

    ``refresh`` дар бадан ҲЕҶ ГОҲ намеравад — он танҳо дар cookie-и HttpOnly
    ``bh_platform_refresh`` мезияд (ниг. ``cookies_platform``). ``csrf_token``
    бошад бояд хонда шавад: JS онро дар сарлавҳаи ``X-CSRF-Token``
    бармегардонад (double-submit).
    """

    access = serializers.CharField(read_only=True)
    csrf_token = serializers.CharField(read_only=True)


class PlatformRefreshResponseSerializer(serializers.Serializer):
    """Ҷавоби ``POST /api/v1/platform/auth/refresh/`` — ду майдон, на зиёда.

    *** ЧАРО ИН ``PlatformSessionSerializer`` НЕСТ ***

    Гардиш профилро аз нав НАМЕхонад: он як дархости то ҷои имкон арзон аст
    ва дар ҳар 401-и худкор такрор мешавад. Эълони шакли пурраи ``me`` дар
    схема дурӯғи қарордод мебуд — мизоҷ майдонҳоеро интизор мешуд, ки ҳеҷ
    гоҳ намеоянд. Профил роҳи ХУДРО дорад: ``GET /platform/me/``.
    """

    access = serializers.CharField(read_only=True)
    csrf_token = serializers.CharField(read_only=True)
