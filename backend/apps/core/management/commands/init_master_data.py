from django.core.management.base import BaseCommand
from apps.jobs.models import Category, Location
from apps.payments.models import ServicePackage


class Command(BaseCommand):
    help = 'Initialize baseline Master Data (Categories, Locations, Service Packages) without mock users or jobs'

    def handle(self, *args, **options):
        categories = [
            ('Công nghệ thông tin', 'cong-nghe-thong-tin'),
            ('Marketing / Truyền thông', 'marketing-truyen-thong'),
            ('Tài chính - Kế toán', 'tai-chinh-ke-toan'),
            ('Thiết kế UI/UX', 'thiet-ke-ui-ux'),
            ('Nhân sự (HR)', 'nhan-su-hr'),
            ('Kinh doanh / Sales', 'kinh-doanh-sales'),
        ]
        for name, slug in categories:
            Category.objects.get_or_create(slug=slug, defaults={'name': name, 'is_active': True})

        locations = [
            'TP. Hồ Chí Minh',
            'Hà Nội',
            'Đà Nẵng',
            'Cần Thơ',
            'Bình Dương',
            'Làm việc từ xa (Remote)',
        ]
        for loc_name in locations:
            Location.objects.get_or_create(name=loc_name, defaults={'is_active': True})

        packages = [
            {
                'name': 'Tin tuyển dụng Nổi bật (7 ngày)',
                'package_type': ServicePackage.PackageType.FEATURED_JOB,
                'price': 100000,
                'duration_days': 7,
                'description': 'Ưu tiên hiển thị tin lên đầu danh sách tìm kiếm kèm nhãn Nổi bật trong 7 ngày.',
            },
            {
                'name': 'Tin tuyển dụng Nổi bật (30 ngày)',
                'package_type': ServicePackage.PackageType.FEATURED_JOB,
                'price': 200000,
                'duration_days': 30,
                'description': 'Đẩy tin lên đầu trang tìm kiếm liên tục 30 ngày.',
            },
            {
                'name': 'Hồ sơ Ứng viên Ưu tiên (7 ngày)',
                'package_type': ServicePackage.PackageType.PRIORITY_PROFILE,
                'price': 50000,
                'duration_days': 7,
                'description': 'Ghim hồ sơ lên vị trí ưu tiên trên đầu danh sách ứng viên trong 7 ngày.',
            },
            {
                'name': 'Hồ sơ Ứng viên Ưu tiên (30 ngày)',
                'package_type': ServicePackage.PackageType.PRIORITY_PROFILE,
                'price': 120000,
                'duration_days': 30,
                'description': 'Nổi bật hồ sơ ứng viên ưu tiên liên tục 30 ngày.',
            },
        ]
        for pkg in packages:
            ServicePackage.objects.get_or_create(name=pkg['name'], defaults=pkg)

        self.stdout.write(self.style.SUCCESS('Initialized baseline Master Data successfully.'))
