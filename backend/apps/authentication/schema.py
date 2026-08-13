"""drf-spectacular auth scheme so CompanyJWTAuthentication resolves in the schema."""

from __future__ import annotations

from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme
from drf_spectacular.extensions import OpenApiAuthenticationExtension


class CompanyJWTScheme(SimpleJWTScheme):
    target_class = "apps.authentication.auth_backends.CompanyJWTAuthentication"
    name = "jwtAuth"


class ApiKeyScheme(OpenApiAuthenticationExtension):
    """``Authorization: ApiKey bh_live_<prefix>.<secret>`` дар OpenAPI (Phase 12).

    Бе ин синф ҳар view-и система огоҳии ``could not resolve authenticator``
    мегирифт: синфи нав дар ``DEFAULT_AUTHENTICATION_CLASSES`` аст, яъне
    spectacular онро дар ТАМОМИ схема мебинад, на танҳо дар ``/api/ext/v1/``.
    Бо ``--fail-on-warn`` ин генератсияи схемаро тамоман мешикаст.

    Тавсиф ``http``/``bearer`` НЕСТ, балки ``apiKey`` дар сарлавҳа: калимаи
    калидии мо ``ApiKey`` аст, на ``Bearer``, ва тавсифи нодуруст мизоҷони
    генератсияшударо маҷбур мекард сарлавҳаи хатоъ фиристанд.
    """

    target_class = "apps.authentication.auth_backends.ApiKeyAuthentication"
    name = "apiKeyAuth"

    def get_security_definition(self, auto_schema) -> dict:
        return {
            "type": "apiKey",
            "in": "header",
            "name": "Authorization",
            "description": (
                "Калиди API-и интегратсия. Формат: "
                "`Authorization: ApiKey bh_live_<prefix>.<secret>`. "
                "Сирр танҳо як бор — ҳангоми сохтан ё ротатсия — бармегардад."
            ),
        }
