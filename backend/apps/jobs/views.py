from datetime import timedelta
from decimal import Decimal, InvalidOperation
from django.db.models import BooleanField, Case, Count, Q, Value, When
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.firebase_service import ensure_chat_room, push_user_notification
from apps.core.pagination import StandardJobPagination
from apps.core.permissions import IsAdminRole, IsApprovedEmployer, IsCandidateRole
from apps.jobs.models import Application, Category, Job, Location
from apps.jobs.serializers import (
    AdminJobModerateSerializer,
    ApplicationApplySerializer,
    ApplicationEvaluateSerializer,
    ApplicationSerializer,
    CategorySerializer,
    EmployerJobWriteSerializer,
    JobSerializer,
    LocationSerializer,
)


# --- Public Master Data ---
class PublicCategoryListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    pagination_class = None
    serializer_class = CategorySerializer

    def get_queryset(self):
        return Category.objects.filter(is_active=True).annotate(job_count=Count('jobs'))


class PublicLocationListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    pagination_class = None
    serializer_class = LocationSerializer

    def get_queryset(self):
        return Location.objects.filter(is_active=True).annotate(job_count=Count('jobs'))


# --- Admin Master Data CRUD (BR-12, BR-13 Soft Delete) ---
class AdminCategoryViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    pagination_class = None
    serializer_class = CategorySerializer

    def get_queryset(self):
        return Category.objects.annotate(job_count=Count('jobs')).order_by('name')

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.jobs.exists():
            # BR-13: Soft Delete when referenced by jobs
            instance.is_active = False
            instance.save(update_fields=['is_active'])
            return Response(
                {
                    'soft_deleted': True,
                    'detail': 'Ngành nghề đang có tin tuyển dụng gắn liền nên đã được chuyển sang trạng thái ngừng hoạt động (BR-13).',
                    'category': CategorySerializer(instance).data,
                },
                status=status.HTTP_200_OK,
            )
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminLocationViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    pagination_class = None
    serializer_class = LocationSerializer

    def get_queryset(self):
        return Location.objects.annotate(job_count=Count('jobs')).order_by('name')

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.jobs.exists():
            instance.is_active = False
            instance.save(update_fields=['is_active'])
            return Response(
                {
                    'soft_deleted': True,
                    'detail': 'Địa điểm đang có tin tuyển dụng gắn liền nên đã được chuyển sang trạng thái ngừng hoạt động (BR-13).',
                    'location': LocationSerializer(instance).data,
                },
                status=status.HTTP_200_OK,
            )
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Candidate / Public Job Search, Filter, Sort, Pagination (BR-26..29) ---
class PublicJobListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    pagination_class = StandardJobPagination
    serializer_class = JobSerializer

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Job.objects.none()
        now = timezone.now()
        today = timezone.localdate()

        qs = (
            Job.objects.select_related('employer', 'category', 'location')
            .filter(status=Job.Status.ACTIVE, deadline__gte=today)
            .annotate(
                featured_active=Case(
                    When(
                        Q(is_featured=True) & (Q(featured_until__isnull=True) | Q(featured_until__gt=now)),
                        then=Value(True),
                    ),
                    default=Value(False),
                    output_field=BooleanField(),
                )
            )
        )

        # BR-27: Multi-criteria AND filters (accepts both keyword/search, min_salary/salary_min, company)
        keyword = (
            self.request.query_params.get('keyword')
            or self.request.query_params.get('search')
            or ''
        ).strip()
        if keyword:
            qs = qs.filter(
                Q(title__icontains=keyword)
                | Q(employer__company_name__icontains=keyword)
                | Q(description__icontains=keyword)
            )

        company = (self.request.query_params.get('company') or '').strip()
        if company:
            qs = qs.filter(employer__company_name__icontains=company)

        category_id = self.request.query_params.get('category') or self.request.query_params.get('category_id')
        if category_id and str(category_id).isdigit():
            qs = qs.filter(category_id=int(category_id))

        location_id = self.request.query_params.get('location') or self.request.query_params.get('location_id')
        if location_id and str(location_id).isdigit():
            qs = qs.filter(location_id=int(location_id))

        min_salary = self.request.query_params.get('min_salary') or self.request.query_params.get('salary_min')
        if min_salary:
            try:
                qs = qs.filter(salary_max__gte=Decimal(min_salary))
            except InvalidOperation:
                pass

        max_salary = self.request.query_params.get('max_salary') or self.request.query_params.get('salary_max')
        if max_salary:
            try:
                qs = qs.filter(salary_min__lte=Decimal(max_salary))
            except InvalidOperation:
                pass

        # BR-28: Ordering with Featured prioritization
        ordering = (self.request.query_params.get('ordering') or '-created_at').strip()
        allowed_ordering = {
            '-salary_max': ['-featured_active', '-salary_max', '-created_at'],
            'salary_min': ['-featured_active', 'salary_min', '-created_at'],
            '-created_at': ['-featured_active', '-created_at', '-id'],
            'created_at': ['-featured_active', 'created_at', 'id'],
        }
        return qs.order_by(*allowed_ordering.get(ordering, ['-featured_active', '-created_at', '-id']))

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        user = self.request.user
        if user.is_authenticated and user.role == 'CANDIDATE':
            cp = getattr(user, 'candidate_profile', None)
            if cp:
                ctx['applied_job_ids'] = set(
                    Application.objects.filter(candidate=cp).values_list('job_id', flat=True)
                )
        return ctx


