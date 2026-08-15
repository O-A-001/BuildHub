from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    MarketingUnsubscribeView,
    NotificationChannelListView,
    NotificationPreferenceView,
    NotificationViewSet,
    WsTicketView,
)
from .views_bulk import MessageBulkExecuteView, MessageBulkPlanView

router = DefaultRouter()
router.register("notifications", NotificationViewSet, basename="notification")

urlpatterns = [
    path(
        "notification-preferences/",
        NotificationPreferenceView.as_view(),
        name="notification-preferences",
    ),
    # ТАРТИБ МУҲИМ: ҳамаи роҳҳои собит ҳатман ПЕШ аз `router.urls` меистанд.
    # `DefaultRouter` барои `retrieve` намунаи `notifications/<pk>/`-ро бо
    # `[^/.]+` месозад — яъне `notifications/unsubscribe/` ба он рост меомад ва
    # ба ҷои бекоркунӣ 404-и «огоҳинома ёфт нашуд» бармегашт.
    #
    # Ticket-и якдафъаинаи WS — то токен ба query string (ва log-и nginx) наравад.
    path(
        "notifications/ws-ticket/",
        WsTicketView.as_view(),
        name="notification-ws-ticket",
    ),
    # Сарҳади ОММАВӢ (бе auth) — ниг. docstring-и `MarketingUnsubscribeView`.
    path(
        "notifications/unsubscribe/",
        MarketingUnsubscribeView.as_view(),
        name="notification-unsubscribe",
    ),
    # Каталоги каналҳо — ҳамон қоидаи тартиб: бе ин сатр дар боло
    # `notifications/channels/` ба `retrieve` бо `pk="channels"` мерасид.
    #
    # `unread-count/` ва `read-all/` ин ҷо НЕСТАНД ва ин хато нест: онҳо
    # `@action(detail=False)`-и худи viewset-анд ва `SimpleRouter` роҳҳои
    # рӯйхатро ПЕШ аз роҳи `retrieve` месозад — ҳамон тартибе, ки
    # `apps/portal` аллакай ба он такя мекунад.
    path(
        "notifications/channels/",
        NotificationChannelListView.as_view(),
        name="notification-channels",
    ),
    # --- Фиристодани ОММАВӢ (Phase 16) ---------------------------------------
    #
    # 【ЧАРО ПРЕФИКСИ ``messages/``, НА ``notifications/``】
    # ``notifications/`` захираи корбар аст: ҳамаи роҳҳои он «огоҳиномаҳои
    # ХУДИ ман»-ро мегардонанд ва бо ``recipient=request.user`` баста шудаанд.
    # Партия объекти ТАМОМАН дигар аст (амали маркетолог бар рӯи ҳазор гиранда)
    # ва иҷозати худро дорад — ``message.send_bulk`` дар баробари
    # ``notification.view``. Гузоштани он дар ҳамон префикс хонандаро водор
    # мекард фикр кунад, ки ин ду як захираанд.
    #
    # Ҳарду роҳ ПЕШ аз ``router.urls`` меистанд — ҳамон қоидаи тартиби боло.
    path(
        "messages/bulk/plan/",
        MessageBulkPlanView.as_view(),
        name="message-bulk-plan",
    ),
    path(
        "messages/bulk/execute/",
        MessageBulkExecuteView.as_view(),
        name="message-bulk-execute",
    ),
    *router.urls,
]
