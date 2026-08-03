"""URLconf-и тестӣ барои формаҳои оммавии Phase 4.9.

**Чаро ин файл вуҷуд дорад.** ``apps/public_site/urls_public.py`` дар ин фаза
файли МУШТАРАК аст (чанд агент ҳамзамон кор мекунанд) ва аз ҷониби ин агент
таҳрир намешавад. Роҳҳо дар модули ҷудогонаи ``apps.public_site.urls_inquiry``
эълон шудаанд ва васлкунии як сатрии онҳо дар
``needs_from_orchestrator`` дархост шудааст.

То он васл, тестҳо ҳамин URLconf-ро тавассути ``override_settings`` истифода
мебаранд. Он роҳҳоро МАҲЗ дар ҳамон префикс (``/api/public/v1/``) mount
мекунад, ки ``config/urls.py`` истифода мебарад, бинобар ин пас аз васл шудан
ҳеҷ роҳ ва ҳеҷ тест тағйир намеёбад — тестҳо ҳамон URL-ҳои воқеиро мезананд.

``config.urls`` низ дохил мешавад: сарҳади оммавӣ аз ҳалли tenant, middleware
ва коркарди хато вобаста аст ва тести «нисфи стек» арзиш надошт.
"""

from django.urls import include, path

from config.urls import urlpatterns as project_urlpatterns

urlpatterns = [
    path("api/public/v1/", include("apps.public_site.urls_inquiry")),
    *project_urlpatterns,
]
