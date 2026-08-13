"""Barrel-и моделҳои апп-и ``integrations``.

Django моделҳоро аз ``<app>/models.py`` кашф мекунад. Ҳар домени ин апп файли
ХУДРО дорад (``models_api_key.py``, ``models_webhook.py``) — ҳамон қарордоди
``apps/subscriptions`` ва ``apps/portal``. Ин файл ҳеҷ мантиқ надорад ва танҳо
реэкспорт мекунад, то:

* ``makemigrations`` ҳамаи моделҳоро бубинад;
* ``from apps.integrations.models import ApiKey`` барои ҳар даъваткунанда як
  роҳи ЯГОНА бошад (файлҳои дохилӣ метавонанд ҷойивазкунӣ шаванд).
"""

from __future__ import annotations

from .models_api_key import ApiKey, ApiKeyStatus
from .models_provider import CompanyIntegration, CompanyIntegrationStatus
from .models_webhook import (
    FORBIDDEN_EXTRA_HEADERS,
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)

__all__ = [
    "FORBIDDEN_EXTRA_HEADERS",
    "ApiKey",
    "ApiKeyStatus",
    "CompanyIntegration",
    "CompanyIntegrationStatus",
    "WebhookDelivery",
    "WebhookDeliveryStatus",
    "WebhookEndpoint",
    "WebhookEndpointStatus",
]
