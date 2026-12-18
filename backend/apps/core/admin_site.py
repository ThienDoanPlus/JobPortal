import json
from django.contrib import admin
from django.db.models import Count, Sum
from django.template.response import TemplateResponse
from django.urls import path

from apps.analytics.exporters import export_report_to_csv, export_report_to_xlsx
from apps.analytics.services import build_admin_custom_report


class JobPortalAdminSite(admin.AdminSite):
    """
    Custom AdminSite kế thừa admin.AdminSite:
    - Tùy biến site_header, site_title, index_title
    - Ghi đè get_urls() để tích hợp trang Thống kê & Báo cáo (TemplateResponse + Chart.js)
    """

    site_header = 'JobPortal — Quản Trị Hệ Thống Sàn Việc Làm'
    site_title = 'JobPortal Admin'
    index_title = 'Bảng điều khiển Quản trị & Thống kê Chiến lược'

    def get_urls(self):
        custom_urls = [
            path('stats/', self.admin_view(self.stats_view), name='jobportal_stats'),
            path('reports/', self.admin_view(self.stats_view), name='jobportal_reports'),
        ]
        return custom_urls + super().get_urls()

    def stats_view(self, request):
        from apps.jobs.models import Category, Job
        from apps.payments.models import Transaction

        report_data = build_admin_custom_report(
            from_date=request.GET.get('from'),
            to_date=request.GET.get('to'),
            group_by=request.GET.get('group_by', 'MONTH'),
            metric=request.GET.get('metric', 'REVENUE'),
            category_id=request.GET.get('category_id'),
            payment_method=request.GET.get('payment_method'),
        )

        export_fmt = (request.GET.get('export') or '').strip().lower()
        metric = report_data['filters']['metric'].lower()
        group_by = report_data['filters']['group_by'].lower()
        if export_fmt == 'csv':
            return export_report_to_csv(report_data, filename=f'jobportal_{metric}_{group_by}.csv')
        if export_fmt in ('xlsx', 'excel'):
            return export_report_to_xlsx(report_data, filename=f'jobportal_{metric}_{group_by}.xlsx')

        # Datasets for Chart.js visualizations
        cat_stats = list(
            Category.objects.annotate(job_total=Count('jobs')).values('name', 'job_total').order_by('-job_total')
        )
        method_stats = list(
            Transaction.objects.filter(status=Transaction.Status.SUCCESS)
            .values('payment_method')
            .annotate(total_amount=Sum('amount'))
            .order_by('-total_amount')
        )

        chart_payload = {
            'seriesLabels': [row['bucket'] for row in report_data['series']],
            'seriesValues': [row['value'] for row in report_data['series']],
            'metric': report_data['filters']['metric'],
            'categoryLabels': [c['name'] for c in cat_stats],
            'categoryValues': [c['job_total'] for c in cat_stats],
            'methodLabels': [m['payment_method'] for m in method_stats],
            'methodValues': [float(m['total_amount'] or 0) for m in method_stats],
        }

        context = {
            **self.each_context(request),
            'title': 'Thống kê & Báo cáo tùy biến (Chart.js / CSV / Excel)',
            'report': report_data,
            'categories': Category.objects.all().order_by('name'),
            'payment_methods': Transaction.PaymentMethod.choices,
            'total_active_jobs': Job.objects.filter(status=Job.Status.ACTIVE).count(),
            'chart_payload_json': json.dumps(chart_payload, ensure_ascii=False),
        }
        return TemplateResponse(request, 'admin/stats.html', context)


admin_site = JobPortalAdminSite(name='jobportal_admin')
