from ckeditor.fields import RichTextField
from django.contrib.auth.models import AbstractUser, UserManager as BaseUserManager
from django.db import models
from django.utils import timezone


class UserManager(BaseUserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault('role', User.Role.ADMIN)
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('full_name', username)
        return super().create_superuser(username, email=email, password=password, **extra_fields)


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Quản trị viên'
        EMPLOYER = 'EMPLOYER', 'Nhà tuyển dụng'
        CANDIDATE = 'CANDIDATE', 'Ứng viên'

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.CANDIDATE, db_index=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=30, blank=True, default='')
    avatar_url = models.URLField(max_length=500, blank=True, default='')
    created_at = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    class Meta:
        db_table = 'users'
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.username} ({self.role})'

    @property
    def approval_status(self) -> str:
        if self.role == self.Role.EMPLOYER:
            profile = getattr(self, 'employer_profile', None)
            return profile.approval_status if profile else EmployerProfile.ApprovalStatus.PENDING
        return EmployerProfile.ApprovalStatus.APPROVED


class CandidateProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='candidate_profile')
    default_cv_url = models.URLField(max_length=500, blank=True, default='')
    bio = models.TextField(blank=True, default='')
    experience_years = models.PositiveIntegerField(default=0)
    is_priority = models.BooleanField(default=False, db_index=True)
    priority_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'candidate_profiles'

    def __str__(self):
        return f'Candidate: {self.user.full_name}'

    @property
    def has_active_priority(self) -> bool:
        return bool(self.is_priority and self.priority_until and self.priority_until > timezone.now())


class EmployerProfile(models.Model):
    class ApprovalStatus(models.TextChoices):
        PENDING = 'PENDING', 'Chờ duyệt'
        APPROVED = 'APPROVED', 'Đã duyệt'
        REJECTED = 'REJECTED', 'Từ chối'

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='employer_profile')
    company_name = models.CharField(max_length=200)
    company_logo_url = models.URLField(max_length=500)
    tax_code = models.CharField(max_length=50)
    company_address = models.CharField(max_length=300)
    company_description = RichTextField()
    approval_status = models.CharField(
        max_length=20,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.PENDING,
        db_index=True,
    )
    rejection_reason = models.TextField(blank=True, default='')
    approved_by = models.ForeignKey(
        User,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='approved_employers',
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'employer_profiles'
        ordering = ['-id']

    def __str__(self):
        return f'{self.company_name} ({self.approval_status})'
