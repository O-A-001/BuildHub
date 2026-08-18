"""URLconf-и тестӣ барои Phase 17.5 (риояи қонун).

**Чаро ин файл вуҷуд дорад.** ``apps/common/api/urls_v1.py`` файли МУШТАРАК
аст (чанд агент ҳамзамон кор мекунанд) ва аз ҷониби ин агент таҳрир намешавад.
Роҳҳо дар ``apps.compliance.urls`` эълон шудаанд ва васлкунии яксатрии онҳо
дар ҳисобот ба интегратор дархост шудааст.

То он васл, тестҳои сатҳи HTTP ҳамин URLconf-ро тавассути ``override_settings``
истифода мебаранд. Он роҳҳоро МАҲЗ дар ҳамон префикс (``/api/v1/compliance/``)
mount мекунад, ки васли ниҳоӣ хоҳад дошт — бинобар ин пас аз васл шудан ҳеҷ
URL ва ҳеҷ тест тағйир намеёбад.

``config.urls`` низ дохил мешавад: сарҳад аз ҳалли tenant, middleware ва
коркарди хато вобаста аст ва тести «нисфи стек» арзиш надошт.
"""

from django.urls import include, path

from config.urls import urlpatterns as project_urlpatterns

urlpatterns = [
    path("api/v1/compliance/", include("apps.compliance.urls")),
    *project_urlpatterns,
]
