from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.payments.views import (
    AdminConfirmCashTransactionView,
    AdminPackageViewSet,
    PackageListView,
    PaymentCreateView,
    PaymentWebhookView,
    TransactionListView,
)

router = DefaultRouter()
router.register(r'admin/packages', AdminPackageViewSet, basename='admin-packages')

urlpatterns = [
    path('packages/', PackageListView.as_view(), name='package_list'),
    path('payments/transactions/', TransactionListView.as_view(), name='transaction_list'),
    path('payments/create/', PaymentCreateView.as_view(), name='payment_create'),
    path('payments/webhook/<str:provider>/', PaymentWebhookView.as_view(), name='payment_webhook'),
    path(
        'admin/transactions/<int:pk>/confirm-cash/',
        AdminConfirmCashTransactionView.as_view(),
        name='admin_confirm_cash',
    ),
    path('', include(router.urls)),
]
