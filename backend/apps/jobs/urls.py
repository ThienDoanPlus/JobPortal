from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.jobs.views import (
    AdminApplicationMonitorListView,
    AdminCategoryViewSet,
    AdminJobListView,
    AdminJobModerateView,
    AdminLocationViewSet,
    ApplicationChatRoomView,
    CandidateApplicationListView,
    EmployerApplicationEvaluateView,
    EmployerJobApplicationsView,
    EmployerJobViewSet,
    JobApplyView,
    JobCompareView,
    PublicCategoryListView,
    PublicJobDetailView,
    PublicJobListView,
    PublicLocationListView,
)

router = DefaultRouter()
router.register(r'admin/categories', AdminCategoryViewSet, basename='admin-categories')
router.register(r'admin/locations', AdminLocationViewSet, basename='admin-locations')
router.register(r'employer/jobs', EmployerJobViewSet, basename='employer-jobs')

urlpatterns = [
    path('categories/', PublicCategoryListView.as_view(), name='public_categories'),
    path('locations/', PublicLocationListView.as_view(), name='public_locations'),
    path('jobs/', PublicJobListView.as_view(), name='public_job_list'),
    path('jobs/compare/', JobCompareView.as_view(), name='job_compare'),
    path('jobs/<int:pk>/', PublicJobDetailView.as_view(), name='public_job_detail'),
    path('jobs/<int:pk>/apply/', JobApplyView.as_view(), name='job_apply'),
    path('candidate/applications/', CandidateApplicationListView.as_view(), name='candidate_applications'),
    path('employer/jobs/<int:pk>/applications/', EmployerJobApplicationsView.as_view(), name='employer_job_applications'),
    path(
        'employer/applications/<int:pk>/evaluate/',
        EmployerApplicationEvaluateView.as_view(),
        name='employer_application_evaluate',
    ),
    path('admin/jobs/', AdminJobListView.as_view(), name='admin_job_list'),
    path('admin/jobs/<int:pk>/moderate/', AdminJobModerateView.as_view(), name='admin_job_moderate'),
    path('admin/applications/', AdminApplicationMonitorListView.as_view(), name='admin_application_monitor'),
    path('chat/applications/<int:pk>/room/', ApplicationChatRoomView.as_view(), name='application_chat_room'),
    path('', include(router.urls)),
]
