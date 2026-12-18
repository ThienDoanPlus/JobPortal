from django.utils import timezone
from rest_framework import serializers

from apps.core.storage import upload_media_file, validate_cv_file
from apps.jobs.models import Application, Category, Job, Location


class CategorySerializer(serializers.ModelSerializer):
    job_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = ['id', 'name', 'slug', 'is_active', 'job_count']


class LocationSerializer(serializers.ModelSerializer):
    job_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Location
        fields = ['id', 'name', 'is_active', 'job_count']


class JobSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    location_name = serializers.CharField(source='location.name', read_only=True)
    company_name = serializers.CharField(source='employer.company_name', read_only=True)
    company_logo_url = serializers.CharField(source='employer.company_logo_url', read_only=True)
    company_address = serializers.CharField(source='employer.company_address', read_only=True)
    has_active_featured = serializers.BooleanField(read_only=True)
    application_count = serializers.IntegerField(read_only=True, required=False)
    has_applied = serializers.SerializerMethodField()

    class Meta:
        model = Job
        fields = [
            'id',
            'employer_id',
            'category_id',
            'category_name',
            'location_id',
            'location_name',
            'company_name',
            'company_logo_url',
            'company_address',
            'title',
            'description',
            'requirements',
            'experience_years',
            'salary_min',
            'salary_max',
            'benefits',
            'deadline',
            'status',
            'hidden_reason',
            'is_featured',
            'featured_until',
            'has_active_featured',
            'application_count',
            'has_applied',
            'created_at',
            'updated_at',
        ]

    def get_has_applied(self, obj) -> bool:
        applied_ids = self.context.get('applied_job_ids')
        if applied_ids is not None:
            return obj.id in applied_ids
        request = self.context.get('request')
        if request and request.user.is_authenticated and request.user.role == 'CANDIDATE':
            cp = getattr(request.user, 'candidate_profile', None)
            if cp:
                return Application.objects.filter(job=obj, candidate=cp).exists()
        return False


class EmployerJobWriteSerializer(serializers.ModelSerializer):
    category_id = serializers.PrimaryKeyRelatedField(
        source='category', queryset=Category.objects.filter(is_active=True)
    )
    location_id = serializers.PrimaryKeyRelatedField(
        source='location', queryset=Location.objects.filter(is_active=True)
    )

    class Meta:
        model = Job
        fields = [
            'id',
            'title',
            'category_id',
            'location_id',
            'description',
            'requirements',
            'experience_years',
            'salary_min',
            'salary_max',
            'benefits',
            'deadline',
        ]

    def validate(self, attrs):
        salary_min = attrs.get('salary_min', getattr(self.instance, 'salary_min', None))
        salary_max = attrs.get('salary_max', getattr(self.instance, 'salary_max', None))
        deadline = attrs.get('deadline', getattr(self.instance, 'deadline', None))

        # BR-20: salary_max >= salary_min > 0
        if salary_min is not None and salary_min <= 0:
            raise serializers.ValidationError({'salary_min': 'Mức lương tối thiểu phải lớn hơn 0 (BR-20).'})
        if salary_min is not None and salary_max is not None and salary_max < salary_min:
            raise serializers.ValidationError(
                {'salary_max': 'Mức lương tối đa phải lớn hơn hoặc bằng mức lương tối thiểu (BR-20).'}
            )

        # BR-20: deadline phải lớn hơn ngày hiện tại khi tạo mới
        if self.instance is None and deadline is not None:
            if deadline <= timezone.localdate():
                raise serializers.ValidationError({'deadline': 'Thời hạn tuyển dụng phải lớn hơn ngày hiện tại (BR-20).'})

        return attrs