class PublicJobDetailView(generics.RetrieveAPIView):
    permission_classes = [AllowAny]
    serializer_class = JobSerializer

    def get_queryset(self):
        return Job.objects.select_related('employer', 'category', 'location').exclude(status=Job.Status.DELETED)


class JobCompareView(APIView):
    """US-11 / BR-33..35: So sánh 2–3 công việc bắt buộc cùng ngành nghề (category_id)."""
    permission_classes = [AllowAny]

    def get(self, request):
        ids_raw = (request.query_params.get('ids') or '').strip()
        if not ids_raw:
            return Response(
                {'detail': 'Vui lòng truyền danh sách mã công việc cần so sánh (vd: ?ids=1,2).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            job_ids = list(dict.fromkeys(int(x.strip()) for x in ids_raw.split(',') if x.strip()))
        except ValueError:
            return Response({'detail': 'Danh sách ID công việc không hợp lệ.'}, status=status.HTTP_400_BAD_REQUEST)

        # BR-33: Tối thiểu 2, tối đa 3 công việc
        if len(job_ids) < 2 or len(job_ids) > 3:
            return Response(
                {'detail': 'Vui lòng chọn từ 2 đến 3 công việc để so sánh (BR-33).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        jobs = list(
            Job.objects.select_related('employer', 'category', 'location')
            .filter(id__in=job_ids)
            .exclude(status=Job.Status.DELETED)
        )
        if len(jobs) != len(job_ids):
            return Response(
                {'detail': 'Một hoặc nhiều công việc không tồn tại hoặc đã bị xóa.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        # Preserve order of requested IDs
        job_map = {j.id: j for j in jobs}
        ordered_jobs = [job_map[jid] for jid in job_ids]

        # BR-34: Validate cùng category_id
        first_category = ordered_jobs[0].category
        if any(j.category_id != first_category.id for j in ordered_jobs[1:]):
            return Response(
                {
                    'detail': f'Chỉ có thể so sánh các công việc thuộc cùng lĩnh vực [{first_category.name}].',
                    'error_code': 'CATEGORY_MISMATCH',
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        highest_salary_job = max(ordered_jobs, key=lambda j: j.salary_max)
        return Response(
            {
                'category': {'id': first_category.id, 'name': first_category.name},
                'highest_salary_job_id': highest_salary_job.id,
                'jobs': JobSerializer(ordered_jobs, many=True, context={'request': request}).data,
            }
        )


# --- Employer Jobs CRUD (BR-18..21) ---
class EmployerJobViewSet(viewsets.ModelViewSet):
    permission_classes = [IsApprovedEmployer]
    pagination_class = None

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Job.objects.none()
        return (
            Job.objects.select_related('employer', 'category', 'location')
            .filter(employer=self.request.user.employer_profile)
            .exclude(status=Job.Status.DELETED)
            .annotate(application_count=Count('applications'))
            .order_by('-created_at')
        )

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return EmployerJobWriteSerializer
        return JobSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        job = serializer.save(employer=request.user.employer_profile, status=Job.Status.ACTIVE)
        job = Job.objects.select_related('employer', 'category', 'location').get(pk=job.pk)
        return Response(JobSerializer(job, context={'request': request}).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        job = serializer.save()
        job = Job.objects.select_related('employer', 'category', 'location').get(pk=job.pk)
        return Response(JobSerializer(job, context={'request': request}).data)

    def destroy(self, request, *args, **kwargs):
        job = self.get_object()
        # BR-21 & UAT-12: Soft Delete chuyển tin sang trạng thái DELETED để bảo toàn lịch sử
        job.status = Job.Status.DELETED
        job.save(update_fields=['status', 'updated_at'])
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Candidate Applications (US-10) ---
class JobApplyView(APIView):
    permission_classes = [IsCandidateRole]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        job = get_object_or_404(Job.objects.select_related('employer'), pk=pk)
        candidate = request.user.candidate_profile
        serializer = ApplicationApplySerializer(
            data=request.data,
            context={'candidate': candidate, 'job': job},
        )
        serializer.is_valid(raise_exception=True)
        application = serializer.save()
        application = Application.objects.select_related(
            'job', 'job__employer', 'job__employer__user', 'candidate', 'candidate__user'
        ).get(pk=application.pk)

        # Realtime Notification -> Employer when new candidate applies
        cand_name = application.candidate.user.full_name or application.candidate.user.username
        push_user_notification(
            user_id=application.job.employer.user_id,
            notif_type='NEW_APPLICATION',
            title='Có ứng viên mới nộp hồ sơ',
            body=f'{cand_name} vừa ứng tuyển vào vị trí "{application.job.title}".',
            data={'job_id': application.job_id, 'application_id': application.id},
        )
        return Response(ApplicationSerializer(application).data, status=status.HTTP_201_CREATED)


class CandidateApplicationListView(generics.ListAPIView):
    permission_classes = [IsCandidateRole]
    pagination_class = None
    serializer_class = ApplicationSerializer

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Application.objects.none()
        return (
            Application.objects.select_related('job', 'job__employer', 'candidate', 'candidate__user')
            .filter(candidate=self.request.user.candidate_profile)
            .order_by('-applied_at')
        )


# --- Employer Applicants & Evaluation (US-08 / BR-22..25) ---
class EmployerJobApplicationsView(generics.ListAPIView):
    permission_classes = [IsApprovedEmployer]
    pagination_class = None
    serializer_class = ApplicationSerializer

    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Application.objects.none()
        now = timezone.now()
        job = get_object_or_404(
            Job,
            pk=self.kwargs['pk'],
            employer=self.request.user.employer_profile,
        )
        # BR-22: Ứng viên ưu tiên còn hạn luôn hiển thị ở trên cùng
        return (
            Application.objects.select_related('job', 'job__employer', 'candidate', 'candidate__user')
            .filter(job=job)
            .annotate(
                priority_active=Case(
                    When(
                        candidate__is_priority=True,
                        candidate__priority_until__gt=now,
                        then=Value(True),
                    ),
                    default=Value(False),
                    output_field=BooleanField(),
                )
            )
            .order_by('-priority_active', '-applied_at')
        )


class EmployerApplicationEvaluateView(APIView):
    permission_classes = [IsApprovedEmployer]

    def patch(self, request, pk):
        application = get_object_or_404(
            Application.objects.select_related('job', 'job__employer', 'candidate', 'candidate__user'),
            pk=pk,
            job__employer=request.user.employer_profile,
        )
        serializer = ApplicationEvaluateSerializer(application, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        # Realtime Notification -> Candidate when Employer evaluates or updates status
        status_labels = {
            'PENDING': 'Mới nộp',
            'REVIEWING': 'Đang xem xét',
            'INTERVIEW': 'Mời phỏng vấn',
            'OFFERED': 'Trúng tuyển',
            'REJECTED': 'Chưa phù hợp',
        }
        status_text = status_labels.get(application.status, application.status)
        score_text = f' · Đánh giá {application.rating_score}/5★' if application.rating_score else ''
        push_user_notification(
            user_id=application.candidate.user_id,
            notif_type='APPLICATION_UPDATED',
            title=f'Cập nhật hồ sơ: {status_text}',
            body=f'{application.job.employer.company_name} đã cập nhật hồ sơ "{application.job.title}" sang {status_text}{score_text}.',
            data={
                'job_id': application.job_id,
                'application_id': application.id,
                'status': application.status,
            },
        )
        return Response(ApplicationSerializer(application).data)


class ApplicationChatRoomView(APIView):
    """
    POST /api/chat/applications/<pk>/room/
    Xác thực phân quyền RBAC (chỉ Ứng viên nộp hồ sơ hoặc NTD chủ tin tuyển dụng)
    và khởi tạo/trả thông tin phòng Chat 1-1 trên Firestore (chats/{application_id}).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        application = get_object_or_404(
            Application.objects.select_related(
                'job', 'job__employer', 'job__employer__user', 'candidate', 'candidate__user'
            ),
            pk=pk,
        )
        user_id = request.user.id
        is_candidate_owner = application.candidate.user_id == user_id
        is_employer_owner = application.job.employer.user_id == user_id
        if not (is_candidate_owner or is_employer_owner):
            return Response(
                {'detail': 'Bạn không có quyền truy cập phòng chat của hồ sơ ứng tuyển này.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        room = ensure_chat_room(application)
        return Response(room, status=status.HTTP_200_OK)


# --- Admin Job Moderation & Applications Monitor (US-05 / BR-14..15) ---
class AdminJobListView(generics.ListAPIView):
    permission_classes = [IsAdminRole]
    pagination_class = None
    serializer_class = JobSerializer

    def get_queryset(self):
        qs = (
            Job.objects.select_related('employer', 'category', 'location')
            .annotate(application_count=Count('applications'))
            .order_by('-created_at')
        )
        status_param = (self.request.query_params.get('status') or '').strip().upper()
        if status_param in ('ACTIVE', 'HIDDEN', 'EXPIRED', 'DELETED'):
            qs = qs.filter(status=status_param)
        return qs


class AdminJobModerateView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        job = get_object_or_404(Job.objects.select_related('employer', 'category', 'location'), pk=pk)
        serializer = AdminJobModerateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if 'status' in data:
            job.status = data['status']
        if 'hidden_reason' in data:
            job.hidden_reason = data['hidden_reason'].strip()
        if 'is_featured' in data:
            job.is_featured = data['is_featured']
            if job.is_featured:
                days = data.get('featured_days', 7)
                job.featured_until = timezone.now() + timedelta(days=days)
            else:
                job.featured_until = None

        job.save()
        return Response(JobSerializer(job, context={'request': request}).data)


class AdminApplicationMonitorListView(generics.ListAPIView):
    """BR-15: Admin tra cứu toàn bộ hồ sơ ứng tuyển (Read-only)."""
    permission_classes = [IsAdminRole]
    pagination_class = None
    serializer_class = ApplicationSerializer

    def get_queryset(self):
        return (
            Application.objects.select_related('job', 'job__employer', 'candidate', 'candidate__user')
            .all()
            .order_by('-applied_at')
        )
