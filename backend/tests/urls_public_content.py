"""URLconf-и тестӣ барои CMS-и мазмуни оммавӣ (Phase 4.12).

``apps/public_site/urls_public.py`` ва ``urls_manage.py`` файлҳои МУШТАРАКИ
чанд agent мебошанд; Phase 4.12 онҳоро дахл намекунад ва ду сатри васлкуниро
ба orchestrator месупорад (ниг. ``needs_from_orchestrator``).

То он вақт (ва баъд аз он низ) тестҳо ҳамин URLconf-ро истифода мебаранд: он
ҳамаи route-ҳои воқеии ``config.urls``-ро мегирад ва route-ҳои мазмунро дар
ҲАМОН роҳи ниҳоӣ илова мекунад. Пас аз васл шудани сатрҳо ҳеҷ чиз
намешиканад: Django аввалин мувофиқатро мегирад ва route-и ВОҚЕӢ пештар
меистад.
"""

from __future__ import annotations

from django.urls import include, path

from apps.public_site.urls_content import (
    content_manage_urlpatterns,
    content_public_urlpatterns,
)
from config.urls import urlpatterns as base_urlpatterns

urlpatterns = [
    *base_urlpatterns,
    path("api/public/v1/", include((content_public_urlpatterns, "public-content"))),
    path("api/v1/public-site/", include((content_manage_urlpatterns, "public-site-content"))),
]
