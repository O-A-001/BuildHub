"""Роҳҳои онбординг (Phase 11.3).

Ҳамаи роҳҳо СОБИТанд; префикси ``onboarding/`` дар
``apps/common/api/urls_v1.py`` аст. ``finish/`` ПЕШ аз ``steps/<code>/…``
навишта мешавад — ҳоло бархӯрд нест (сегментҳо фарқ мекунанд), вале тартиби
«собит пеш аз параметрдор» ошкоро нигоҳ дошта мешавад.
"""

from django.urls import path

from .views_onboarding import (
    OnboardingFinishView,
    OnboardingStateView,
    OnboardingStepCompleteView,
    OnboardingStepSkipView,
)

urlpatterns = [
    path("", OnboardingStateView.as_view(), name="onboarding-state"),
    path("finish/", OnboardingFinishView.as_view(), name="onboarding-finish"),
    path(
        "steps/<slug:code>/complete/",
        OnboardingStepCompleteView.as_view(),
        name="onboarding-step-complete",
    ),
    path(
        "steps/<slug:code>/skip/",
        OnboardingStepSkipView.as_view(),
        name="onboarding-step-skip",
    ),
]
