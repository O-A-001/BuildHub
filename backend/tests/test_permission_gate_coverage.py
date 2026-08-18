"""Гейти RBAC: ҳеҷ endpoint набояд ХОМӮШОНА бе коди иҷозат монад.

``HasPermission.has_permission`` вақте коди талабшуда холӣ аст, ``True``
бармегардонад (``permissions_drf.py``). Ин намунаи ҚАСДАН аст — чанд endpoint
қоидаи худро бо ЯК коди собит ифода карда наметавонанд ва гейташон дар қабати
service меистад. Вале ҳамон роҳро ФАРОМӮШИИ содда низ мегирад: viewset-и нав
бе ``required_permissions`` хомӯшона КУШОДА мемонад ва ҳеҷ хато намедиҳад.

Аз ҳамин сабаб инвариант ин ҷо баста мешавад, на бо ``raise`` дар синфи
permission (он 27 слоти мавҷударо мешикаст):

1. Ҳар (view, action)-и РАСИДАШАВАНДА, ки динамикӣ НЕСТ, бояд коди ошкор дошта
   бошад — ин ҳолати «фаромӯш кардам»-ро мегирад.
2. View-е, ки ``get_required_permission`` эълон мекунад ва ``None``
   бармегардонад, бояд дар ``SERVICE_GATED`` ОШКОРО номбар шавад — то илова
   шудани чунин view қарори бошуурона бошад, на тасодуф.
"""

from __future__ import annotations

import pytest
from django.urls import get_resolver
from rest_framework.test import APIRequestFactory

from apps.common.permissions_drf import HasPermission

#: View-ҳое, ки гейташон ба QABATI SERVICE вогузор шудааст.
#:
#: Барои ҳар яке сабаби мушаххас лозим аст — «коди собит қоидаро ифода карда
#: наметавонад». Дароз кардани ин рӯйхат маънои онро дорад, ки гейт ВОҚЕАН дар
#: service ҳаст ва тести худи он апп онро исбот мекунад.
SERVICE_GATED: dict[str, str] = {
    # scope=user-и ХУДӢ иҷозат намехоҳад, scope=company мехоҳад —
    # ``services_export._resolve_scope`` / ``services_deletion._resolve_subject``.
    "apps.compliance.views.DataExportJobViewSet": "gate depends on export scope",
    "apps.compliance.views.AccountDeletionRequestViewSet": "gate depends on deletion scope",
    # Гейт ба навъи job ва ЭГАДОРИИ сатр вобаста аст.
    "apps.crm.views_exports.CRMExportJobViewSet": "gate depends on export dataset",
    "apps.crm.views_imports.CRMImportJobViewSet": "gate depends on import dataset",
    # Ҳарду ҳамеша сатри ХУДИ дархосткунандаро мегиранд (``pk`` надоранд).
    "apps.companies.views.CurrentCompanyView": "always the caller's own company",
    "apps.notifications.views.NotificationPreferenceView": "always the caller's own row",
}

_SAFE_METHODS_TO_SKIP = {"head", "options", "trace"}


def _view_rows():
    """(class, route, actions) барои ҳар URL-и лоиҳа."""
    rows: list[tuple[type, str, dict | None]] = []

    def walk(patterns, prefix=""):
        for pattern in patterns:
            if hasattr(pattern, "url_patterns"):
                walk(pattern.url_patterns, prefix + str(pattern.pattern))
                continue
            callback = pattern.callback
            cls = getattr(callback, "cls", None) or getattr(callback, "view_class", None)
            if cls is None:
                continue
            actions = getattr(callback, "actions", None) or getattr(callback, "initkwargs", {}).get(
                "actions"
            )
            rows.append((cls, prefix + str(pattern.pattern), actions))

    walk(get_resolver().url_patterns)
    return rows


def _rbac_rows():
    for cls, route, actions in _view_rows():
        if "(?P<format>" in route:  # роҳи такрории ``.json`` — ҳамон view
            continue
        classes = getattr(cls, "permission_classes", []) or []
        if not any(isinstance(c, type) and issubclass(c, HasPermission) for c in classes):
            continue
        yield cls, route, actions


def _reachable_pairs(cls, actions):
    """(method, action)-ҳое, ки ``http_method_names`` воқеан иҷозат медиҳад."""
    allowed = {m.lower() for m in getattr(cls, "http_method_names", [])}
    pairs = list(actions.items()) if actions else [(m, None) for m in sorted(allowed)]
    for method, action in pairs:
        if method.lower() in allowed and method.lower() not in _SAFE_METHODS_TO_SKIP:
            yield method.lower(), action


def test_every_static_rbac_slot_declares_a_permission_code():
    """Viewset-и бе ``required_permissions`` набояд хомӯшона кушода монад."""
    holes: list[str] = []
    checked = 0
    for cls, route, actions in _rbac_rows():
        if hasattr(cls, "get_required_permission"):
            continue  # динамикӣ — банди дуюм онро мегирад
        perms = getattr(cls, "required_permissions", None)
        single = getattr(cls, "required_permission", None)
        for _method, action in _reachable_pairs(cls, actions):
            checked += 1
            code = perms.get(action) or perms.get("default") if isinstance(perms, dict) else single
            if not code:
                holes.append(f"{cls.__module__}.{cls.__name__}.{action} -> {route}")

    assert checked > 500, f"скан хеле кам слот ёфт ({checked}) — URLconf иваз шуд?"
    assert not holes, "Endpoint-и бе коди иҷозат (fail-open):\n" + "\n".join(sorted(holes))


def test_dynamic_resolvers_returning_no_code_are_allowlisted():
    """``get_required_permission() -> None`` бояд қарори ОШКОР бошад."""
    factory = APIRequestFactory()
    surprises: set[str] = set()
    evaluated = 0
    for cls, _route, actions in _rbac_rows():
        if not hasattr(cls, "get_required_permission"):
            continue
        key = f"{cls.__module__}.{cls.__name__}"
        for method, action in _reachable_pairs(cls, actions):
            view = cls()
            view.action = action
            view.request = getattr(factory, method)("/probe/")
            try:
                code = cls.get_required_permission(view, view.request)
            except Exception:
                # Ҳалкунанда ба ҳолати воқеии дархост такя мекунад (query_params,
                # объекти сатр…) — берун аз дархости зинда баҳо дода намешавад.
                continue
            evaluated += 1
            if not code and key not in SERVICE_GATED:
                surprises.add(f"{key}.{action}")

    assert evaluated > 100, f"хеле кам ҳалкунандаи динамикӣ баҳо дода шуд ({evaluated})"
    assert not surprises, (
        "View-и динамикӣ бе код ва бе сабти ошкор дар SERVICE_GATED:\n"
        + "\n".join(sorted(surprises))
    )


@pytest.mark.parametrize("dotted", sorted(SERVICE_GATED))
def test_allowlisted_views_still_exist(dotted):
    """Allowlist набояд ба сатри мурда табдил ёбад."""
    module_path, _, name = dotted.rpartition(".")
    module = __import__(module_path, fromlist=[name])
    assert hasattr(module, name), f"{dotted} дигар вуҷуд надорад — allowlist-ро тоза кунед"
