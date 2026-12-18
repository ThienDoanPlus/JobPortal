from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    message = 'Bạn không có quyền Quản trị viên để thực hiện thao tác này.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (user.role == 'ADMIN' or user.is_superuser))


class IsCandidateRole(BasePermission):
    message = 'Chức năng này chỉ dành cho tài khoản Ứng viên.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == 'CANDIDATE')


class IsEmployerRole(BasePermission):
    message = 'Chức năng này chỉ dành cho tài khoản Nhà tuyển dụng.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == 'EMPLOYER')


class IsApprovedEmployer(BasePermission):
    """BR-18: Chỉ Nhà tuyển dụng có approval_status = APPROVED mới được đăng/quản lý tin."""
    message = 'Tài khoản Nhà tuyển dụng của bạn chưa được Quản trị viên xác minh và phê duyệt.'

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.role == 'EMPLOYER'):
            self.message = 'Chức năng này chỉ dành cho Nhà tuyển dụng.'
            return False
        profile = getattr(user, 'employer_profile', None)
        if not profile or profile.approval_status != 'APPROVED':
            self.message = 'Tài khoản Nhà tuyển dụng của bạn chưa được xác minh (trạng thái hiện tại không phải APPROVED).'
            return False
        return True


class IsCandidateOrApprovedEmployer(BasePermission):
    message = 'Chỉ Ứng viên hoặc Nhà tuyển dụng đã duyệt mới có thể mua gói dịch vụ.'

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.role == 'CANDIDATE':
            return True
        if user.role == 'EMPLOYER':
            profile = getattr(user, 'employer_profile', None)
            return bool(profile and profile.approval_status == 'APPROVED')
        return False
