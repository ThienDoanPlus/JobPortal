from rest_framework import serializers

from apps.jobs.models import Job
from apps.payments.models import ServicePackage, Transaction


class ServicePackageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServicePackage
        fields = ['id', 'name', 'package_type', 'price', 'duration_days', 'description', 'is_active']


class TransactionSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    user_full_name = serializers.CharField(source='user.full_name', read_only=True)
    user_role = serializers.CharField(source='user.role', read_only=True)
    package_name = serializers.CharField(source='package.name', read_only=True)
    package_type = serializers.CharField(source='package.package_type', read_only=True)
    target_job_title = serializers.CharField(source='target_job.title', read_only=True, default=None)
    confirmed_by_username = serializers.CharField(source='confirmed_by.username', read_only=True, default=None)

    class Meta:
        model = Transaction
        fields = [
            'id',
            'transaction_code',
            'user_id',
            'username',
            'user_full_name',
            'user_role',
            'package_id',
            'package_name',
            'package_type',
            'target_job_id',
            'target_job_title',
            'amount',
            'payment_method',
            'status',
            'gateway_trans_id',
            'gateway_raw_response',
            'confirmed_by',
            'confirmed_by_username',
            'created_at',
            'updated_at',
        ]


class PaymentCreateSerializer(serializers.Serializer):
    package_id = serializers.PrimaryKeyRelatedField(
        source='package', queryset=ServicePackage.objects.filter(is_active=True)
    )
    payment_method = serializers.ChoiceField(choices=Transaction.PaymentMethod.choices)
    target_job_id = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        user = self.context['request'].user
        package: ServicePackage = attrs['package']
        target_job_id = attrs.get('target_job_id')

        if package.package_type == ServicePackage.PackageType.FEATURED_JOB:
            if user.role != 'EMPLOYER':
                raise serializers.ValidationError({'package_id': 'Gói Tin tuyển dụng nổi bật chỉ dành cho Nhà tuyển dụng.'})
            if not target_job_id:
                raise serializers.ValidationError({'target_job_id': 'Vui lòng chọn tin tuyển dụng cần nâng cấp nổi bật.'})
            job = Job.objects.filter(pk=target_job_id, employer=user.employer_profile).exclude(
                status=Job.Status.DELETED
            ).first()
            if not job:
                raise serializers.ValidationError({'target_job_id': 'Tin tuyển dụng không tồn tại hoặc không thuộc quyền quản lý của bạn.'})
            attrs['target_job'] = job
        else:
            if user.role != 'CANDIDATE':
                raise serializers.ValidationError({'package_id': 'Gói Hồ sơ ứng viên ưu tiên chỉ dành cho Ứng viên.'})
            attrs['target_job'] = None

        return attrs
