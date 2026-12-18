from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from django.db.models import Sum
from django.utils import timezone

from apps.accounts.models import EmployerProfile, User
from apps.jobs.models import Job
from apps.payments.models import Transaction


def format_bucket(dt: datetime, group_by: str) -> str:
    local_dt = timezone.localtime(dt) if timezone.is_aware(dt) else dt
    if group_by == 'YEAR':
        return f'{local_dt.year}'
    if group_by == 'QUARTER':
        q = (local_dt.month - 1) // 3 + 1
        return f'{local_dt.year}-Q{q}'
    return f'{local_dt.year}-{local_dt.month:02d}'


def get_admin_kpis() -> dict:
    total_jobs = Job.objects.exclude(status=Job.Status.DELETED).count()
    total_candidates = User.objects.filter(role=User.Role.CANDIDATE).count()
    approved_employers = EmployerProfile.objects.filter(
        approval_status=EmployerProfile.ApprovalStatus.APPROVED
    ).count()
    pending_employers = EmployerProfile.objects.filter(
        approval_status=EmployerProfile.ApprovalStatus.PENDING
    ).count()
    pending_cash_txns = Transaction.objects.filter(
        payment_method=Transaction.PaymentMethod.CASH,
        status=Transaction.Status.PENDING,
    ).count()
    total_revenue_dec = (
        Transaction.objects.filter(status=Transaction.Status.SUCCESS).aggregate(total=Sum('amount'))['total']
        or Decimal('0')
    )
    return {
        'total_jobs': total_jobs,
        'total_candidates': total_candidates,
        'approved_employers': approved_employers,
        'pending_employers': pending_employers,
        'pending_cash_txns': pending_cash_txns,
        'total_revenue': float(total_revenue_dec),
    }


def build_admin_custom_report(
    from_date: str | None = None,
    to_date: str | None = None,
    group_by: str = 'MONTH',
    metric: str = 'REVENUE',
    category_id=None,
    payment_method: str | None = None,
) -> dict:
    group_by = (group_by or 'MONTH').strip().upper()
    if group_by not in ('MONTH', 'QUARTER', 'YEAR'):
        group_by = 'MONTH'

    metric = (metric or 'REVENUE').strip().upper()
    if metric not in ('JOBS', 'CANDIDATES', 'REVENUE'):
        metric = 'REVENUE'

    from_date = (from_date or '').strip() or None
    to_date = (to_date or '').strip() or None
    payment_method = (payment_method or '').strip().upper() or None

    kpis_full = get_admin_kpis()
    kpis = {
        'total_jobs': kpis_full['total_jobs'],
        'total_candidates': kpis_full['total_candidates'],
        'approved_employers': kpis_full['approved_employers'],
        'total_revenue': kpis_full['total_revenue'],
    }

    bucket_values = defaultdict(float)
    bucket_counts = defaultdict(int)

    if metric == 'REVENUE':
        qs = Transaction.objects.filter(status=Transaction.Status.SUCCESS)
        if from_date:
            qs = qs.filter(created_at__date__gte=from_date)
        if to_date:
            qs = qs.filter(created_at__date__lte=to_date)
        if payment_method in ('CASH', 'MOMO', 'STRIPE', 'PAYPAL', 'ZALOPAY'):
            qs = qs.filter(payment_method=payment_method)
        for dt, amt in qs.values_list('created_at', 'amount'):
            b = format_bucket(dt, group_by)
            bucket_values[b] += float(amt)
            bucket_counts[b] += 1

    elif metric == 'JOBS':
        qs = Job.objects.exclude(status=Job.Status.DELETED)
        if from_date:
            qs = qs.filter(created_at__date__gte=from_date)
        if to_date:
            qs = qs.filter(created_at__date__lte=to_date)
        if category_id and str(category_id).isdigit():
            qs = qs.filter(category_id=int(category_id))
        for dt in qs.values_list('created_at', flat=True):
            b = format_bucket(dt, group_by)
            bucket_values[b] += 1
            bucket_counts[b] += 1

    elif metric == 'CANDIDATES':
        qs = User.objects.filter(role=User.Role.CANDIDATE)
        if from_date:
            qs = qs.filter(created_at__date__gte=from_date)
        if to_date:
            qs = qs.filter(created_at__date__lte=to_date)
        for dt in qs.values_list('created_at', flat=True):
            b = format_bucket(dt, group_by)
            bucket_values[b] += 1
            bucket_counts[b] += 1

    series = [
        {
            'bucket': b,
            'value': round(bucket_values[b], 2) if metric == 'REVENUE' else int(bucket_values[b]),
            'count': bucket_counts[b],
        }
        for b in sorted(bucket_counts.keys())
    ]

    max_val = max((r['value'] for r in series), default=0) or 1
    for r in series:
        r['pct'] = round((r['value'] / max_val) * 100, 1)

    series_total = (
        round(sum(r['value'] for r in series), 2)
        if metric == 'REVENUE'
        else sum(r['count'] for r in series)
    )

    return {
        'filters': {
            'from_date': from_date,
            'to_date': to_date,
            'group_by': group_by,
            'metric': metric,
            'category_id': int(category_id) if category_id and str(category_id).isdigit() else None,
            'payment_method': payment_method,
        },
        'kpis': kpis,
        'series_total': series_total,
        'series': series,
    }
