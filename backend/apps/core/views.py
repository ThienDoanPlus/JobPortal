from django.db import connection
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_http_methods


@require_http_methods(['GET', 'HEAD'])
def health_check(request):
    """
    Lightweight health endpoint for Render Health Check and UptimeRobot (every 5 minutes).
    Supports GET and HEAD without authentication.
    """
    db_status = 'skipped'
    if request.GET.get('db', '1') != '0':
        try:
            with connection.cursor() as cursor:
                cursor.execute('SELECT 1')
                cursor.fetchone()
            db_status = 'connected'
        except Exception:
            return JsonResponse(
                {
                    'status': 'degraded',
                    'service': 'jobportal-backend',
                    'database': 'unreachable',
                    'timestamp': timezone.now().isoformat(),
                },
                status=503,
            )

    return JsonResponse(
        {
            'status': 'ok',
            'service': 'jobportal-backend',
            'database': db_status,
            'timestamp': timezone.now().isoformat(),
        },
        status=200,
    )