class ApplicationSerializer(serializers.ModelSerializer):
    job_title = serializers.CharField(source='job.title', read_only=True)
    job_status = serializers.CharField(source='job.status', read_only=True)
    company_name = serializers.CharField(source='job.employer.company_name', read_only=True)
    company_logo_url = serializers.CharField(source='job.employer.company_logo_url', read_only=True)
    candidate_name = serializers.CharField(source='candidate.user.full_name', read_only=True)
    candidate_email = serializers.EmailField(source='candidate.user.email', read_only=True)
    candidate_phone = serializers.CharField(source='candidate.user.phone', read_only=True)
    candidate_avatar_url = serializers.CharField(source='candidate.user.avatar_url', read_only=True)
    candidate_experience_years = serializers.IntegerField(source='candidate.experience_years', read_only=True)
    candidate_is_priority = serializers.BooleanField(source='candidate.has_active_priority', read_only=True)

    class Meta:
        model = Application
        fields = [
            'id',
            'job_id',
            'job_title',
            'job_status',
            'company_name',
            'company_logo_url',
            'candidate_id',
            'candidate_name',
            'candidate_email',
            'candidate_phone',
            'candidate_avatar_url',
            'candidate_experience_years',
            'candidate_is_priority',
            'cv_url',
            'cover_letter',
            'status',
            'rating_score',
            'employer_note',
            'applied_at',
            'updated_at',
        ]


class ApplicationApplySerializer(serializers.Serializer):
    cv_file = serializers.FileField(required=False, allow_null=True)
    use_default_cv = serializers.BooleanField(required=False, default=False)
    cover_letter = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        cv_file = attrs.get('cv_file')
        use_default_cv = attrs.get('use_default_cv', False)
        candidate = self.context['candidate']
        job = self.context['job']

        # BR-32: Không cho phép ứng tuyển vào tin hết hạn hoặc đã ẩn/xóa
        if job.status != Job.Status.ACTIVE or job.deadline < timezone.localdate():
            raise serializers.ValidationError('Tin tuyển dụng đã hết hạn hoặc không còn nhận hồ sơ (BR-32).')

        # BR-31: Chống nộp trùng
        if Application.objects.filter(job=job, candidate=candidate).exists():
            raise serializers.ValidationError('Bạn đã ứng tuyển vào vị trí này trước đó (BR-31).')

        if cv_file:
            validate_cv_file(cv_file)
        elif use_default_cv or candidate.default_cv_url:
            if not candidate.default_cv_url:
                raise serializers.ValidationError({'cv_file': 'Hồ sơ của bạn chưa có CV mặc định. Vui lòng tải lên tệp CV.'})
        else:
            raise serializers.ValidationError({'cv_file': 'Vui lòng tải lên tệp CV (PDF/Ảnh ≤ 5 MB) hoặc chọn CV mặc định.'})

        return attrs

    def create(self, validated_data):
        candidate = self.context['candidate']
        job = self.context['job']
        cv_file = validated_data.get('cv_file')

        if cv_file:
            cv_url = upload_media_file(cv_file, folder='cvs', is_cv=True)
        else:
            cv_url = candidate.default_cv_url

        return Application.objects.create(
            job=job,
            candidate=candidate,
            cv_url=cv_url,
            cover_letter=validated_data.get('cover_letter', '').strip(),
            status=Application.Status.PENDING,
        )


class ApplicationEvaluateSerializer(serializers.ModelSerializer):
    rating_score = serializers.IntegerField(min_value=1, max_value=5, required=False, allow_null=True)
    status = serializers.ChoiceField(choices=Application.Status.choices, required=False)

    class Meta:
        model = Application
        fields = ['status', 'rating_score', 'employer_note']


class AdminJobModerateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[Job.Status.ACTIVE, Job.Status.HIDDEN, Job.Status.EXPIRED, Job.Status.DELETED],
        required=False,
    )
    hidden_reason = serializers.CharField(required=False, allow_blank=True)
    is_featured = serializers.BooleanField(required=False)
    featured_days = serializers.IntegerField(required=False, min_value=1, max_value=365)
