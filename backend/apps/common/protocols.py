"""Қарордодҳои ``typing.Protocol`` барои mixin-ҳои DRF.

Mixin-ҳои ин лоиҳа мустақиман аз ``GenericAPIView`` мерос намегиранд — онҳо
ҳамеша дар якҷоягӣ бо viewset-и воқеӣ истифода мешаванд
(``class UnitViewSet(InventoryViewSetMixin, viewsets.ModelViewSet)``). Барои
type checker ин маънои онро дошт, ки ``self.request``, ``self.get_object()``,
``self.get_serializer()`` ва ғайра умуман номаълуманд.

Ҳалли дуруст — қарордоди ҳадди ақалро ҳамчун ``Protocol`` эълон кардан ва
mixin-ро ТАНҲО ҳангоми санҷиши навъҳо (``TYPE_CHECKING``) ба он бастан. Дар
runtime синфи асосии mixin ``object`` мемонад, бинобар ин MRO-и viewset-ҳо ва
рафтори ``super()`` тамоман тағйир намеёбад.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Protocol

if TYPE_CHECKING:
    from rest_framework.serializers import BaseSerializer

    from .models import TenantQuerySet


class GenericViewProtocol(Protocol):
    """Ҳадди ақали қарордоди ``GenericAPIView`` + ``ViewSetMixin``.

    Танҳо он аъзоён эълон мешаванд, ки mixin-ҳо воқеан истифода мебаранд.
    Навъҳо бо stub-и DRF мувофиқанд, то дар viewset-и ниҳоӣ (ки ҳам ин
    protocol ва ҳам ``ModelViewSet``-ро мерос мегирад) бархӯрди эъломияҳо
    ба вуҷуд наояд.
    """

    #: ``Any`` аст, зеро middleware-и tenant ба дархост ``company``,
    #: ``membership`` ва ``branch``-ро илова мекунад, вале stub-и DRF
    #: ``Request``-ро бе ин майдонҳо эълон мекунад.
    request: Any
    #: Дар stub-и DRF навъи он ``QuerySet | Manager | None`` аст; такрори он
    #: дар protocol бархӯрди эъломияҳо медиҳад (майдон invariant аст).
    queryset: Any
    action: str
    kwargs: dict[str, Any]

    def get_queryset(self) -> TenantQuerySet:
        """Queryset-и viewset (дар лоиҳа ҳамеша tenant-aware аст)."""
        raise AssertionError("protocol-и танҳо барои type checker")

    def get_object(self) -> Any:
        """Объекти ҷорӣ бо назардошти scoping ва 404-и cross-tenant."""
        raise AssertionError("protocol-и танҳо барои type checker")

    def get_serializer(self, *args: Any, **kwargs: Any) -> BaseSerializer[Any]:
        """Serializer-и амали ҷорӣ."""
        raise AssertionError("protocol-и танҳо барои type checker")

    def get_serializer_class(self) -> type[BaseSerializer[Any]]:
        """Синфи serializer-и амали ҷорӣ."""
        raise AssertionError("protocol-и танҳо барои type checker")

    def get_serializer_context(self) -> dict[str, Any]:
        """Контексте, ки ба serializer дода мешавад."""
        raise AssertionError("protocol-и танҳо барои type checker")

    def get_success_headers(self, data: Any) -> dict[str, str]:
        """Header-ҳои ҷавоби 201 (``Location``)."""
        raise AssertionError("protocol-и танҳо барои type checker")
