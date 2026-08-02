"""Роҳҳои формаҳои оммавӣ (Phase 4.9).

Модули ҶУДОГОНА аст, на илова ба ``urls_public.py``: он файл дар ин фаза
ҳамзамон аз ҷониби якчанд агент таҳрир мешавад ва тағйири он бархӯрди
кафолатнок медод. Васлкунӣ як сатр аст ва дар ``needs_from_orchestrator``
дархост шудааст::

    # backend/apps/public_site/urls_public.py
    from apps.public_site import urls_inquiry
    urlpatterns += urls_inquiry.urlpatterns

Роҳҳо бе префикс эълон шудаанд, зеро ``urls_public`` худаш зери
``/api/public/v1/`` mount мешавад — ҳамон тавре ки ``apartments/`` ва
``search/`` он ҷо эълон шудаанд.
"""

from django.urls import path

from apps.public_site import views_inquiry

urlpatterns = [
    path(
        "inquiries/",
        views_inquiry.PublicInquiryCreateView.as_view(),
        name="public-inquiry-create",
    ),
    path(
        "reservation-requests/",
        views_inquiry.PublicReservationRequestCreateView.as_view(),
        name="public-reservation-request-create",
    ),
]
