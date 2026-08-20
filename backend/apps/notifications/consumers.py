"""WebSocket consumer for realtime notifications.

Authorization has THREE layers, not two:

1. **аутентификатсия** — пайвастагӣ бояд корбари воқеӣ дошта бошад
   (ws-ticket ё JWT; ниг. ``apps/authentication/channels_auth.py``);
2. **tenant** — корбар бояд узвияти ФАЪОЛи ҳамон ширкат дошта бошад, ва
   гурӯҳҳо танҳо ``user.<id>`` ва ``company.<id>``-и ҳамон ширкатанд, пас
   маълумоти байниширкатӣ ҳеҷ гоҳ пахш намешавад;
3. **иҷозат (RBAC)** — ҳар payload-и ДОМЕН пеш аз фиристодан бо иҷозати
   ҲАМИН пайвастагӣ санҷида мешавад (``_DOMAIN_PERMISSIONS``).

*** ЧАРО ҚАБАТИ 3 ЛОЗИМ ШУД (P0-и аудит) ***

Гурӯҳи ``company.<id>`` ба ҲАР узви фаъоли ширкат мерасад — новобаста аз
нақш. То ин ҷо ягона муҳофизат рӯйхати САФЕДи ҳар ``apps/*/events.py`` буд.
Барои ``notifications``/``portal``/``executive`` он кофӣ буд, зеро рӯйхати
онҳо танҳо идентификатор ва ҳолат дорад. Барои ``finance`` бошад рӯйхати
сафед худи МАБЛАҒҲОРО дар бар мегирад (``amount``, ``total_amount``,
``paid_amount``, ``eac``, ``vac``, ``cost_impact``) — яъне ҳеҷ ҷуброн набуд:
такрори ЗИНДА нишон дод, ки пудратчии бе ЯГОН иҷозати ``finance.*``
``total_amount`` ва ``outstanding_amount``-и ҳисобномаи бегонаро реалтайм
мегирифт. Ҳамин мушкил дар ``properties`` (нархи хона) ва ``workforce``
(номи корманд, ҳозирӣ) низ буд.

Ҷои дурусти санҷиш маҳз ҲАМИН ҶОст, на ``events.py``: ФИРИСТАНДА
намедонад, ки кӣ обуна аст, вале consumer гирандаи мушаххасро медонад.
Гурӯҳҳои алоҳида барои ҳар иҷозат роҳи дигар буд, вале он ҳар як
``group_send``-и домениро ба чанд гурӯҳ мешикаст ва ҳар ``events.py``-ро ба
донистани RBAC маҷбур мекард — қарордоди «транспорт аз домен ҷудо» вайрон
мешуд.

*** FAIL-CLOSED ***

Рӯйдоди дар ``_DOMAIN_PERMISSIONS` НАБУДА ПАРТОФТА мешавад (бо ``warning``).
Домени нав бе эълони иҷозат ҳеҷ гоҳ худ ба худ «оммавӣ» намешавад. То ин
хомӯшона чизе нашиканад, тести ``test_ws_permission_filter.py`` пурраи
фарогириро месанҷад: ҳар номи ``EVENTS``-и ҳар ``apps/*/events.py`` бояд
дар ин ҷадвал вуҷуд дошта бошад.

*** ҚАРЗИ ОШКОР: ДОИРАИ ЛОИҲА ДАР РЕАЛТАЙМ ***

Ин гейт масъалаи ИҶОЗАТро ҳал мекунад, на масъалаи ДОИРАро. Гурӯҳ то ҳол
``company.<id>`` аст ва ҳеҷ фарқияти лоиҳа/филиал надорад: муҳандисе, ки
``finance.view`` дорад, вале ``MembershipScope``-и ӯ танҳо як лоиҳаро дар
бар мегирад, то ҳол рӯйдоди молиявии ҳамаи лоиҳаҳоро мегирад. Дар REST ин
бо ``authz.accessible_project_ids`` маҳдуд аст, яъне реалтайм дар ин ҷиҳат
то ҳол аз REST ВАСЕЪТАР аст.

ЧАРО ҳозир ҳал нашуд: ҳалли дуруст гурӯҳи ``company.<id>.project.<id>``
(ё санҷиши scope дар лаҳзаи фиристодан) талаб мекунад ва он ҲАР 13
``apps/*/events.py``-ро ба фиристодани ``project_id``-и ҲАТМӢ маҷбур
мекунад — ҳол он ки як қатор рӯйдодҳо (``message.*``, ``automation.*``,
``approval.*``, ``unit.*``) умуман лоиҳа НАДОРАНД. Ҳалли нимкора («агар
``project_id`` бошад — филтр кун») хатарноктар аз набудани он мебуд: он
эҳсоси бардурӯғи бехатарӣ медод, дар ҳоле ки маҳз рӯйдодҳои бе
``project_id`` мегузаштанд. Бинобар ин ин ҷо ҚАСДАН нест ва ҳамчун қарз
сабт шудааст.

ЗАРАРИ БОҚИМОНДА маҳдуд аст: гиранда бояд ҳам узви ФАЪОЛи ҳамон ширкат
бошад, ҳам иҷозати ХОНДАНи ҳамон доменро дошта бошад — яъне касе, ки
ҳамон гуна маълумотро аллакай тавассути REST мебинад, танҳо на ҳатман
барои ҳамон лоиҳа.
"""

