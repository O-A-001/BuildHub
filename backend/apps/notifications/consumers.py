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

*** ҚАБАТИ 4: ДОИРАИ ЛОИҲА (P1-и аудит) ***

Гейти иҷозат ба саволи «оё ӯ ин ДОМЕНро мехонад» ҷавоб медиҳад, вале на ба
саволи «оё ӯ ин ЛОИҲАро мебинад». Дар REST ҷавоби дуюмро
``ProjectScopedViewSetMixin`` + ``authz.project_scope_ids`` медиҳанд, ва
такрори ЗИНДА нишон дод, ки реалтайм аз REST ВАСЕЪТАР буд::

    GET /api/v1/units/<воҳиди лоиҳаи бегона>/   (узви маҳдуд) -> 404
    ws://…/ws/notifications/?ticket=…           (ҳамон узв)
    → {"type":"inventory","data":{"unit_id":"…","current_price":"424242.00",
       "event":"unit.price_changed"}}

Яъне REST мебаст, WS мекушод — ва НАРХ мефиристод.

*** ЧАРО САНҶИШ ИН ҶОСТ, НА ДАР ГУРӮҲИ ``company.<id>.project.<id>`` ***

Гурӯҳи алоҳида барои ҳар лоиҳа ҳар 13 ``apps/*/events.py``-ро ба
``project_id``-и ҲАТМӢ маҷбур мекард, дар ҳоле ки як қатор доменҳо
(``message.*``, ``automation.*``, ``approval.*``, ``portal.*``,
``reservation.*``, ``crm.*``) дар REST ҳам БЕ доираи лоиҳаанд. Ин ҷо бошад
гиранда МАЪЛУМ аст ва доираи ӯ аллакай хонда шудааст — ҳамон ҷое, ки гейти
иҷозат кор мекунад. Транспорт аз домен ҷудо мемонад.

*** ЧАРО ЯК ҶАДВАЛИ ДИГАР, НА «агар ``project_id`` бошад — филтр кун» ***

«Агар бошад» ҳалли нимкора ва хатарнок аст: маҳз рӯйдоди БЕ ``project_id``
мегузашт ва эҳсоси бардурӯғи бехатарӣ медод. Ба ҷои он ``_DOMAIN_SCOPE``
барои ҲАР пешванди ``_DOMAIN_PERMISSIONS`` ошкоро эълон мекунад, ки домен
дар REST ба лоиҳа бурида мешавад ё не. Ҳарду ҷадвал бояд ЯК маҷмӯи калид
дошта бошанд — ``test_ws_permission_filter.py`` инро месанҷад, пас домени
нав ҳеҷ гоҳ бе қарори ошкор намемонад.

*** FAIL-CLOSED ***

Агар домен ``PROJECT_SCOPED`` эълон шуда бошад, вале payload ``project_id``
надошта бошад, рӯйдод ба гирандаи МАҲДУД намеравад ва ``log.warning``
мемонад. Ин ҳозир як домени ВОҚЕИРО дар бар мегирад: ``unit.*``
(``apps/properties/views.py::_broadcast`` танҳо ``unit_id``/``building_id``
мефиристад). То он ҷо ``project_id`` илова нашавад, узви ба як лоиҳа
маҳдуд рӯйдоди воҳидҳоро НАМЕГИРАД — ин самти БЕХАТАР аст ва дар лог
намоён мемонад, на хомӯш.

Барои гирандаи БЕмаҳдудият (``project_scope_ids`` -> ``None``: соҳиб,
``project.view_all``, ``executive.view_company``) ҳеҷ чиз тағйир намеёбад —
филтр кардани чизе, ки маҳдудият надорад, маъно надорад.

*** ЧАРО ``project_scope_ids``, НА ``accessible_project_ids`` ***

``accessible_project_ids`` дарвозаи МОДУЛИ ``executive``-ро дар бар мегирад
ва барои узви бе ``executive.view`` ``PermissionDenied`` мепартояд. Дар
socket ин ҳар рӯйдоди молиявиро ба истисно мебурд. Домени умумӣ ҳамон
``project_scope_ids``-ро истифода мебарад, ки REST-и молия/харид/анбор
истифода мебарад — реалтайм ва REST як манбаъ доранд.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Final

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


# =============================================================================
# Ҷадвали ДОИРА: ҳамон пешвандҳо -> оё домен дар REST ба лоиҳа бурида мешавад?
# =============================================================================
#: Домен дар REST бо ``ProjectScopedViewSetMixin``/``project_scope_ids`` бурида
#: мешавад — рӯйдод бояд ``project_id`` дошта бошад ва он бояд ба доираи
#: гиранда дохил шавад. Набудани ``project_id`` = партофтан (fail-closed).
PROJECT_SCOPED: Final = "project"

#: Домен дар REST доираи лоиҳа НАДОРАД — рӯйдод ба ҳар доранда мерасад.
#: Ҳар банд дар ҷадвал бо САБАБ шарҳ дода мешавад, вагарна «умумиширкатӣ»
#: ба гурезгоҳи бепарвоӣ табдил меёбад.
COMPANY_WIDE: Final = "company"

#: Калидҳо бояд АЙНАН ҳамони ``_DOMAIN_PERMISSIONS`` бошанд — ду ҷадвал як
#: харитаи пешванд доранд ва тести фарогирӣ баробарии маҷмӯи калидҳоро талаб
#: мекунад. Ҳар қиммат ба саволи «REST ин доменро ба лоиҳа мебурад?» ҷавоб
#: медиҳад — на ба саволи «payload ``project_id`` дорад?».
_DOMAIN_SCOPE: Final[dict[str, str]] = {
    # --- дар REST ба лоиҳа бурида мешаванд ------------------------------
    # ``finance/views_*.py``: ``project_id``/``invoice__project_id``/…
    "finance.": PROJECT_SCOPED,
    # ``procurement/views_orders.py``, ``views_requests.py``
    "procurement.": PROJECT_SCOPED,
    # ``warehouse/views_stock.py``, ``views_issues.py``, ``views_receiving.py``
    "warehouse.": PROJECT_SCOPED,
    # ``equipment/views.py`` -> ``warehouse__project_id``
    "equipment.": PROJECT_SCOPED,
    # ``construction/views_*.py`` -> ``project_id``
    "construction.": PROJECT_SCOPED,
    # ``workforce/views_*.py`` -> ``project_id``
    "workforce.": PROJECT_SCOPED,
    "workforce.attendance.": PROJECT_SCOPED,
    "workforce.timesheet.": PROJECT_SCOPED,
    "workforce.overtime.": PROJECT_SCOPED,
    "workforce.leave.": PROJECT_SCOPED,
    # Марказ бо ``accessible_project_ids`` бурида мешавад.
    "executive.": PROJECT_SCOPED,
    "project.health.": PROJECT_SCOPED,
    # ``properties/views.py::UnitViewSet`` -> ``building__project_id``.
    # ⚠️ ``_broadcast`` он ҷо ``project_id`` НАМЕФИРИСТАД (танҳо ``unit_id``
    # ва ``building_id``) — яъне барои гирандаи МАҲДУД ин рӯйдодҳо ҳозир
    # fail-closed партофта мешаванд ва дар лог менишинанд. Ин ҚАСДАН аст:
    # эълони «умумиширкатӣ» маҳз ҳамон лики зиндаро дубора мекушод.
    "unit.": PROJECT_SCOPED,
    # --- дар REST доираи лоиҳа НАДОРАНД ---------------------------------
    # Портали муштарӣ: ``portal/views_staff_*.py`` ҳамагӣ
    # ``InventoryViewSetMixin``-анд ва бо ``customers.view`` гейт мешаванд;
    # муштарӣ ба ШИРКАТ тааллуқ дорад, на ба лоиҳа.
    "portal.": COMPANY_WIDE,
    # Делегатсияи тасдиқ байни ДУ ОДАМ дар доираи ширкат баста мешавад
    # (``apps/documents``) — ҷадвали делегатсия майдони лоиҳа надорад.
    "approval.": COMPANY_WIDE,
    # ``message.*`` паёми ба ШАХС фиристодашуда аст (SMS/email/push);
    # интихоби гиранда дар лаҳзаи сохтан анҷом мешавад ва payload
    # идентификатори паём аст, на маълумоти лоиҳа.
    "message.": COMPANY_WIDE,
    # Қоидаи автоматизатсия танзими САТҲИ ШИРКАТ аст.
    "automation.": COMPANY_WIDE,
    # Бронь ва CRM: ``apps/reservations`` ва ``apps/crm`` дар REST ҳеҷ
    # ``project_scope_field`` надоранд — воситаи фурӯш умумиширкатист.
    "reservation.": COMPANY_WIDE,
    "crm.activity.": COMPANY_WIDE,
    "crm.note.": COMPANY_WIDE,
    "crm.showing.": COMPANY_WIDE,
    "crm_unit_interest.": COMPANY_WIDE,
}


def _longest_prefix(table: dict[str, Any], event_name: str) -> Any:
    """Қиммати пешванди ДАРОЗТАРИН, ё ``UNKNOWN_EVENT``.

    Ҳарду ҷадвал айнан як тарзи мутобиқат доранд — вагарна
    ``crm.activity.created`` дар яке ба ``crm.activity.`` ва дар дигаре ба
    ``crm.`` меафтод ва ду қабат дар бораи ЯК рӯйдод ду фикри гуногун
    медоштанд.
    """
    parts = str(event_name or "").split(".")
    for size in range(len(parts), 0, -1):
        value = table.get(".".join(parts[:size]) + ".")
        if value is not None:
            return value
    return UNKNOWN_EVENT


def scope_policy(event_name: str):
    """``PROJECT_SCOPED``/``COMPANY_WIDE``, ё ``UNKNOWN_EVENT``."""
    return _longest_prefix(_DOMAIN_SCOPE, event_name)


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
    return _longest_prefix(_DOMAIN_PERMISSIONS, event_name)


class NotificationConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        user = self.scope.get("user")
        company_id = self.scope.get("company_id")
        if user is None or not getattr(user, "is_authenticated", False):
            await self.close(code=4401)
            return
        grants = await self._load_grants(user, company_id) if company_id else None
        if grants is None:
            await self.close(code=4403)
            return
        self.permissions: frozenset[str] = grants[0]
        #: ``None`` = БЕ маҳдудияти лоиҳа; ``tuple`` = МАҲЗ ҳамин лоиҳаҳо
        #: (``()`` = ҳеҷ як). Ҳамон қарордоди ``authz.project_scope_ids`` —
        #: ``None`` ва ``()`` ин ҷо ҳам ҳеҷ гоҳ як хел коркард намешаванд.
        self.project_scope: tuple[Any, ...] | None = grants[1]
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
        # `name` метавонад `None` ё рақам бошад (payload аз шабака меояд).
        # `str()` онро ба ҳамон роҳи FAIL-CLOSED мебарад: ном мувофиқат
        # намекунад → `UNKNOWN_EVENT` → рӯйдод НАМЕРАСАД.
        code = required_permission(str(name) if name is not None else "")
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
        if not self._in_project_scope(kind, name, payload):
            return
        await self.send_json({"type": kind, "data": payload})

    def _in_project_scope(self, kind: str, name: Any, payload: dict) -> bool:
        """Қабати 4: оё ин рӯйдод ба доираи ЛОИҲАИ ҳамин пайвастагӣ дохил аст?

        ``self.project_scope`` ПАС аз ``_grants`` хонда мешавад — маҳз он ҷо
        TTL онро (якҷоя бо иҷозат) нав мекунад, пас ин ҷо ҳамеша ҳамон
        доираи тоза аст.
        """
        # Ном ``project_scope`` аст, на ``scope``: ``self.scope`` дар Channels
        # ҳамеша scope-и ASGI мебошад ва ду мафҳум набояд омехта шаванд.
        project_scope = getattr(self, "project_scope", ())
        if project_scope is None:
            # Бе маҳдудият (соҳиб, ``project.view_all``,
            # ``executive.view_company``) — филтр кардан маъно надорад.
            return True
        policy = scope_policy(name)
        if policy is COMPANY_WIDE:
            return True
        if policy is UNKNOWN_EVENT:
            # Ба ин ҷо расидан маънои дрейфи ду ҷадвалро дорад (гейти иҷозат
            # рӯйдоди ношиносро аллакай мепартояд). FAIL-CLOSED.
            log.warning(
                "ws_event_without_scope_mapping",
                extra={"ws_kind": kind, "ws_event": str(name)},
            )
            return False
        project_id = payload.get("project_id")
        if not project_id:
            # Домени ба лоиҳа бурдашаванда БЕ ``project_id`` — партофта
            # мешавад ва НАМОЁН мемонад (ҳозир ин ``unit.*`` аст).
            log.warning(
                "ws_project_scoped_event_without_project_id",
                extra={"ws_kind": kind, "ws_event": str(name)},
            )
            return False
        if not self._scope_contains(project_scope, project_id):
            log.debug(
                "ws_event_filtered_by_project_scope",
                extra={"ws_kind": kind, "ws_event": str(name), "ws_project": str(project_id)},
            )
            return False
        return True

    @staticmethod
    def _scope_contains(scope, project_id) -> bool:
        """``authz.scope_contains`` — муқоисаи ``str``-ӣ аз нав НАВИШТА
        намешавад (``UUID`` аз база ва сатр аз payload)."""
        from apps.permissions.services import authz

        return authz.scope_contains(scope, project_id)

    async def _grants(self, code: str) -> bool:
        """Иҷозатро месанҷад ва дар ҳолати кӯҳна шудан аз нав мехонад."""
        if time.monotonic() - getattr(self, "_permissions_at", 0.0) >= PERMISSION_TTL_SECONDS:
            user = self.scope.get("user")
            company_id = self.scope.get("company_id")
            fresh = await self._load_grants(user, company_id) if company_id else None
            if fresh is None:
                # Узвият бекор/боздошта шуд — socket дигар ҳақ надорад.
                await self.close(code=4403)
                return False
            # Доира ҳамроҳи иҷозат нав мешавад: таъиноти лоиҳа
            # (``ConstructionRoleAssignment``) низ дар пайвастагии дарозумр
            # кӯҳна мешавад ва ду TTL-и ҷудо ду ҳақиқат месохт.
            self.permissions, self.project_scope = fresh
            self._permissions_at = time.monotonic()
        return code in self.permissions

    @database_sync_to_async
    def _load_grants(self, user, company_id):
        """``(иҷозатҳо, доираи лоиҳа)`` ё ``None`` агар узвияти фаъол набошад.

        Ҳар СЕ чиз (узвият, иҷозат, доира) ЯКҶОЯ хонда мешаванд: онҳо ҳамеша
        якҷоя лозиманд ва даъватҳои ҷудо се ҳақиқати ба ҳам мухолиф эҷод
        мекарданд (масалан иҷозати нав бо доираи кӯҳна).

        ``authz.permission_codes`` ва ``authz.project_scope_ids`` истифода
        мешаванд, на пурсиши худӣ: миёнбури ``owner``, ғайрифаъол будани нақш
        ва фарқи ``None``/``()`` маҳз он ҷо ҳал мешаванд.
        """
        from apps.memberships.models import Membership
        from apps.permissions.services import authz

        membership = Membership.objects.filter(
            user=user, company_id=company_id, status=Membership.Status.ACTIVE
        ).first()
        if membership is None:
            return None
        # ``project_scope_ids``, НЕ ``accessible_project_ids``: дуюмӣ дарвозаи
        # модули ``executive``-ро дар бар мегирад ва барои узви бе
        # ``executive.view`` истисно мепартояд — ниг. docstring-и модул.
        return frozenset(authz.permission_codes(membership)), authz.project_scope_ids(membership)
