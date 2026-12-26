import json
from django.db.models import Q
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from oauth2_provider.models import AccessToken, RefreshToken
from oauth2_provider.views import RevokeTokenView, TokenView
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import EmployerProfile, User
from apps.accounts.serializers import (
    EmployerProfileSerializer,
    EmployerVerifySerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)
from apps.core.firebase_service import (
    create_firebase_custom_token,
    is_firebase_enabled,
    push_user_notification,
    sync_admin_counters,
)
from apps.core.permissions import IsAdminRole


@method_decorator(csrf_exempt, name='dispatch')
class CustomOAuthTokenView(TokenView):
    """
    OAuth2 Token Endpoint (/o/token/):
    - BR-04: Returns access_token, refresh_token + role & approval_status
    - BR-05: Rejects locked accounts (is_active = False) with clear message
    """

    def post(self, request, *args, **kwargs):
        grant_type = request.POST.get('grant_type')
        if grant_type == 'password':
            username = (request.POST.get('username') or '').strip()
            if username:
                user_obj = User.objects.filter(Q(username=username) | Q(email__iexact=username)).first()
                if user_obj and not user_obj.is_active:
                    return JsonResponse(
                        {
                            'error': 'account_locked',
                            'detail': 'Tài khoản của bạn đã bị khóa.',
                        },
                        status=403,
                    )
                # Allow login with email by translating to username for django-oauth-toolkit
                if user_obj and user_obj.username != username:
                    post_copy = request.POST.copy()
                    post_copy['username'] = user_obj.username
                    request.POST = post_copy

        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            try:
                data = json.loads(response.content.decode('utf-8'))
                access_token_str = data.get('access_token')
                token_obj = (
                    AccessToken.objects.select_related('user', 'user__employer_profile')
                    .filter(token=access_token_str)
                    .first()
                )
                if token_obj and token_obj.user:
                    user = token_obj.user
                    if not user.is_active:
                        token_obj.delete()
                        return JsonResponse(
                            {
                                'error': 'account_locked',
                                'detail': 'Tài khoản của bạn đã bị khóa.',
                            },
                            status=403,
                        )
                    data['user_id'] = user.id
                    data['username'] = user.username
                    data['full_name'] = user.full_name
                    data['role'] = user.role
                    data['approval_status'] = user.approval_status
                    response.content = json.dumps(data).encode('utf-8')
                    response['Content-Length'] = str(len(response.content))
            except Exception:
                pass
        return response


@method_decorator(csrf_exempt, name='dispatch')
class CustomOAuthRevokeView(RevokeTokenView):
    """BR-07: Thu hồi OAuth2 Token khi người dùng đăng xuất."""


class RegisterView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        if user.role == User.Role.EMPLOYER:
            sync_admin_counters()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class FirebaseTokenView(APIView):
    """
    GET /api/auth/firebase-token/
    Cấp Firebase Custom Auth Token cho User đã chứng thực OAuth2 để kết nối Firestore realtime an toàn.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        enabled = is_firebase_enabled()
        custom_token = create_firebase_custom_token(request.user) if enabled else None
        return Response(
            {
                'enabled': bool(enabled and custom_token),
                'uid': str(request.user.id),
                'role': request.user.role,
                'custom_token': custom_token,
            }
        )


class MeView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get(self, request):
        user = (
            User.objects.select_related('candidate_profile', 'employer_profile')
            .get(pk=request.user.pk)
        )
        return Response(UserSerializer(user).data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.update(request.user, serializer.validated_data)
        user = (
            User.objects.select_related('candidate_profile', 'employer_profile')
            .get(pk=user.pk)
        )
        if user.role == User.Role.EMPLOYER and serializer.validated_data.get('resubmit'):
            sync_admin_counters()
        return Response(UserSerializer(user).data)


class AdminEmployerListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = EmployerProfile.objects.select_related('user', 'approved_by').all()
        status_param = request.query_params.get('status', '').strip().upper()
        if status_param in ('PENDING', 'APPROVED', 'REJECTED'):
            qs = qs.filter(approval_status=status_param)
        return Response({'results': EmployerProfileSerializer(qs, many=True).data})


class AdminEmployerVerifyView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        employer = get_object_or_404(EmployerProfile.objects.select_related('user'), pk=pk)
        serializer = EmployerVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        new_status = serializer.validated_data['approval_status']
        employer.approval_status = new_status
        employer.approved_by = request.user
        employer.approved_at = timezone.now()
        if new_status == EmployerProfile.ApprovalStatus.REJECTED:
            employer.rejection_reason = serializer.validated_data['rejection_reason'].strip()
        else:
            employer.rejection_reason = ''
        employer.save()

        # Realtime Notification -> Employer + update Admin badge counters
        if new_status == EmployerProfile.ApprovalStatus.APPROVED:
            push_user_notification(
                user_id=employer.user_id,
                notif_type='EMPLOYER_VERIFIED',
                title='Hồ sơ doanh nghiệp đã được phê duyệt!',
                body=f'Chúc mừng {employer.company_name}! Tài khoản đã mở khóa chức năng đăng tin tuyển dụng.',
                data={'approval_status': 'APPROVED'},
            )
        else:
            push_user_notification(
                user_id=employer.user_id,
                notif_type='EMPLOYER_VERIFIED',
                title='Hồ sơ doanh nghiệp bị từ chối',
                body=f'Lý do: {employer.rejection_reason}. Vui lòng cập nhật hồ sơ để gửi duyệt lại.',
                data={'approval_status': 'REJECTED', 'rejection_reason': employer.rejection_reason},
            )
        sync_admin_counters()

        return Response(EmployerProfileSerializer(employer).data)


class AdminUserListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = User.objects.select_related('candidate_profile', 'employer_profile').all()
        role = request.query_params.get('role', '').strip().upper()
        if role in ('ADMIN', 'EMPLOYER', 'CANDIDATE'):
            qs = qs.filter(role=role)

        is_active = request.query_params.get('is_active')
        if is_active in ('true', '1', 'True'):
            qs = qs.filter(is_active=True)
        elif is_active in ('false', '0', 'False'):
            qs = qs.filter(is_active=False)

        keyword = (request.query_params.get('keyword') or request.query_params.get('search') or '').strip()
        if keyword:
            qs = qs.filter(
                Q(username__icontains=keyword)
                | Q(email__icontains=keyword)
                | Q(full_name__icontains=keyword)
            )

        return Response({'results': UserSerializer(qs, many=True).data})


class AdminUserToggleActiveView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        target_user = get_object_or_404(User, pk=pk)
        # BR-11: Admin không thể tự khóa chính mình
        if target_user.pk == request.user.pk:
            return Response(
                {'detail': 'Quản trị viên không thể tự khóa tài khoản của chính mình (BR-11).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if 'is_active' in request.data:
            target_user.is_active = bool(request.data['is_active'])
        else:
            target_user.is_active = not target_user.is_active
        target_user.save(update_fields=['is_active'])

        # Revoke active OAuth2 tokens immediately when locking user
        if not target_user.is_active:
            AccessToken.objects.filter(user=target_user).delete()
            RefreshToken.objects.filter(user=target_user).update(revoked=timezone.now())

        return Response(UserSerializer(target_user).data)
