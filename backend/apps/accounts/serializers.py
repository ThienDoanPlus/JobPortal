from django.contrib.auth.password_validation import validate_password as django_validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.accounts.models import CandidateProfile, EmployerProfile, User
from apps.core.storage import upload_media_file, validate_cv_file, validate_image_file


class CandidateProfileSerializer(serializers.ModelSerializer):
    has_active_priority = serializers.BooleanField(read_only=True)

    class Meta:
        model = CandidateProfile
        fields = [
            'id',
            'default_cv_url',
            'bio',
            'experience_years',
            'is_priority',
            'priority_until',
            'has_active_priority',
        ]
        read_only_fields = ['id', 'is_priority', 'priority_until', 'has_active_priority']


class EmployerProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)
    full_name = serializers.CharField(source='user.full_name', read_only=True)
    phone = serializers.CharField(source='user.phone', read_only=True)
    user_id = serializers.IntegerField(source='user.id', read_only=True)
    created_at = serializers.DateTimeField(source='user.created_at', read_only=True)

    class Meta:
        model = EmployerProfile
        fields = [
            'id',
            'user_id',
            'username',
            'email',
            'full_name',
            'phone',
            'company_name',
            'company_logo_url',
            'tax_code',
            'company_address',
            'company_description',
            'approval_status',
            'rejection_reason',
            'approved_by',
            'approved_at',
            'created_at',
        ]
        read_only_fields = [
            'id',
            'approval_status',
            'rejection_reason',
            'approved_by',
            'approved_at',
        ]


