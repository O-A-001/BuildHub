"""Филтрҳои феҳристи огоҳинома (Phase 14, §W1-C).

*** ЧАРО ИН ФАЙЛ УМУМАН ПАЙДО ШУД ***

``NotificationViewSet`` то ин мавҷ на ``filterset_fields`` дошт ва на
``filterset_class``. Яъне ``?status=unread`` ба ҳеҷ куҷо намерасид: DRF
параметри ба ҳеҷ backend тааллуқнадоштаро хомӯшона мепартояд ва рӯйхати
ПУРРАРО бармегардонад.

Зарари воқеӣ на «як филтри кор накарда», балки РАҚАМИ ҷавоб буд. Пагинатсия
``count``-ро аз ҳамон queryset-и филтрнашуда мегирад, ва зангӯлаи UI маҳз
``count``-ро мехонад — корбар «12 нохонда»-ро медид, дар ҳоле ки ду сатр
нохонда буд. Ин ҳамон синфи хатоест, ки Phase 12 дар сарҳади берунӣ
(``ExtApiViewSet``) ва Phase 13 дар феҳристи ҳуҷҷат
(``_validate_registry_filters``) баст: ҷавоби 200-и БОВАРИБАХШ, ки маълумоти
нодуруст мебарад, аз хатои ошкор хатарноктар аст.

*** ЧАРО ``status`` ``ChoiceFilter``-и ОШКОР АСТ ***

Ҳамон қарори ``apps/integrations/filters_ext.py``: ``?status=unred`` бо
``CharFilter`` ба ``WHERE status = 'unred'`` табдил меёфт ва рӯйхати ХОЛӢ
медод — корбар онро «огоҳинома нест» мехонад ва ҷустуҷӯро бас мекунад. Бо
``ChoiceFilter`` ҳамон дархост ``400 validation_error`` бо номи майдон
мегирад.

Эълони ошкор ҲАТМИСТ, гарчанде ``filterset_fields = ["status"]``-и оддӣ низ
имрӯз ``ChoiceFilter`` месохт: ``django_filters`` барои майдони дорои
``choices`` худаш ҳаминро интихоб мекунад. Вале он гоҳ рафтори марказии
сарҳад ба ҷузъиёти дохилии китобхонаи тарафи сеюм такя мекард — ва рӯзе, ки
касе ``choices``-ро аз модел мебардорад ё китобхона қоидаи худро иваз
мекунад, филтр бесадо ба ``CharFilter`` бармегашт. Эълон онро қулф мекунад.

*** ЧАРО ``type`` РӮЙХАТИ САФЕД НАДОРАД ***

Барои ``type`` реестри пӯшида умуман ВУҶУД НАДОРАД. Коди он аз даҳҳо домен
меояд (``crm_import.completed``, ``showing.created``,
``integration.webhook_disabled``, ``unit_import.completed``…) ва ҳар апп
метавонад коди нави худро бе ҳеҷ сабти марказӣ эълон кунад. Рӯйхати сафед
маънои онро дошт, ки домени нав дар рӯзи аввали худ ``400`` мегирад —
дарвозаи fail-closed дар ҷои НОДУРУСТ.

Ин маҳз ҳамон асимметрияи Phase 13 аст: он ҷо ``kind`` реестри расмӣ дошт ва
коди ношинос ``422`` мегирифт, ``module`` бошад рӯйхати собит дошт. Ин ҷо
чунин манбаи ҳақиқат нест.

Фарқи ҲАЛКУНАНДА бо ``status``: хатои имло дар ``status`` ҲАМАИ сатрҳоро
бармегардонд — ҷавоби ДУРӮҒ. Хатои имло дар ``type`` ҳеҷ сатр намедиҳад —
ҷавоби РОСТ: чунин навъи огоҳинома дар ҳақиқат вуҷуд надорад.

*** ЧАРО ``ordering`` ИН ҶОСТ, НА ``OrderingFilter``-и DRF ***

``rest_framework.filters.OrderingFilter`` номи ношиносро ХОМӮШОНА мепартояд
ва ба тартиби пешфарз бармегардад — ҳамон доми хомӯш, танҳо як зина камзарар.
``OrderingFilter``-и ``django_filters`` зерсинфи ``ChoiceFilter`` аст,
бинобар ин ``?ordering=nope`` низ ``400`` мегирад. Дар натиҷа тамоми сарҳад
ЯК қоида дорад: «қимати нодуруст хомӯшона рад намешавад».
"""

from __future__ import annotations

from django_filters import rest_framework as filters

from .models import Notification

__all__ = ["NotificationFilterSet"]


class NotificationFilterSet(filters.FilterSet):
    """``?status=``, ``?type=``, ``?ordering=`` барои ``GET /notifications/``."""

    status = filters.ChoiceFilter(choices=Notification.Status.choices)
    #: Мутобиқати ПУРРА, на ``icontains``: ``type`` коди мошинист
    #: (``membership.invited``), на матни хондашаванда. ``icontains`` ба
    #: ``crm_contact.merged`` ҳангоми ҷустуҷӯи ``contact.merged`` низ мерасид
    #: ва рӯйхати «наздик, вале нодуруст» медод.
    type = filters.CharFilter(lookup_expr="exact")
    #: Танҳо ``created_at`` — ҳамон қарордоди ``PortalNotificationViewSet``.
    #: Тартиб аз рӯи ``status`` маъно надорад (ду қимат), аз рӯи ``title`` бошад
    #: индекс надорад ва дар ҷадвали зудрӯянда скани пурра медод.
    ordering = filters.OrderingFilter(fields=(("created_at", "created_at"),))

    class Meta:
        model = Notification
        #: Ҳама филтрҳо дар боло ОШКОРО эълон шудаанд — ниг. docstring-и модул.
        fields: list[str] = []
