"""Васлкунии марказии маршрутҳои CRM.

Ҳар зердомен (контакт, lead/deal, ...) router-и худро дар файли ҷудогона эълон
мекунад; ин ҷо онҳо танҳо якҷоя карда мешаванд. Ин ҷудокунӣ имкон медиҳад, ки
зердоменҳо мустақил тағйир ёбанд ва дар як файл бархӯрд накунанд.
"""

from .urls_contacts import urlpatterns as contact_urls
from .urls_interests import urlpatterns as interest_urls
from .urls_leads import urlpatterns as lead_urls

urlpatterns = [*contact_urls, *lead_urls, *interest_urls]
