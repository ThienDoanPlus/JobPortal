from datetime import timedelta
from django.db import transaction as db_transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import CandidateProfile
from apps.core.firebase_service import (
    push_user_notification,
    sync_admin_counters,
    sync_payment_status,
)
from apps.jobs.models import Job
from apps.payments.models import ServicePackage, Transaction


@db_transaction.atomic
def activate_transaction_atomic(
    txn_id: int,
    confirmed_by=None,
    gateway_trans_id: str | None = None,
    raw_response: dict | None = None,
) -> tuple[Transaction, object]:
    """
    BR-17 & BR-38: Chuyển trạng thái giao dịch sang SUCCESS và kích hoạt gói dịch vụ
    (Tin nổi bật hoặc Hồ sơ ứng viên ưu tiên) trong cùng một Database Transaction.
    """
    txn = (
        Transaction.objects.select_for_update()
        .select_related('package', 'target_job', 'user')
        .get(pk=txn_id)
    )

    if txn.status == Transaction.Status.SUCCESS:
        return txn, None

    if txn.status != Transaction.Status.PENDING:
        raise ValidationError('Chỉ có thể kích hoạt giao dịch đang ở trạng thái PENDING.')

    now = timezone.now()
    duration = timedelta(days=txn.package.duration_days)
    activated_until = None

    txn.status = Transaction.Status.SUCCESS
    if confirmed_by is not None:
        txn.confirmed_by = confirmed_by
    if gateway_trans_id:
        txn.gateway_trans_id = gateway_trans_id
    if raw_response is not None:
        txn.gateway_raw_response = raw_response
    txn.save()

    if txn.package.package_type == ServicePackage.PackageType.FEATURED_JOB and txn.target_job_id:
        job = Job.objects.select_for_update().get(pk=txn.target_job_id)
        base_time = max(now, job.featured_until) if job.featured_until else now
        activated_until = base_time + duration
        job.is_featured = True
        job.featured_until = activated_until
        job.save(update_fields=['is_featured', 'featured_until', 'updated_at'])

    elif txn.package.package_type == ServicePackage.PackageType.PRIORITY_PROFILE:
        cp = CandidateProfile.objects.select_for_update().filter(user=txn.user).first()
        if cp:
            base_time = max(now, cp.priority_until) if cp.priority_until else now
            activated_until = base_time + duration
            cp.is_priority = True
            cp.priority_until = activated_until
            cp.save(update_fields=['is_priority', 'priority_until'])

    def _notify_after_commit():
        sync_payment_status(txn, activated_until=activated_until)
        push_user_notification(
            user_id=txn.user_id,
            notif_type='PAYMENT_UPDATED',
            title='Thanh toán thành công & đã kích hoạt gói!',
            body=f'Đơn hàng {txn.transaction_code} ({txn.package.name}) đã hoàn tất.',
            data={'transaction_code': txn.transaction_code, 'status': 'SUCCESS'},
        )
        sync_admin_counters()

    db_transaction.on_commit(_notify_after_commit)

    return txn, activated_until
