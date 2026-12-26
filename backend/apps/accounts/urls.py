from django.urls import path

from apps.accounts.views import (
    AdminEmployerListView,
    AdminEmployerVerifyView,
    AdminUserListView,
    AdminUserToggleActiveView,
    FirebaseTokenView,
    MeView,
    RegisterView,
)

urlpatterns = [
    path('auth/register/', RegisterView.as_view(), name='auth_register'),
    path('auth/me/', MeView.as_view(), name='auth_me'),
    path('auth/firebase-token/', FirebaseTokenView.as_view(), name='auth_firebase_token'),
    path('admin/employers/', AdminEmployerListView.as_view(), name='admin_employer_list'),
    path('admin/employers/<int:pk>/verify/', AdminEmployerVerifyView.as_view(), name='admin_employer_verify'),
    path('admin/users/', AdminUserListView.as_view(), name='admin_user_list'),
    path('admin/users/<int:pk>/toggle-active/', AdminUserToggleActiveView.as_view(), name='admin_user_toggle_active'),
]