from __future__ import annotations

import logging
import time
from typing import Final

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

log = logging.getLogger("buildhub.events")


# =============================================================================
# Ҷадвали иҷозат: ПЕШВАНДи номи рӯйдод -> коди иҷозати ҲАДДИ АҚАЛ
# =============================================================================
#: Калид пешванди НУҚТАДОРи номи рӯйдод аст (``payload["event"]``), на номи
#: методи consumer: лифофаи ``inventory.event``-ро СЕ домен (``properties``,
#: ``crm``, ``reservations``) якҷоя истифода мебаранд ва иҷозати онҳо як хел
#: нест. Мутобиқат бо пешванди ДАРОЗТАРИН меравад.
#:
#: Код ҳамон кодест, ки API-и ҳамон домен барои ХОНДАН талаб мекунад — то
#: реалтайм ҳеҷ гоҳ аз REST васеътар набошад.
_DOMAIN_PERMISSIONS: Final[dict[str, str]] = {
    # --- молия: маблағ, буҷет, шартнома, ҳисобнома, пардохт --------------
    "finance.": "finance.view",
    # --- таъминот: ҷамъи PO/RFQ/пешниҳод --------------------------------
    "procurement.": "procurement.view",
    # --- анбор: мавҷудӣ, ҳаракат, инвентаризатсия -----------------------
    "warehouse.": "warehouse.view",
    # ``equipment`` реестри худро надорад — API-и он бо ``warehouse.*``
    # гейт мешавад (``apps/equipment/views*.py``), пас ҳамон код ин ҷо ҳам.
    "equipment.": "warehouse.view",
    # --- сохтмон: вазифа, ҳисоботи рӯзона, санҷиш, нуқсон ---------------
    "construction.": "construction.view",
    # --- кадрҳо: ном, ҳозирӣ, корвақт, сертификат (PII) ------------------
    # Дар REST хондани workforce ЯК код надорад: ҳозирӣ ва табели корӣ
    # кодҳои ТАНГТАРи худро доранд (``views_attendance.py``,
    # ``views_time.py``). Реалтайм бояд аз REST васеътар НАБОШАД, бинобар
    # ин ҳамон тақсимот ин ҷо низ такрор мешавад.
    "workforce.": "workforce.view",
    "workforce.attendance.": "workforce.view_attendance",
    "workforce.timesheet.": "workforce.view_timesheets",
    "workforce.overtime.": "workforce.view_timesheets",
    "workforce.leave.": "workforce.view_timesheets",
    # --- портали муштарӣ ------------------------------------------------
    "portal.": "customers.view",
    # --- роҳбарият ------------------------------------------------------
    "executive.": "executive.view",
    # ``project.health.changed`` аз ``apps/executive/events.py`` меояд, вале
    # пешванди дигар дорад — бинобар ин сатри ҶУДОГОНА.
    "project.health.": "executive.view",
    # --- делегатсияи тасдиқ (``apps/documents/events.py``) ---------------
    "approval.": "approval.inbox_view",
    # --- паём ва автоматизатсия (``apps/notifications/events.py``) -------
    "message.": "message.view",
    "automation.": "automation.view",
    # --- лифофаи ``inventory.event``: СЕ домени гуногун ------------------
    "unit.": "unit.view",
    "reservation.": "reservation.view",
    "crm.activity.": "crm_activity.view",
    "crm.note.": "crm_note.view",
    "crm.showing.": "crm_showing.view",
    "crm_unit_interest.": "crm_unit_interest.view",
}

