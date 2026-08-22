from django.urls import path

from .views import AuditActionListView, AuditEventListView

urlpatterns = [
    # ТАРТИБ МУҲИМ АСТ: ``actions/`` пеш аз рӯйхат меояд, то роҳи собит бо
    # ягон намунаи умумӣ бархӯрд накунад ва оянда низ накунад.
    path("audit-events/actions/", AuditActionListView.as_view(), name="audit-action-list"),
    path("audit-events/", AuditEventListView.as_view(), name="audit-event-list"),
]
