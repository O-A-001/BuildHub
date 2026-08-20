"""Доираи ЛОИҲА барои домени workforce — қабати болои ``authz``.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

``apps/common/mixins.ProjectScopedViewSetMixin`` доираро бо ЯК роҳи ORM
(``project_scope_field``) мегузорад ва барои ҳар ҷадвале, ки худаш майдони
``project`` дорад, комилан кофист. Дар workforce ду ҳолат аз ин қолиб
мебароянд ва ҳамин ҷо ҷамъ шудаанд:

1. **Роҳи ЯК-БА-БИСЁР.** ``Timesheet`` майдони ``project`` надорад — лоиҳа дар
   САТРҲОи он аст (``entries__project_id``). Филтри чунин роҳ як табелро
   барои ҳар сатри мувофиқ ТАКРОР мекунад: рӯйхат сатри дукарата, ``count()``
   рақами дурӯғ медиҳад. Mixin-и умумӣ инро ифода карда наметавонад ва ТАҲРИР
   НАШУД (он моликияти қабати умумист) — ба ҷои он зерсинфи тунуки домен
   ``distinct()``-ро маҳз ҳангоми ВОҚЕАН татбиқ шудани доира илова мекунад.

2. **Лоиҳа аз ПАРАМЕТР.** ``/projects/<id>/roster/``, ``?project=`` дар
   ``presence/`` ва ``access/evaluate/`` ба ``get_queryset`` умуман намерасанд.
   Барои онҳо санҷиши ошкори ``require_project_in_scope`` ҳаст — вай на танҳо
   ``authz``-ро даъват мекунад, балки қарордоди **404, на 403**-ро дар ЯК ҷо
   барои ҳар се сарҳад собит менигоҳдорад.

*** ИН ФАЙЛ ``authz``-РО БОЗНАВИСӢ НАМЕКУНАД ***

Ҳисоби худи доира (``project_scope_ids``, ``project_in_scope``,
``project_scope_q``) ЯГОНА дар ``apps/permissions/services/authz.py`` мемонад
ва ин ҷо ҳеҷ нусхаи он нест. Қабати мобайние, ки танҳо ``project_scope_ids``-ро
бо номи дигар пеш медод, ҚАСДАН хориҷ карда шуд: view мустақим ба эвалюатори
ягона муроҷиат мекунад, вагарна домен оҳиста-оҳиста API-и мувозии худро
месохт.

*** ЧӢ ДОИРА НАМЕГИРАД ***

Парвандаи КАДРӢ (профил, суроға, шахси тамос, малака, шаҳодатнома, ҳуҷҷат,
изофакорӣ, рухсатӣ) ва феҳристҳо (касб, навъи рухсатӣ, шаблони баст) —
сабаби пурра дар ``apps/workforce/views_worker.py``.
"""

from __future__ import annotations

from typing import Any

from apps.common import exceptions as err
from apps.common.mixins import ProjectScopedViewSetMixin
from apps.permissions.services import authz


class DistinctProjectScopedViewSetMixin(ProjectScopedViewSetMixin):
    """``ProjectScopedViewSetMixin`` + ``distinct()`` барои роҳи баръакс.

    Танҳо барои ҷадвалҳое, ки роҳашон ЯК-БА-БИСЁР аст (масалан ``entries__``)
    мегузарад. Барои ҷадвали дорои ``project_id``-и худӣ ин синф ЛОЗИМ НЕСТ —
    он ҷо mixin-и умумӣ бе ҳеҷ иловае кор мекунад.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        # ``distinct()`` танҳо ҳангоми ВОҚЕАН татбиқ шудани доира: барои
        # соҳиб/директор (доира ``None``) ҳеҷ JOIN нест ва ``DISTINCT``-и
        # бемаврид нақшаи пурсишро вазнин мекард.
        if self.project_scope_condition() is not None:
            queryset = queryset.distinct()
        return queryset


def require_project_in_scope(request: Any, project: Any) -> None:
    """Лоиҳаи аз ПАРАМЕТР/URL омада — берун аз доира → **404**.

    ``get_queryset`` ба чунин endpoint намерасад (``?project=``,
    ``/projects/<id>/roster/``), бинобар ин санҷиш ошкоро даъват мешавад.
    404, на 403: 403 худаш тасдиқ мекард, ки лоиҳаи бо ин ID вуҷуд дорад
    (қарордоди 06-api/errors.md §14).
    """
    if not authz.project_in_scope(getattr(request, "membership", None), project.pk):
        raise err.NotFound("Лоиҳа ёфт нашуд.", details={"project_id": str(project.pk)})