class UserSerializer(serializers.ModelSerializer):
    approval_status = serializers.CharField(read_only=True)
    candidate_profile = CandidateProfileSerializer(read_only=True)
    employer_profile = EmployerProfileSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'role',
            'full_name',
            'phone',
            'avatar_url',
            'is_active',
            'approval_status',
            'created_at',
            'candidate_profile',
            'employer_profile',
        ]
        read_only_fields = ['id', 'username', 'email', 'role', 'is_active', 'created_at']


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, required=True)
    role = serializers.ChoiceField(choices=[User.Role.CANDIDATE, User.Role.EMPLOYER])
    full_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')

    # Candidate fields
    avatar = serializers.FileField(required=False, allow_null=True)
    bio = serializers.CharField(required=False, allow_blank=True, default='')
    experience_years = serializers.IntegerField(required=False, min_value=0, default=0)

    # Employer fields
    company_logo = serializers.FileField(required=False, allow_null=True)
    company_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    tax_code = serializers.CharField(max_length=50, required=False, allow_blank=True)
    company_address = serializers.CharField(max_length=300, required=False, allow_blank=True)
    company_description = serializers.CharField(required=False, allow_blank=True)

    def validate_username(self, value):
        cleaned = value.strip()
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError('Tên đăng nhập đã tồn tại trong hệ thống.')
        return cleaned

    def validate_email(self, value):
        cleaned = value.strip().lower()
        if User.objects.filter(email__iexact=cleaned).exists():
            raise serializers.ValidationError('Email đã được đăng ký trong hệ thống.')
        return cleaned

    def validate(self, attrs):
        password = attrs.get('password', '')
        confirm_password = attrs.get('confirm_password', '')

        # 1. Xác nhận nhập lại mật khẩu
        if password != confirm_password:
            raise serializers.ValidationError({'confirm_password': 'Mật khẩu nhập lại không khớp.'})

        # 2. Kiểm tra chuẩn bảo mật mật khẩu (OWASP + Django AUTH_PASSWORD_VALIDATORS)
        temp_user = User(
            username=attrs.get('username', ''),
            email=attrs.get('email', ''),
            full_name=attrs.get('full_name', ''),
        )
        try:
            django_validate_password(password, user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})

        role = attrs['role']
        if role == User.Role.CANDIDATE:
            avatar = attrs.get('avatar')
            if not avatar:
                raise serializers.ValidationError({'avatar': 'Ứng viên bắt buộc tải lên ảnh đại diện (Avatar ≤ 2 MB).'})
            validate_image_file(avatar, 'Ảnh đại diện')
        elif role == User.Role.EMPLOYER:
            logo = attrs.get('company_logo')
            if not logo:
                raise serializers.ValidationError(
                    {'company_logo': 'Nhà tuyển dụng bắt buộc tải lên Logo doanh nghiệp (≤ 2 MB).'}
                )
            validate_image_file(logo, 'Logo doanh nghiệp')

            required_emp_fields = {
                'company_name': 'Tên doanh nghiệp là bắt buộc.',
                'tax_code': 'Mã số thuế / Giấy phép kinh doanh là bắt buộc.',
                'company_address': 'Địa chỉ doanh nghiệp là bắt buộc.',
                'company_description': 'Mô tả doanh nghiệp là bắt buộc.',
            }
            errors = {}
            for field, msg in required_emp_fields.items():
                if not (attrs.get(field) or '').strip():
                    errors[field] = msg
            if errors:
                raise serializers.ValidationError(errors)

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data['role']
        if role == User.Role.CANDIDATE:
            media_url = upload_media_file(validated_data['avatar'], folder='avatars', is_cv=False)
        else:
            media_url = upload_media_file(validated_data['company_logo'], folder='logos', is_cv=False)

        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password'],
            role=role,
            full_name=validated_data['full_name'].strip(),
            phone=validated_data.get('phone', '').strip(),
            avatar_url=media_url,
            is_active=True,
        )

        if role == User.Role.CANDIDATE:
            CandidateProfile.objects.create(
                user=user,
                bio=validated_data.get('bio', '').strip(),
                experience_years=validated_data.get('experience_years', 0),
            )
        else:
            EmployerProfile.objects.create(
                user=user,
                company_name=validated_data['company_name'].strip(),
                company_logo_url=media_url,
                tax_code=validated_data['tax_code'].strip(),
                company_address=validated_data['company_address'].strip(),
                company_description=validated_data['company_description'].strip(),
                approval_status=EmployerProfile.ApprovalStatus.PENDING,
            )

        return user


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    avatar = serializers.FileField(required=False)
    # Candidate
    bio = serializers.CharField(required=False, allow_blank=True)
    experience_years = serializers.IntegerField(required=False, min_value=0)
    default_cv = serializers.FileField(required=False)
    # Employer
    company_logo = serializers.FileField(required=False)
    company_name = serializers.CharField(max_length=200, required=False)
    tax_code = serializers.CharField(max_length=50, required=False)
    company_address = serializers.CharField(max_length=300, required=False)
    company_description = serializers.CharField(required=False)
    resubmit = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        if attrs.get('avatar'):
            validate_image_file(attrs['avatar'], 'Ảnh đại diện')
        if attrs.get('company_logo'):
            validate_image_file(attrs['company_logo'], 'Logo doanh nghiệp')
        if attrs.get('default_cv'):
            validate_cv_file(attrs['default_cv'])
        return attrs

    @transaction.atomic
    def update(self, user: User, validated_data):
        if 'full_name' in validated_data:
            user.full_name = validated_data['full_name'].strip()
        if 'phone' in validated_data:
            user.phone = validated_data['phone'].strip()
        if validated_data.get('avatar'):
            user.avatar_url = upload_media_file(validated_data['avatar'], folder='avatars', is_cv=False)

        if user.role == User.Role.CANDIDATE and hasattr(user, 'candidate_profile'):
            cp = user.candidate_profile
            if 'bio' in validated_data:
                cp.bio = validated_data['bio'].strip()
            if 'experience_years' in validated_data:
                cp.experience_years = validated_data['experience_years']
            if validated_data.get('default_cv'):
                cp.default_cv_url = upload_media_file(validated_data['default_cv'], folder='cvs', is_cv=True)
            cp.save()

        elif user.role == User.Role.EMPLOYER and hasattr(user, 'employer_profile'):
            ep = user.employer_profile
            if validated_data.get('company_logo'):
                logo_url = upload_media_file(validated_data['company_logo'], folder='logos', is_cv=False)
                ep.company_logo_url = logo_url
                user.avatar_url = logo_url
            for field in ('company_name', 'tax_code', 'company_address', 'company_description'):
                if field in validated_data:
                    setattr(ep, field, validated_data[field].strip())
            # BR-10: NTD bị từ chối có thể cập nhật hồ sơ và gửi duyệt lại
            if validated_data.get('resubmit') and ep.approval_status == EmployerProfile.ApprovalStatus.REJECTED:
                ep.approval_status = EmployerProfile.ApprovalStatus.PENDING
                ep.rejection_reason = ''
            ep.save()

        user.save()
        return user


class EmployerVerifySerializer(serializers.Serializer):
    approval_status = serializers.ChoiceField(
        choices=[EmployerProfile.ApprovalStatus.APPROVED, EmployerProfile.ApprovalStatus.REJECTED]
    )
    rejection_reason = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if attrs['approval_status'] == EmployerProfile.ApprovalStatus.REJECTED:
            if not attrs.get('rejection_reason', '').strip():
                raise serializers.ValidationError(
                    {'rejection_reason': 'Bắt buộc nhập lý do từ chối khi từ chối Nhà tuyển dụng (BR-10).'}
                )
        return attrs
