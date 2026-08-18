"""API v1 URL aggregation. Each domain app owns its own url module."""

from django.urls import include, path

urlpatterns = [
    path("health/", include("apps.health.urls")),
    path("auth/", include("apps.authentication.urls")),
    # Phase 11.2–11.3 — платформаи SaaS: роҳи «меҳмон → ширкати кории тайёр».
    # Ҳарду роҳи СОБИТанд ва router надоранд, вале ҳамон қарордоди фазаҳои
    # пешин нигоҳ дошта мешавад: роҳҳои собит ПЕШ аз ҳар `DefaultRouter`
    # (`apps.companies.urls` бо префикси ХОЛӢ сабт мешавад — маҳз ҳамин
    # ҷойгиршавӣ доми Phase 4/5-ро такрор намекунад).
    path("signup/", include("apps.companies.urls_signup")),
    path("onboarding/", include("apps.companies.urls_onboarding")),
    path("", include("apps.companies.urls")),
    path("", include("apps.subscriptions.urls")),
    path("", include("apps.memberships.urls")),
    path("", include("apps.permissions.urls")),
    path("", include("apps.audit.urls")),
    path("", include("apps.files.urls")),
    path("", include("apps.notifications.urls")),
    path("", include("apps.projects.urls")),
    path("", include("apps.properties.urls")),
    path("", include("apps.properties.feature_urls")),
    path("", include("apps.properties.attachment_urls")),
    # CRM: router-ҳои зердоменҳо худашон префикси `crm/`-ро доранд.
    path("", include("apps.crm.urls")),
    # Банди объект — router бо префикси холӣ, бинобар ин префикс маҳз ин ҷост.
    path("reservations/", include("apps.reservations.urls")),
    # Идоракунии вебсайти оммавӣ (танзимот/домен/навигатсия) — API-и дохилӣ.
    path("public-site/", include("apps.public_site.urls_manage")),
    # Phase 5 — идоракунии сохтмон. Ҳамаи роҳҳо префикси `construction/`
    # доранд, бинобар ин префикс маҳз ин ҷо гузошта мешавад ва
    # `apps/construction/urls.py` танҳо реестри router-ро нигоҳ медорад.
    path("construction/", include("apps.construction.urls")),
    # Phase 6 — таъминот, анбор ва таҷҳизот. Ҳамон қарордоди Phase 5: префикс
    # ин ҷо, реестри router дар `apps/<app>/urls.py`-и оркестратор.
    path("procurement/", include("apps.procurement.urls")),
    path("warehouse/", include("apps.warehouse.urls")),
    path("equipment/", include("apps.equipment.urls")),
    # Phase 7 — буҷет, назорати хароҷот, шартнома ва молияи лоиҳа.
    path("finance/", include("apps.finance.urls")),
    # Phase 8 — workforce, HR, пудратчиён ва ҳозирӣ дар объект.
    path("workforce/", include("apps.workforce.urls")),
    # Phase 9 — портали муштарӣ. ДУ сарҳади ҷудо аз ЯК app:
    #   * `portal/`    — он чиро, ки МУШТАРӢ мебинад (IsCustomerMembership);
    #   * `customers/` — мизи кории КОРМАНД (иҷозатҳои `customers.*`).
    path("portal/", include("apps.portal.urls")),
    path("customers/", include("apps.portal.urls_staff")),
    # Phase 10 — Маркази назорати роҳбарият. Ҳамон қарордоди Phase 5–9:
    # префикс ин ҷо, реестри router дар `apps/executive/urls.py`-и оркестратор
    # (роҳҳои СОБИТ дар он ПЕШ аз router меистанд).
    path("executive/", include("apps.executive.urls")),
    # Phase 11.4–11.6 — панели админи платформа. Сарҳади он БЕРУН аз tenant
    # аст (ҳеҷ `request.company`), бинобар ин префикси худро дорад.
    path("platform/", include("apps.platform_admin.urls")),
    # Phase 12 — идораи интегратсияҳо (калидҳои API, webhook-ҳо). Ин сарҳади
    # ДОХИЛИСТ: он аз мизи корӣ бо токени муқаррарӣ кушода мешавад. Сарҳади
    # БЕРУНИИ худи интегратсияҳо префикси тамоман ҷудо дорад
    # (``/api/ext/v1/`` дар ``config/urls.py``) — ниг. эзоҳи
    # ``apps/integrations/views_ext.py``.
    path("integrations/", include("apps.integrations.urls")),
    # Phase 13 — маркази ҳуҷҷат. Ҳамон қарордоди Phase 5–10: префикс ин ҷо,
    # реестри роҳҳо дар `apps/documents/urls.py` (роҳҳои СОБИТ дар он ПЕШ аз
    # ҳар router меистанд). Сарҳад ФЕДЕРАТСИЯ аст: он рӯи 24 модели МАВҶУДА
    # кор мекунад ва ҳар сатр аз рӯи иҷозати навъи ХУДАШ филтр мешавад —
    # ниг. `apps/documents/registry.py`.
    path("documents/", include("apps.documents.urls")),
    # Phase 15 — BuildHub Field (PWA-и объект). Ҳамон қарордоди Phase 5–13:
    # префикс ин ҷо, реестри роҳҳо дар `apps/field/urls.py`. Апп қабати нави
    # домен НЕСТ ва модел надорад: он ҷамъбасти сатҳи КОРБАР рӯи queryset-ҳои
    # мавҷуда аст — ниг. `apps/field/services_today.py`.
    path("field/", include("apps.field.urls")),
    # Phase 17.5 — риояи қонун. Ҳамон қарордоди Phase 5–15: префикс ин ҷо,
    # реестри роҳҳо дар `apps/compliance/urls.py`.
    path("compliance/", include("apps.compliance.urls")),
]