#: Нишонаи «ҷадвал ин рӯйдодро намедонад» — аз ``None`` фарқ мекунад, зеро
#: ``None`` метавонист «иҷозат лозим нест» фаҳмида шавад.
UNKNOWN_EVENT: Final = object()

#: Иҷозатҳо дар пайвастагии ДАРОЗУМР кӯҳна мешаванд: агар админ ҳангоми
#: кушода будани socket ``finance.view``-ро гирад, socket набояд то reconnect
#: маблағ гирад. Аз нав хондан ТАНБАЛ аст — танҳо ҳангоми расидани рӯйдоди
#: домен ва танҳо агар аз хониши охирин зиёда аз ин муддат гузашта бошад.
PERMISSION_TTL_SECONDS: Final = 60.0


def required_permission(event_name: str):
    """Коди иҷозати лозимӣ барои ин ном, ё ``UNKNOWN_EVENT``.

    Мутобиқат бо пешванди ДАРОЗТАРИН: ``crm.activity.created`` бояд ба
    ``crm.activity.`` афтад, на ба ``crm.``.
    """
    parts = str(event_name or "").split(".")
    for size in range(len(parts), 0, -1):
        code = _DOMAIN_PERMISSIONS.get(".".join(parts[:size]) + ".")
        if code is not None:
            return code
    return UNKNOWN_EVENT


class NotificationConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        company_id = self.scope.get("company_id")
        if user is None or not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return
        permissions = await self._load_permissions(user, company_id) if company_id else None
        if permissions is None:
            await self.close(code=4403)
            return
        self.permissions: frozenset[str] = permissions
        self._permissions_at: float = time.monotonic()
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

    # -------------------------------------------------------------------
    # Огоҳиномаи ШАХСӢ — гурӯҳи ``user.<id>``, на ``company.<id>``
    # -------------------------------------------------------------------
    async def notify_message(self, event):
        """Гейти иҷозат ҚАСДАН НЕСТ.

        ``push_realtime_many`` ба ``user.<recipient_id>`` мефиристад ва худи
        рӯйхати гирандагонро сервиси домен бо ``permission_holder_ids``
        ҳисоб мекунад — яъне интихоб аллакай дар лаҳзаи СОХТАН иҷозатро ба
        инобат гирифтааст. Гузоштани гейти дуюм ин ҷо огоҳиномаи ба ХУДи
        корбар тааллуқдоштаро (масалан «дархости шумо тасдиқ шуд») мекушт.
        """
        await self.send_json({"type": "notification", "data": event["payload"]})

    # -------------------------------------------------------------------
    # Рӯйдодҳои ДОМЕН — ҳамаашон ба ``company.<id>`` мераванд, пас ҳамаашон
    # аз ҳамон гейти иҷозат мегузаранд.
    # -------------------------------------------------------------------
    async def inventory_event(self, event):
        # Хона/воҳид (``properties``) + CRM + бронь — се домен, як лифофа;
        # гейт бо номи рӯйдод аст, на бо лифофа.
        await self._send_domain("inventory", event)

    async def construction_event(self, event):
        await self._send_domain("construction", event)

    async def procurement_event(self, event):
        await self._send_domain("procurement", event)

    async def warehouse_event(self, event):
        await self._send_domain("warehouse", event)

    async def finance_event(self, event):
        # 【P0】Рӯйхати САФЕДи ``apps/finance/events.py`` МАБЛАҒро иҷозат
        # медиҳад (``amount``/``total_amount``/``eac``/``vac``), бинобар ин
        # он ҷуброни набудани гейт НАБУД. Гейт маҳз ин ҷост.
        await self._send_domain("finance", event)

    async def equipment_event(self, event):
        await self._send_domain("equipment", event)

    async def workforce_event(self, event):
        # Рӯйхати сафед ``display_name``/``worker_number``/``check_in`` дорад
        # — PII-и корманд; бе ``workforce.view`` намеравад.
        await self._send_domain("workforce", event)

    async def portal_event(self, event):
        await self._send_domain("portal", event)

    async def executive_event(self, event):
        await self._send_domain("executive", event)

    async def documents_event(self, event):
        # Phase 13: делегатсияи тасдиқ (сохта/бекор/қарори аз номи дигар).
        #
        # 【ЧАРО ИН МЕТОД ДЕР ИЛОВА ШУД】Он ҳангоми аудити Phase 14 ГУМ ёфт
        # шуд. Channels номи методро аз ``type`` ҳосил мекунад
        # (``type.replace(".", "_")``) ва набудани он ``ValueError`` мепартояд
        # — яъне ҳар делегатсия на танҳо намерасид, балки ПАЙВАСТАГИИ
        # WebSocket-и ҳамаи кушодаро мекушт.
        await self._send_domain("documents", event)

    async def messaging_event(self, event):
        await self._send_domain("messaging", event)

    # -------------------------------------------------------------------
    # Ҳастаи гейт
    # -------------------------------------------------------------------
    async def _send_domain(self, kind: str, event) -> None:
        payload = event.get("payload") or {}
        name = payload.get("event") if isinstance(payload, dict) else None
        code = required_permission(name)
        if code is UNKNOWN_EVENT:
            # FAIL-CLOSED. Ниг. docstring-и модул: домени нав бе эълони
            # иҷозат оммавӣ намешавад, вале хомӯш ҳам намемонад.
            log.warning(
                "ws_event_without_permission_mapping",
                extra={"ws_kind": kind, "ws_event": str(name)},
            )
            return
        if not await self._grants(code):
            log.debug(
                "ws_event_filtered_by_permission",
                extra={"ws_kind": kind, "ws_event": str(name), "ws_required": code},
            )
            return
        await self.send_json({"type": kind, "data": payload})

    async def _grants(self, code: str) -> bool:
        """Иҷозатро месанҷад ва дар ҳолати кӯҳна шудан аз нав мехонад."""
        if time.monotonic() - getattr(self, "_permissions_at", 0.0) >= PERMISSION_TTL_SECONDS:
            user = self.scope.get("user")
            company_id = self.scope.get("company_id")
            fresh = await self._load_permissions(user, company_id) if company_id else None
            if fresh is None:
                # Узвият бекор/боздошта шуд — socket дигар ҳақ надорад.
                await self.close(code=4403)
                return False
            self.permissions = fresh
            self._permissions_at = time.monotonic()
        return code in self.permissions

    @database_sync_to_async
    def _load_permissions(self, user, company_id) -> frozenset[str] | None:
        """Иҷозатҳои узвияти ФАЪОЛ, ё ``None`` агар узвият набошад.

        Узвият ва иҷозат ЯКҶОЯ хонда мешаванд: онҳо ҳамеша якҷоя лозиманд ва
        ду даъвати ҷудо ду роҳи ба ҳам мухолиф эҷод мекард.

        ``authz.permission_codes`` истифода мешавад, на пурсиши худӣ:
        миёнбури ``owner`` ва ғайрифаъол будани нақш маҳз он ҷо ҳал мешавад.
        """
        from apps.memberships.models import Membership
        from apps.permissions.services import authz

        membership = Membership.objects.filter(
            user=user, company_id=company_id, status=Membership.Status.ACTIVE
        ).first()
        if membership is None:
            return None
        return frozenset(authz.permission_codes(membership))
