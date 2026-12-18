from ckeditor.fields import RichTextField
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.text import slugify

from apps.accounts.models import CandidateProfile, EmployerProfile


class Category(models.Model):
    name = models.CharField(max_length=150, unique=True)
    slug = models.SlugField(max_length=180, unique=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = 'categories'
        ordering = ['name']
        verbose_name_plural = 'Categories'

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name) or 'category'
            candidate = base
            idx = 1
            while Category.objects.filter(slug=candidate).exclude(pk=self.pk).exists():
                idx += 1
                candidate = f'{base}-{idx}'
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Location(models.Model):
    name = models.CharField(max_length=150, unique=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = 'locations'
        ordering = ['name']

    def __str__(self):
        return self.name


class Job(models.Model):
    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Đang tuyển'
        HIDDEN = 'HIDDEN', 'Đã ẩn'
        EXPIRED = 'EXPIRED', 'Hết hạn'
        DELETED = 'DELETED', 'Đã xóa'

    employer = models.ForeignKey(EmployerProfile, on_delete=models.CASCADE, related_name='jobs')
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='jobs')
    location = models.ForeignKey(Location, on_delete=models.PROTECT, related_name='jobs')

    title = models.CharField(max_length=255)
    description = RichTextField()
    requirements = RichTextField()
    experience_years = models.PositiveIntegerField(default=0)
    salary_min = models.DecimalField(max_digits=12, decimal_places=2)
    salary_max = models.DecimalField(max_digits=12, decimal_places=2)
    benefits = RichTextField()
    deadline = models.DateField()

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    hidden_reason = models.TextField(blank=True, default='')
    is_featured = models.BooleanField(default=False)
    featured_until = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'jobs'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'category', 'location', 'deadline'], name='idx_job_search_filter'),
            models.Index(fields=['is_featured', 'created_at'], name='idx_job_featured_created'),
            models.Index(fields=['salary_min', 'salary_max'], name='idx_job_salary_range'),
        ]

    def __str__(self):
        return f'{self.title} — {self.employer.company_name}'

    @property
    def has_active_featured(self) -> bool:
        if not self.is_featured:
            return False
        if self.featured_until is None:
            return True
        return self.featured_until > timezone.now()


class Application(models.Model):
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Mới nộp'
        REVIEWING = 'REVIEWING', 'Đang xem xét'
        INTERVIEW = 'INTERVIEW', 'Phỏng vấn'
        OFFERED = 'OFFERED', 'Trúng tuyển'
        REJECTED = 'REJECTED', 'Từ chối'

    job = models.ForeignKey(Job, on_delete=models.CASCADE, related_name='applications')
    candidate = models.ForeignKey(CandidateProfile, on_delete=models.CASCADE, related_name='applications')
    cv_url = models.URLField(max_length=500)
    cover_letter = models.TextField(blank=True, default='')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)
    rating_score = models.PositiveSmallIntegerField(
        null=True,
        blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(5)],
    )
    employer_note = models.TextField(blank=True, default='')
    applied_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'applications'
        ordering = ['-applied_at']
        constraints = [
            models.UniqueConstraint(fields=['job', 'candidate'], name='uq_application_job_candidate'),
        ]

    def __str__(self):
        return f'{self.candidate.user.full_name} -> {self.job.title} ({self.status})'
