"""Idempotency support for selected unsafe write endpoints.

Usage: decorate a DRF view handler with ``@idempotent(scope="invitation_create")``.
Same ``Idempotency-Key`` + same request body -> the stored response is replayed;
same key + different body -> 409 ``idempotency_key_conflict``; a concurrent
in-flight request -> 409 ``idempotency_in_progress``.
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
            record.response_body = json.loads(json.dumps(response.data, cls=JSONEncoder))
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
