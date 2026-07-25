"""Pagination classes. Success list responses use a light envelope with
``count``/``next``/``previous``/``results`` (not the error envelope)."""

from __future__ import annotations

from rest_framework.pagination import PageNumberPagination


class DefaultPageNumberPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 200
