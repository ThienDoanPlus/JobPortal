from django.urls import path

from apps.analytics.views import AdminCustomReportView, EmployerStatsView

urlpatterns = [
    path('employer/stats/', EmployerStatsView.as_view(), name='employer_stats'),
    path('admin/reports/custom/', AdminCustomReportView.as_view(), name='admin_custom_report'),
]
