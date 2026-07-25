"""drf-spectacular auth scheme so CompanyJWTAuthentication resolves in the schema."""

from __future__ import annotations

from drf_spectacular.contrib.rest_framework_simplejwt import SimpleJWTScheme


class CompanyJWTScheme(SimpleJWTScheme):
    target_class = "apps.authentication.auth_backends.CompanyJWTAuthentication"
    name = "jwtAuth"
