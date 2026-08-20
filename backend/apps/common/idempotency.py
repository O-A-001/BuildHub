"""Idempotency support for selected unsafe write endpoints.

Usage: decorate a DRF view handler with ``@idempotent(scope="invitation_create")``.
Same ``Idempotency-Key`` + same request body -> the stored response is replayed;
same key + different body -> 409 ``idempotency_key_conflict``; a concurrent
in-flight request -> 409 ``idempotency_in_progress``.

Ҷавобе, ки сирри якдафъаина дорад (калиди API, сирри webhook, токени
дастрасӣ), НИҚОБ шуда нигоҳ дошта мешавад ва такрор ба ҷои бадан 409
``idempotency_secret_not_replayable`` мегирад — ниг. ``_SECRET_FIELDS`` ва
``_SECRET_FIELDS_TOP_LEVEL``.
"""

from __future__ import annotations

import functools
import hashlib
import json
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.utils.encoders import JSONEncoder

from . import exceptions as err
from .models import IdempotencyRecord

_HEADER = "HTTP_IDEMPOTENCY_KEY"

# *** ЧАРО РӮЙХАТИ МАЙДОНҲОИ СИРРӢ ИН ҶО ***
#
# Декоратор бадани ПУРРАИ ҷавобро ба ``IdempotencyRecord.response_body``
# (``JSONField``, бе рамз) менависад ва онро ``IDEMPOTENCY_TTL_SECONDS``
# (24 соат) нигоҳ медорад. Барои аксари амалҳо ин безарар аст.
#
# Вале се сарҳад ҷавоби ЯКДАФЪАИНА бо сирри зинда бармегардонанд:
#   * ``POST /api-keys/``      → ``key``    (калиди хом, 68 аломат)
#   * ``POST /webhooks/``      → ``secret`` (сирри HMAC)
#   * ``POST /signup/``        → ``access`` (JWT) ва ``csrf_token``
#
# Ҳар се serializer маҳз барои он навишта шудаанд, ки сирр ЯК БОР нишон дода
# шавад ва дар ҳеҷ ҷо нигоҳ дошта нашавад (ниг. docstring-и
# ``serializers_api_key.py`` ва ``serializers_webhook.py``). Декоратор ин
# кафолатро хомӯшона мешикаст: сирр ба ҷадвали идемпотентӣ меафтод ва ҳар
# dump/replica/backup эътимодномаи зиндаро мебурд.
#
# Далели зинда, ки ин назариявӣ нест: дар пойгоҳи корӣ сатри ``saas_signup``
# бо JWT-и воқеии 484-аломата (``eyJ….eyJ…``) ва ``csrf_token``-и 43-аломата
# ёфт шуд.
#
# 【ЧАРО РӮЙХАТИ СИПАР (allow-list-и баръакс), НА ТАНҲО СЕ МАЙДОН】Сарҳади
# нав, ки сирр бармегардонад, набояд ин камбудиро аз нав ҷорӣ кунад. Рӯйхат
# аз рӯи НОМ кор мекунад ва ба ҳамаи сатҳҳои сохтор паҳн мешавад, бинобар ин
# ``@idempotent``-и нав пешфарз БЕХАТАР аст, на баръакс.
_SECRET_FIELDS = frozenset(
    {
        "access",
        "csrf_token",
        "password",
        "raw_key",
        "raw_secret",
        "recovery_codes",
        "refresh",
        "secret",
        "token",
    }
)

# *** ЧАРО ``key`` ДАР РӮЙХАТИ ҶУДО ВА ТАНҲО ДАР САТҲИ БОЛОӢ ***
#
# Рӯйхати боло аз рӯи НОМ ва дар ҲАМАИ сатҳҳо кор мекунад. Барои
# ``access``/``token``/``secret`` ин бехатар аст: дар ин махзани код чунин ном
# ҳамеша эътимоднома аст. Барои ``key`` баръакс — он калимаи СОХТОРИСТ ва дар
# даҳҳо бадани домен ҳамчун ШИНОСАИ сатр меистад:
#
#   * ``apps/construction/services_inspection.build_snapshot`` →
#     ``template_snapshot.items[].key`` = коди банди рӯйхати санҷиш;
#   * ``apps/compliance/services_export`` → ``datasets[].key``;
#   * ``apps/public_site/landing_services`` → ``sections[].key``;
#   * ``apps/projects``/``apps/properties`` → ``rows[].key``.
#
# 【КАМБУДИИ ВОҚЕӢ, КИ ИН ТАҚСИМ ИСЛОҲ МЕКУНАД】Бо як рӯйхати рекурсивӣ
# ``POST /construction/inspections/{id}/start/`` баданеро нигоҳ медошт, ки дар
# он ҳар коди банд бо ``__redacted_secret__`` иваз шуда буд. Ҳангоми такрор
# ``_redacted_fields`` ҳамон нишонаро меёфт ва ба ҷои ҷавоби 200 хатои 409
# ``idempotency_secret_not_replayable`` бармегардонд — дар сарҳаде, ки ҲЕҶ
# сирре надорад. Барои мизоҷи офлайни Phase 15 ин маҳз ҳамон ҳолатест, ки
# идемпотентӣ барои пешгирии он вуҷуд дорад: телефон дар шабакаи ноустувор
# ҳамон калидро такрор мефиристад ва ба ҷои ҷавоби кӯҳна хатои ҳамешагӣ
# мегирад. Ҳамин намуна ба ``compliance_export_create`` ва ба ҳар сарҳади
# ояндае, ки бадани сохтории ``key`` дорад, дахл мекунад.
#
# Сирри ВОҚЕИИ бо номи ``key`` ЯГОНА ҷой дорад — ``ApiKeyCreatedSerializer``,
# ки онро дар РЕШАИ бадан бармегардонад (``{"id": …, "name": …, "key": …}``).
# Ҳамин тавр маҳдудияти «танҳо сатҳи болоӣ» ҳеҷ ҳолати ВОҚЕИИ сиррро кушода
# намемонад, вале ҳамаи бархӯрдҳои сохториро аз байн мебарад. Сирри
# якдафъаина ҳеҷ гоҳ дар чуқурии объекти домен намеистад: маънои чунин
# сарҳад маҳз ЯК БОР ба даст додани эътимоднома аст.
_SECRET_FIELDS_TOP_LEVEL = frozenset({"key"})

