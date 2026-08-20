"""Ёридиҳандаҳои схема барои drf-spectacular.

*** МАСЪАЛАИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***

Дар лоиҳа якчанд сарҳади SINGLETON ҳаст — танзимоти ширкат, сиёсати
супоридан ва монанди онҳо. Онҳо дар URL-и КОЛЛЕКСИЯ (``…/settings/``) як
ОБЪЕКТИ ҲАМВОР бармегардонанд, зеро клиент ID-и сатри ягонаро пешакӣ
намедонад.

Схемаи эълоншуда бошад чизи ДИГАРРО мегуфт:

    GET /api/v1/procurement/settings/   → PaginatedProcurementSettingsList
                                          + параметрҳои `page`, `page_size`
    зинда                               → {"id": …, "company": …, …}

Яъне ҳар мизоҷи аз схема ТАВЛИДШУДА маҳз дар ин ҷо мешикаст, ва ҳеҷ тест
инро намедид: ``test_openapi_schema.py`` ҷавоби зиндаро танҳо барои 13
сарҳади ``auth`` бо схема муқоиса мекунад.

*** ЧАРО ``@extend_schema(responses=…)`` КИФОЯ НАБУД ***

``AutoSchema._is_list_view()`` (drf-spectacular 0.28) қарорро аз рӯи НОМИ
амал мегирад:

    if hasattr(self.view, 'action'):
        return self.view.action == 'list'

``DefaultRouter`` бошад GET-и URL-и коллексияро ҲАМЕША ба амали ``list``
мебандад. Бинобар ин ҳеҷ ``responses=…`` инро тағйир дода наметавонист:
serializer ба ҳар ҳол «many» карда мешуд ва баъд ба конверти paginator
печонида мешуд.

*** ЧАРО НОМИ URL ИВАЗ НАШУД ***

Роҳи дигар ин буд, ки router партофта шавад ва ``settings/`` ошкоро ба
``retrieve`` баста шавад. Он гоҳ ``PATCH /settings/{id}/``-и мавҷуд нест
мешуд — тағйири шикананда барои мизоҷони кунунӣ, барои ислоҳи як сатри
ҳуҷҷат. Ин ҷо танҳо ТАВСИФ ислоҳ мешавад, на худи API.
"""

from __future__ import annotations

from drf_spectacular.openapi import AutoSchema


class SingletonAutoSchema(AutoSchema):
    """GET-и ин view объекти ягона медиҳад, гарчанде амал ``list`` ном дорад.

    Истифода:

        class MySettingsViewSet(...):
            schema = SingletonAutoSchema()
            pagination_class = None   # ҳамон ҳақиқат дар вақти иҷро
    """

    def _is_list_view(self, serializer=None) -> bool:  # type: ignore[override]
        return False
