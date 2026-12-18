from apps.analytics.services import get_admin_kpis


def admin_kpi_summary(request):
    """Injects lightweight KPI summary solely on the Django Admin index page (/admin/)."""
    if request.path == '/admin/' and getattr(request.user, 'is_staff', False):
        return {'admin_kpis': get_admin_kpis()}
    return {}
