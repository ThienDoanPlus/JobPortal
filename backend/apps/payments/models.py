from django.conf import settings
from django.db import models

from apps.jobs.models import Job


class ServicePackage(models.Model):
    class PackageType(models.TextChoices):
        FEATURED_JOB = 'FEATURED_JOB', 'Tin tuyển dụng nổi bật'
        PRIORITY_PROFILE = 'PRIORITY_PROFILE', 'Hồ sơ ứng viên ưu tiên'

    name = models.CharField(max_length=150)
    package_type = models.CharField(max_length=30, choices=PackageType.choices, db_index=True)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    duration_days = models.PositiveIntegerField()
    description = models.TextField(blank=True, default='')
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = 'service_packages'
        ordering = ['package_type', 'price']

    def __str__(self):
        return f'{self.name} ({self.price:,.0f} VNĐ / {self.duration_days} ngày)'


class Transaction(models.Model):
    class PaymentMethod(models.TextChoices):
        CASH = 'CASH', 'Tiền mặt trực tiếp'
        MOMO = 'MOMO', 'MoMo'
        STRIPE = 'STRIPE', 'Stripe'
        PAYPAL = 'PAYPAL', 'PayPal'
        ZALOPAY = 'ZALOPAY', 'ZaloPay'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Chờ thanh toán'
        SUCCESS = 'SUCCESS', 'Thành công'
        FAILED = 'FAILED', 'Thất bại'
        CANCELLED = 'CANCELLED', 'Đã hủy'

    transaction_code = models.CharField(max_length=64, unique=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='transactions')
    package = models.ForeignKey(ServicePackage, on_delete=models.PROTECT, related_name='transactions')
    target_job = models.ForeignKey(Job, null=True, blank=True, on_delete=models.SET_NULL, related_name='transactions')
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    gateway_trans_id = models.CharField(max_length=150, null=True, blank=True)
    gateway_raw_response = models.JSONField(null=True, blank=True)
    confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='confirmed_transactions',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'transactions'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'payment_method', 'created_at'], name='idx_transaction_reporting'),
        ]

    def __str__(self):
        return f'{self.transaction_code} | {self.payment_method} | {self.status}'
