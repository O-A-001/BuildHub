"""Task-ҳои Celery-и app-и audit.

``Celery.autodiscover_tasks()`` танҳо модули ``tasks`` -и ҳар app-ро import
мекунад. Task-и воқеӣ дар ``apps.audit.retention`` зиндагӣ мекунад (то мантиқи
сиёсати нигоҳдорӣ ҷудо бошад), бинобар ин ин ҷо онро танҳо дубора содир
мекунем, то бо номи ``apps.audit.retention.cleanup_audit_events`` сабти ном
шавад ва Celery Beat онро ёбад.
"""

from __future__ import annotations

from .retention import cleanup_audit_events

__all__ = ["cleanup_audit_events"]