# Нишонае, ки ба ҷои қимати сиррӣ навишта мешавад. Он ҳамзамон ҳамчун ПАРЧАМ
# кор мекунад: ҳангоми такрор мо маҳз ҳаминро меҷӯем, то фаҳмем, ки ҷавоб
# такрорнашаванда аст. Ин майдони нави модел ва миграцияро талаб намекунад.
_REDACTED = "__redacted_secret__"


def _redact(value, *, top: bool = True):
    """Қимати ҳар майдони сирриро бо ``_REDACTED`` иваз мекунад.

    Рекурсивӣ кор мекунад: сирр метавонад дар объекти дарунӣ ҷойгир бошад
    (масалан ``{"company": {...}, "tokens": {"access": ...}}``).

    ``top`` — оё мо ҳанӯз дар САТҲИ БОЛОИИ бадани ҷавоб ҳастем. Танҳо ин ҷо
    номҳои сохтории ``_SECRET_FIELDS_TOP_LEVEL`` (яъне ``key``) ҳамчун сирр
    ҳисоб мешаванд; сабаб дар эзоҳи ҳамон рӯйхат. Рӯйхати аз рӯи ном дар
    ҳамаи сатҳҳо (``_SECRET_FIELDS``) бетағйир мемонад.
    """
    if isinstance(value, dict):
        secret_here = _SECRET_FIELDS | _SECRET_FIELDS_TOP_LEVEL if top else _SECRET_FIELDS
        return {
            k: (_REDACTED if k in secret_here else _redact(v, top=False)) for k, v in value.items()
        }
    if isinstance(value, list):
        # Рӯйхат сатҳро чуқур намекунад: ``[{"key": …}]`` ҳамоно решаи ҷавоб
        # аст. Ин интихоб САХТТАР аст, на мулоимтар.
        return [_redact(item, top=top) for item in value]
    return value


def _redacted_fields(value, found=None):
    """Номи майдонҳоеро, ки ниқоб шудаанд, ҷамъ мекунад — барои ``details``."""
    if found is None:
        found = set()
    if isinstance(value, dict):
        for k, v in value.items():
            if v == _REDACTED:
                found.add(k)
            else:
                _redacted_fields(v, found)
    elif isinstance(value, list):
        for item in value:
            _redacted_fields(item, found)
    return found


