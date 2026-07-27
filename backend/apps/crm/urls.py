"""Васлкунии марказии маршрутҳои CRM.

Ҳар зердомен (контакт, lead/deal, таваҷҷуҳ, фаъолият, timeline) router-и худро
дар файли ҷудогона эълон мекунад; ин ҷо онҳо танҳо якҷоя карда мешаванд. Ин
ҷудокунӣ имкон медиҳад, ки зердоменҳо мустақил тағйир ёбанд ва дар як файл
бархӯрд накунанд.
"""

from .urls_activities import urlpatterns as activity_urls
from .urls_analytics import urlpatterns as analytics_urls
from .urls_attachments import urlpatterns as attachment_urls
from .urls_contacts import urlpatterns as contact_urls
from .urls_dictionaries import urlpatterns as dictionary_urls
from .urls_exports import urlpatterns as export_urls
from .urls_imports import urlpatterns as import_urls
from .urls_interests import urlpatterns as interest_urls
from .urls_leads import urlpatterns as lead_urls
from .urls_showings import urlpatterns as showing_urls
from .urls_timeline import urlpatterns as timeline_urls

urlpatterns = [
    *dictionary_urls,
    *analytics_urls,
    *attachment_urls,
    *import_urls,
    *export_urls,
    *contact_urls,
    *lead_urls,
    *interest_urls,
    *activity_urls,
    *showing_urls,
    *timeline_urls,
]
