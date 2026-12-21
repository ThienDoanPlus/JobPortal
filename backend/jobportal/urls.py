from django.conf import settings
from django.conf.urls.static import static
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from apps.accounts.views import CustomOAuthRevokeView, CustomOAuthTokenView
from apps.core.admin_site import admin_site
from apps.core.views import health_check

urlpatterns = [
    # Health Check (Render & UptimeRobot Keep-Alive)
    path('', health_check, name='root_health_check'),
    path('api/health/', health_check, name='api_health_check'),

    # Custom Django AdminSite (Web - Dual Admin Model + /admin/stats/ & /admin/reports/)
    path('admin/', admin_site.urls),

    # CKEditor Image Upload Endpoint
    path('ckeditor/', include('ckeditor_uploader.urls')),

    # OAuth2 Endpoints (django-oauth-toolkit + custom role/approval_status enrichment)
    path('o/token/', CustomOAuthTokenView.as_view(), name='oauth2_token'),
    path('o/revoke_token/', CustomOAuthRevokeView.as_view(), name='oauth2_revoke_token'),
    path('o/', include('oauth2_provider.urls', namespace='oauth2_provider')),

    # OpenAPI / Swagger Docs
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),

    # REST API Modules
    path('api/', include('apps.accounts.urls')),
    path('api/', include('apps.jobs.urls')),
    path('api/', include('apps.payments.urls')),
    path('api/', include('apps.analytics.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
