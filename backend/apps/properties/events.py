"""Realtime inventory events, broadcast to a company's WebSocket group.

Best-effort: a missing/unavailable channel layer never breaks the request. The
consumer forwards these to connected dashboards so chessboards/lists update live.
"""

from __future__ import annotations

import logging

log = logging.getLogger("buildhub.events")


def broadcast_inventory(company_id, event: str, payload: dict | None = None) -> None:
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            f"company.{company_id}",
            {"type": "inventory.event", "payload": {"event": event, **(payload or {})}},
        )
    except Exception:  # pragma: no cover - realtime is best effort
        log.debug("inventory_broadcast_failed", extra={"event": "inventory_broadcast_failed"})
