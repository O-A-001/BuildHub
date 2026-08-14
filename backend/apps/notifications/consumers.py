"""WebSocket consumer for realtime notifications.

Authorization: the connection must be authenticated (JWT via query string) AND
carry a company context matching an active membership. Groups are per-user and
tenant-scoped so no cross-tenant data can be pushed.
"""

from __future__ import annotations

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer


class NotificationConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        company_id = self.scope.get("company_id")
        if user is None or not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return
        if not company_id or not await self._has_active_membership(user, company_id):
            await self.close(code=4403)
            return
        self.user_group = f"user.{user.id}"
        self.company_group = f"company.{company_id}"
        await self.channel_layer.group_add(self.user_group, self.channel_name)
        await self.channel_layer.group_add(self.company_group, self.channel_name)
        await self.accept()
        await self.send_json({"type": "connection.ready"})

    async def disconnect(self, code):
        for group in (getattr(self, "user_group", None), getattr(self, "company_group", None)):
            if group:
                await self.channel_layer.group_discard(group, self.channel_name)

    async def receive_json(self, content, **kwargs):
        if content.get("type") == "ping":
            await self.send_json({"type": "pong"})

    async def notify_message(self, event):
        await self.send_json({"type": "notification", "data": event["payload"]})

    async def inventory_event(self, event):
        # Company-scoped inventory change (unit created / status / price / bulk /
        # import) so open dashboards can refresh live.
        await self.send_json({"type": "inventory", "data": event["payload"]})

    async def construction_event(self, event):
        # Company-scoped construction change (task / daily report / progress /
        # inspection / defect / document / milestone). Ҳамон канали
        # `company.<id>` — гурӯҳи нав лозим нест, бинобар ин изолятсияи
        # tenant ҳамон аст, ки барои inventory аллакай санҷида шудааст.
        await self.send_json({"type": "construction", "data": event["payload"]})

    async def procurement_event(self, event):
        # Phase 6 (§18.7): PR/RFQ/quotation/PO/delivery. Ҳамон канали
        # `company.<id>` бо ҳамон изолятсияи tenant.
        await self.send_json({"type": "procurement", "data": event["payload"]})

    async def warehouse_event(self, event):
        # Phase 6 (§18.7): GRN/stock/issue/transfer/count.
        await self.send_json({"type": "warehouse", "data": event["payload"]})

    async def finance_event(self, event):
        # Phase 7 (7.9): буҷет/шартнома/ҳисобнома/пардохт/фармоиши тағйирот ва
        # огоҳиҳои пешбинӣ. Ҳамон канали `company.<id>` бо ҳамон изолятсияи
        # tenant; payload дар `apps/finance/events.py` бо рӯйхати САФЕД филтр
        # мешавад — матни озод ҳеҷ гоҳ ба гурӯҳи ширкат намеравад.
        await self.send_json({"type": "finance", "data": event["payload"]})

    async def equipment_event(self, event):
        # Phase 6 (§18.7): assignment/downtime/maintenance.
        await self.send_json({"type": "equipment", "data": event["payload"]})

    async def workforce_event(self, event):
        # Phase 8 (8.9): таъинот/ҳозирӣ/корвақт/рухсатӣ/сертификат. Ҳамон канали
        # `company.<id>` бо ҳамон изолятсияи tenant; payload дар
        # `apps/workforce/events.py` бо рӯйхати САФЕД филтр мешавад — PII
        # (телефон, email, рақами сертификат) ҳеҷ гоҳ ба гурӯҳи ширкат намеравад.
        await self.send_json({"type": "workforce", "data": event["payload"]})

    async def portal_event(self, event):
        # Phase 9 (§60): шартнома/қист/пардохт/ҳуҷҷат/пешрафт/дархост/супоридан
        # ва кафолати муштарӣ. Ҳамон канали `company.<id>` бо ҳамон изолятсияи
        # tenant; payload дар `apps/portal/events.py` бо рӯйхати САФЕДи
        # ТАНГТАРИН филтр мешавад — на PII ва на МАБЛАҒ ҳеҷ гоҳ ба гурӯҳи
        # ширкат намеравад.
        await self.send_json({"type": "portal", "data": event["payload"]})

    async def executive_event(self, event):
        # Phase 10: огоҳӣ/хатари роҳбарият ва тағйири «саломатии лоиҳа». Ҳамон
        # канали `company.<id>` бо ҳамон изолятсияи tenant. Payload дар
        # `apps/executive/events.py` бо рӯйхати САФЕДи ТАНГТАРИН филтр мешавад:
        # WebSocket иҷозати `executive.view_financial`-ро санҷида наметавонад,
        # бинобар ин на маблағ, на қимати KPI ва на матни озод ҳеҷ гоҳ ба
        # гурӯҳи ширкат намеравад — рӯйдод сигнали «аз нав хон» аст.
        await self.send_json({"type": "executive", "data": event["payload"]})

    async def documents_event(self, event):
        # Phase 13: делегатсияи тасдиқ (сохта/бекор/қарори аз номи дигар).
        #
        # 【ЧАРО ИН МЕТОД ДЕР ИЛОВА ШУД】Он ҳангоми аудити Phase 14 ГУМ ёфт
        # шуд. `apps/documents/events.py` лифофаи `documents.event`-ро эълон
        # мекунад ва `broadcast_documents` аз рӯзи W1-A аз коди ВОҚЕӢ даъват
        # мешавад, вале consumer методи мувофиқро надошт. Channels номи методро
        # аз `type` ҳосил мекунад (`type.replace(".", "_")`) ва набудани он
        # `ValueError` мепартояд — яъне ҳар делегатсия на танҳо намерасид,
        # балки ПАЙВАСТАГИИ WebSocket-и ҳамаи кушодаро мекушт ва бо он
        # огоҳиномаҳои ҳамаи доменҳои дигар низ мемурданд.
        await self.send_json({"type": "documents", "data": event["payload"]})

    async def messaging_event(self, event):
        # Phase 14: ҳолати паёми БЕРУНшаванда ва автоматизатсия. Ҳамон канали
        # `company.<id>` бо ҳамон изолятсияи tenant.
        #
        # Payload дар `apps/notifications/events.py` бо рӯйхати САФЕДи
        # ТАНГТАРИНИ лоиҳа филтр мешавад: гурӯҳи ширкат ба ҲАР корманд
        # мерасад, аз ҷумла ба онҳое, ки `message.view` надоранд — бинобар ин
        # на матн, на мавзӯъ ва на суроғаи гиранда ҳеҷ гоҳ ба ин ҷо намеояд.
        # Рӯйдод сигнали «ҳолат иваз шуд» аст, на нусхаи паём.
        await self.send_json({"type": "messaging", "data": event["payload"]})

    @database_sync_to_async
    def _has_active_membership(self, user, company_id) -> bool:
        from apps.memberships.models import Membership

        return Membership.objects.filter(
            user=user, company_id=company_id, status=Membership.Status.ACTIVE
        ).exists()
