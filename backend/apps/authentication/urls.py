from django.urls import path

from . import views

urlpatterns = [
    path("login/", views.LoginView.as_view(), name="auth-login"),
    path("refresh/", views.RefreshView.as_view(), name="auth-refresh"),
    path("logout/", views.LogoutView.as_view(), name="auth-logout"),
    path("logout-all/", views.LogoutAllView.as_view(), name="auth-logout-all"),
    path("me/", views.MeView.as_view(), name="auth-me"),
    path("companies/", views.CompaniesView.as_view(), name="auth-companies"),
    path("select-company/", views.SelectCompanyView.as_view(), name="auth-select-company"),
    path("password/change/", views.ChangePasswordView.as_view(), name="auth-password-change"),
    path("2fa/setup/", views.TOTPSetupView.as_view(), name="auth-2fa-setup"),
    path("2fa/confirm/", views.TOTPConfirmView.as_view(), name="auth-2fa-confirm"),
    path("2fa/disable/", views.TOTPDisableView.as_view(), name="auth-2fa-disable"),
    path("otp/request/", views.OTPRequestView.as_view(), name="auth-otp-request"),
    path("otp/verify/", views.OTPVerifyView.as_view(), name="auth-otp-verify"),
]
