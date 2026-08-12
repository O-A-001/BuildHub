"""Роҳҳои бақайдгирӣ (Phase 11.2).

Ҳамаи роҳҳо СОБИТанд ва ҳеҷ router нест — префикси ``signup/`` дар
``apps/common/api/urls_v1.py`` гузошта мешавад (ҳамон қарордоди Phase 5–10).
Роҳи решагӣ (``""``) охирин НЕСТ — он бо роҳҳои зерин бархӯрд надорад, зеро
ҳарду роҳи дигар сегменти иловагӣ доранд.
"""

from django.urls import path

from .views_signup import ResendVerificationView, SignupView, VerifyEmailView

urlpatterns = [
    path("", SignupView.as_view(), name="saas-signup"),
    path("verify-email/", VerifyEmailView.as_view(), name="saas-signup-verify-email"),
    path(
        "resend-verification/",
        ResendVerificationView.as_view(),
        name="saas-signup-resend-verification",
    ),
]
