from django.urls import path

from .views import CurrentSubscriptionView

urlpatterns = [
    path("subscriptions/current/", CurrentSubscriptionView.as_view(), name="subscription-current"),
]
