"""URLconf-и тестӣ барои ҷустуҷӯи ягонаи оммавӣ (Phase 4.7).

``apps/public_site/urls_public.py`` файли МУШТАРАКИ чанд agent аст ва Phase 4.7
онро дахл намекунад — сатри бақайдгирии route-и ҷустуҷӯ ба orchestrator дода
шудааст. То он вақт (ва баъд аз он низ) тестҳо ҳамин URLconf-ро истифода
мебаранд: он ҳамаи route-ҳои воқеии ``config.urls``-ро мегирад ва route-и
ҷустуҷӯро дар ҲАМОН роҳи ниҳоӣ илова мекунад.

Пас аз васл шудани сатр дар ``urls_public.py`` ҳеҷ чиз намешиканад: Django
аввалин мувофиқатро мегирад, ва он вақт route-и ВОҚЕӢ пештар меистад.
"""

from __future__ import annotations

from django.urls import path

from apps.public_site.views_search import PublicSearchView
from config.urls import urlpatterns as base_urlpatterns

urlpatterns = [
    *base_urlpatterns,
    path("api/public/v1/search/", PublicSearchView.as_view(), name="public-search-test"),
]