def _hash_request(request) -> str:
    try:
        body = json.dumps(request.data, sort_keys=True, default=str, ensure_ascii=False)
    except (TypeError, ValueError):
        body = str(getattr(request, "data", ""))
    material = f"{request.method}:{request.path}:{body}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def idempotent(scope: str, *, required: bool = True):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(self, request, *args, **kwargs):
            key = request.META.get(_HEADER)
            if not key:
                if required:
                    raise err.AppError(
                        "Idempotency-Key лозим аст.",
                        code="idempotency_key_missing",
                        http_status=400,
                    )
                return func(self, request, *args, **kwargs)

            request_hash = _hash_request(request)
            company = getattr(request, "company", None)
            user = (
                request.user
                if getattr(request, "user", None) and request.user.is_authenticated
                else None
            )
            expires_at = timezone.now() + timedelta(seconds=settings.IDEMPOTENCY_TTL_SECONDS)

            try:
                with transaction.atomic():
                    record = IdempotencyRecord.objects.create(
                        company=company,
                        user=user,
                        key=key,
                        scope=scope,
                        method=request.method,
                        request_hash=request_hash,
                        expires_at=expires_at,
                    )
            except IntegrityError:
                # Сабти аллакай мавҷуд — тағйирёбандаи алоҳида, зеро он
                # метавонад ``None`` бошад, вале ``record`` ҳамеша объект аст.
                existing = IdempotencyRecord.objects.filter(
                    company=company, scope=scope, key=key
                ).first()
                if existing is None:  # pragma: no cover - race lost then vanished
                    raise err.Conflict(code="idempotency_in_progress", http_status=409) from None
                if existing.request_hash != request_hash:
                    raise err.Conflict(
                        "Ҳамон Idempotency-Key бо payload-и дигар.",
                        code="idempotency_key_conflict",
                        http_status=409,
                    ) from None
                if existing.status == IdempotencyRecord.Status.IN_PROGRESS:
                    raise err.Conflict(
                        "Дархост ҳоло дар коркард аст.",
                        code="idempotency_in_progress",
                        http_status=409,
                    ) from None
                redacted = _redacted_fields(existing.response_body)
                if redacted:
                    # Амал аллакай МУВАФФАҚ шудааст — такрор кардани он лозим
                    # нест ва хатарнок аст. Вале ҷавоб сирри якдафъаина дошт,
                    # ки мо қасдан нигоҳ надоштем, пас онро баргардонида
                    # наметавонем. Ҷавоби «нимкора» (сирр = сатри холӣ) бадтар
                    # мебуд: мизоҷ онро ҳамчун калиди воқеӣ қабул мекард.
                    raise err.Conflict(
                        "Ин амал аллакай иҷро шудааст. Ҷавоби он сирри "
                        "якдафъаина дошт ва такрор дода намешавад.",
                        code="idempotency_secret_not_replayable",
                        http_status=409,
                        details={"fields": sorted(redacted)},
                    ) from None
                return Response(existing.response_body, status=existing.response_code)

            # First time for this key: run the real handler and store the result.
            #
            # *** ЧАРО `try/except` ***
            #
            # Сабт бо ҳолати `in_progress` ПЕШ аз даъвати handler сохта мешавад —
            # маҳз ин ду дархости ҳамзамонро аз ҳам ҷудо мекунад. Вале агар
            # handler хато партояд (400/409/422 — валидатсия, версияи кӯҳна,
            # қоидаи домен), сабт то `IDEMPOTENCY_TTL_SECONDS` (24 соат) дар
            # ҳамон ҳолат мемонад, ва ҳар такрори ҳамон калид `409
            # idempotency_in_progress` мегирад.
            #
            # Барои телефони саҳроии Phase 15 ин фалокат аст: мизоҷ калидро дар
            # навбат нигоҳ медорад ва ҳамон амалро такрор мефиристад. Як хатои
            # муваққатии валидатсия дастгоҳро як ШАБОНАРӮЗ мебаст — ва корбар
            # ҳеҷ роҳи фаҳмидани сабабро надошт.
            #
            # Сабти нимкора ҳеҷ арзиш надорад: ҷавоби нигоҳдошташуда нест, пас
            # такрор бояд ба handler бирасад. Онро мебарорем ва хаторо ҳамон
            # тавре мегузаронем, ки буд.
            try:
                response = func(self, request, *args, **kwargs)
            except Exception:
                IdempotencyRecord.objects.filter(pk=record.pk).delete()
                raise

            record.response_code = response.status_code
            # *** ЧАРО НОРМАЛИЗАТСИЯ ИН ҶО, НА ДАР ҲАР VIEW ***
            #
            # `response.data`-и DRF объектҳои хоми Python дорад — `UUID`,
            # `Decimal`, `datetime`. `JSONField` онҳоро қабул НАМЕКУНАД ва
            # `save()` бо `TypeError` меафтад. Натиҷа хеле нофаҳмо аст: худи
            # амал МУВАФФАҚ мешавад, вале дархост 500 медиҳад — ва танҳо
            # ҳангоми ТАКРОР, яъне дар роҳи идемпотентӣ.
            #
            # Ин доми якхела се фаза паиҳам такрор шуд (Phase 13 — ҳуҷҷат,
            # Phase 14 — қарори тасдиқ, Phase 15 — санҷиш), ва ҳар бор дар
            # VIEW ислоҳ мешуд. Ҷои дурусти ислоҳ ҳамин ҷост.
            #
            # `JSONEncoder`-и худи DRF истифода мешавад, на `default=str`: он
            # маҳз ҳамон қоидаҳоеро дорад, ки renderer-и API — яъне ҷавоби
            # такроршуда бо ҷавоби аслӣ АЙНАН як мешавад.
            #
            # 【ЧАРО НИҚОБ МАҲЗ ИН ҶО】Ниқоб ПЕШ аз ``save()`` иҷро мешавад,
            # на дар view: сирр ҳатто як лаҳза ба ҷадвал намеафтад. Ҷавобе, ки
            # ба мизоҷ меравад (``response``), даст нахӯрдааст — калиди худро
            # ӯ мисли пештара як бор мебинад.
            record.response_body = _redact(json.loads(json.dumps(response.data, cls=JSONEncoder)))
            record.status = IdempotencyRecord.Status.COMPLETED
            record.completed_at = timezone.now()
            record.save(
                update_fields=[
                    "response_code",
                    "response_body",
                    "status",
                    "completed_at",
                    "updated_at",
                ]
            )
            return response

        return wrapper

    return decorator
