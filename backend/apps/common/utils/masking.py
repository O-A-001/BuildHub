"""PII / secret masking for audit payloads and logs.

Never persist raw passwords, OTP codes, tokens, TOTP secrets, API keys, webhook
signatures or recovery codes. ``mask_sensitive`` redacts known-sensitive keys
(recursively) before a payload is written to the audit log.

*** ИН РӮЙХАТ МАРКАЗӢ АСТ ***

``safe_json`` дар ҳар ``audit.record`` иҷро мешавад (``apps/audit/services.py``),
бинобар ин ҳар калиди сирре, ки ин ҷо НЕСТ, дар журнали append-only ба таври
ХОМ менишинад ва дигар аз он бароварда намешавад. Аз ҳамин сабаб рӯйхат
маҷмӯи маҳаллии ``apps/subscriptions/services_billing._SECRET_KEYS``-ро ПУРРА
дар бар мегирад — то ҳеҷ модул маҷбур нашавад маҷмӯи ХУДРО эълон кунад.
"""

from __future__ import annotations

import json
from typing import Any

SENSITIVE_KEYS = frozenset(
    {
        "password",
        "new_password",
        "old_password",
        "current_password",
        "token",
        "access",
        "refresh",
        "refresh_token",
        "access_token",
        "otp",
        "otp_code",
        "code",
        "code_hash",
        "token_hash",
        "totp_secret",
        "secret",
        "recovery_code",
        "recovery_codes",
        "secret_encrypted",
        "pending_secret_encrypted",
        # --- калидҳо, имзоҳо ва сарлавҳаҳои иҷозат (webhook / API-и берунӣ) ---
        # Ҳамон маҷмӯае, ки ``services_billing._SECRET_KEYS`` маҷбур шуда буд
        # ҷудогона эълон кунад: ``signature`` имзои HMAC-и webhook аст ва бо он
        # ҳар payload-и қалбакӣ сохта мешавад; ``api_key``/``authorization``
        # худи маълумоти вуруданд.
        "signature",
        "api_key",
        "apikey",
        "authorization",
        "client_secret",
        "secret_key",
        "private_key",
        "webhook_secret",
    }
)

_REDACTED = "***"


def mask_sensitive(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            k: (_REDACTED if k.lower() in SENSITIVE_KEYS else mask_sensitive(v))
            for k, v in value.items()
        }
    if isinstance(value, (list, tuple)):
        return [mask_sensitive(v) for v in value]
    return value


def json_safe(value: Any) -> Any:
    """Шакли JSON-хондашаванда БЕ ниқобпӯшӣ — барои ҶАВОБИ HTTP.

    *** ЧАРО ИН АЗ ``safe_json`` ҶУДОСТ ***

    ``safe_json`` ду кори гуногунро дар як функсия ҷамъ карда буд: ниқобпӯшии
    калидҳои ҳассос ва табдил ба JSON. Барои журнали аудит ҳарду дурустанд.
    Вале 117 view онро ҳамчун сериализатори ҶАВОБ истифода мебурданд, ва он ҷо
    ниқобпӯшӣ маълумоти маҳсулотро вайрон мекард.

    ``mask_sensitive`` муқоисаи ДАҚИҚи ном мекунад, ва ``SENSITIVE_KEYS`` калимаи
    умумии ``code``-ро дар бар мегирад (он ҷо барои ``otp_code`` лозим аст).
    Натиҷа дар системаи зинда чунин буд:

        GET  /workforce/teams/{id}/            → {"code": "BRG-164616"}   ✅
        POST /workforce/teams/{id}/set-leader/ → {"code": "***"}          ❌

    ҲАМОН объект аз ду сарҳад ду қимати гуногун медод. Оқибати ҷиддитар дар
    сарҳади дастрасии объект буд:

        GET /workforce/access/evaluate/?worker=…
        → {"allowed": false, "blocked": [{"code": "***", "kind": "induction"},
                                         {"code": "***", "kind": "certification"}]}

    Сабабҳои воқеӣ ``induction_missing`` ва ``certification_missing_or_inactive``
    буданд (``services_safety.py:282,290``). Мизоҷ — чи UI, чи интегратсияи
    чекпости объект — ҳеҷ гоҳ намедонист ЧАРО дастрасӣ манъ шуд, ва ҳеҷ роҳи
    фаҳмидан надошт.

    Ҷавоб маҳз ҳамон чизест, ки мизоҷ дархост кардааст; ниқобпӯшии он ҳеҷ гоҳ
    дуруст нест. Ҷои ниқоб дар журнал ва лог аст — ва ``safe_json`` он ҷо
    бетағйир мемонад.
    """
    return json.loads(json.dumps(value, default=str, ensure_ascii=False))


def safe_json(value: Any) -> Any:
    """JSON-serialisable, MASKED — танҳо барои журнали аудит ва лог.

    Барои бадани ҷавоби HTTP ``json_safe`` истифода бар: ниқобпӯшӣ он ҷо
    маълумоти дархостшударо вайрон мекунад (ниг. docstring-и ``json_safe``).
    """
    masked = mask_sensitive(value)
    # Round-trip through json to guarantee serialisability (dates -> str, etc.).
    return json.loads(json.dumps(masked, default=str, ensure_ascii=False))
