from collections import defaultdict
from django.db.models import Avg, Count
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.analytics.exporters import export_report_to_csv, export_report_to_xlsx
from apps.analytics.services import build_admin_custom_report, format_bucket
from apps.core.permissions import IsAdminRole, IsEmployerRole
from apps.jobs.models import Application, Job


class EmployerStatsView(APIView):
    """
    US-13 / BR-40..41:
    Thống kê hiệu quả cho Nhà tuyển dụng theo Tháng (month), Quý (quarter), Năm (year).
    """
    permission_classes = [IsEmployerRole]

    def get(self, request):
        employer = request.user.employer_profile
        period = (request.query_params.get('period') or 'month').strip().lower()
        if period not in ('month', 'quarter', 'year'):
            period = 'month'

        year_param = request.query_params.get('year')
        try:
            year = int(year_param) if year_param else timezone.localdate().year
        except ValueError:
            year = timezone.localdate().year

        jobs_qs = Job.objects.filter(employer=employer).exclude(status=Job.Status.DELETED)
        apps_qs = Application.objects.filter(job__employer=employer)

        if period in ('month', 'quarter'):
            apps_in_period = apps_qs.filter(applied_at__year=year)
            jobs_in_period = jobs_qs.filter(created_at__year=year)
        else:
            apps_in_period = apps_qs
            jobs_in_period = jobs_qs

        buckets = defaultdict(int)
        if period == 'month':
            for m in range(1, 13):
                buckets[f'{year}-{m:02d}'] = 0
            group_key = 'MONTH'
        elif period == 'quarter':
            for q in range(1, 5):
                buckets[f'{year}-Q{q}'] = 0
            group_key = 'QUARTER'
        else:
            group_key = 'YEAR'

        for dt in apps_in_period.values_list('applied_at', flat=True):
            buckets[format_bucket(dt, group_key)] += 1

        applications_series = [
            {'bucket': k, 'count': buckets[k]} for k in sorted(buckets.keys())
        ]

        total_applications = apps_in_period.count()
        rated_qs = apps_in_period.filter(rating_score__isnull=False)
        rated_count = rated_qs.count()
        avg_rating = rated_qs.aggregate(avg=Avg('rating_score'))['avg']
        high_quality_count = rated_qs.filter(rating_score__gte=4).count()
        offered_count = apps_in_period.filter(status=Application.Status.OFFERED).count()

        high_quality_rate = round((high_quality_count / rated_count) * 100, 2) if rated_count else 0.0
        offered_rate = round((offered_count / total_applications) * 100, 2) if total_applications else 0.0

        total_jobs = jobs_in_period.count()
        avg_apps_per_job = round(total_applications / total_jobs, 2) if total_jobs else 0.0

        top_jobs = (
            jobs_qs.annotate(
                app_count=Count('applications'),
                avg_score=Avg('applications__rating_score'),
            )
            .order_by('-app_count', '-created_at')[:5]
        )
        top_5_jobs = [
            {
                'id': j.id,
                'title': j.title,
                'status': j.status,
                'applications_count': j.app_count,
                'avg_rating_score': round(float(j.avg_score), 2) if j.avg_score is not None else None,
            }
            for j in top_jobs
        ]

        return Response(
            {
                'filters': {'period': period, 'year': year},
                'total_applications': total_applications,
                'applications_series': applications_series,
                'candidate_quality': {
                    'avg_rating_score': round(float(avg_rating), 2) if avg_rating is not None else None,
                    'rated_count': rated_count,
                    'high_quality_count': high_quality_count,
                    'high_quality_rate_pct': high_quality_rate,
                    'offered_count': offered_count,
                    'offered_rate_pct': offered_rate,
                },
                'posting_effectiveness': {
                    'total_jobs': total_jobs,
                    'avg_applications_per_job': avg_apps_per_job,
                    'top_5_jobs': top_5_jobs,
                },
            }
        )


class AdminCustomReportView(APIView):
    """US-14 / BR-42..44: Báo cáo Tổng quan & Tùy biến Admin (JSON / CSV / XLSX)."""
    permission_classes = [IsAdminRole]

    def get(self, request):
        report_data = build_admin_custom_report(
            from_date=request.query_params.get('from') or request.query_params.get('from_date'),
            to_date=request.query_params.get('to') or request.query_params.get('to_date'),
            group_by=request.query_params.get('group_by', 'MONTH'),
            metric=request.query_params.get('metric', 'REVENUE'),
            category_id=request.query_params.get('category_id') or request.query_params.get('category'),
            payment_method=request.query_params.get('payment_method'),
        )

        export_fmt = (request.query_params.get('export') or '').strip().lower()
        metric = report_data['filters']['metric'].lower()
        group_by = report_data['filters']['group_by'].lower()
        if export_fmt == 'csv':
            return export_report_to_csv(report_data, filename=f'jobportal_{metric}_{group_by}.csv')
        if export_fmt in ('xlsx', 'excel'):
            return export_report_to_xlsx(report_data, filename=f'jobportal_{metric}_{group_by}.xlsx')

        return Response(report_data)
