import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import EmployerProfile, User
from apps.jobs.models import Category, Job, Location
from apps.payments.models import ServicePackage


class Command(BaseCommand):
    help = 'Import ready-to-use UAT seed data JSON (5 categories, 5 locations, 3 packages, 6 employers, 45 active jobs)'

    def add_arguments(self, parser):
        default_path = Path(settings.BASE_DIR) / 'fixtures' / 'seed_data_45_jobs.json'
        parser.add_argument(
            '--file',
            type=str,
            default=str(default_path),
            help='Path to seed JSON file (default: backend/fixtures/seed_data_45_jobs.json)',
        )
        parser.add_argument(
            '--password',
            type=str,
            default='JobPortal@123',
            help='Default password for imported sample employer accounts (default: JobPortal@123)',
        )
        parser.add_argument(
            '--reset',
            action='store_true',
            help='Delete previously imported seed jobs for these sample employers before re-importing',
        )

    @transaction.atomic
    def handle(self, *args, **options):
        json_path = Path(options['file'])
        if not json_path.exists():
            raise CommandError(f'Seed file not found: {json_path}')

        try:
            payload = json.loads(json_path.read_text(encoding='utf-8'))
        except json.JSONDecodeError as exc:
            raise CommandError(f'Invalid JSON in {json_path}: {exc}') from exc

        default_password = options['password']
        admin_user = User.objects.filter(role=User.Role.ADMIN).first() or User.objects.filter(is_superuser=True).first()
        now = timezone.now()

        # 1. Categories
        cat_map = {}
        for item in payload.get('categories', []):
            obj, _ = Category.objects.update_or_create(
                slug=item['slug'],
                defaults={
                    'name': item['name'],
                    'is_active': item.get('is_active', True),
                },
            )
            cat_map[item['id']] = obj

        # 2. Locations
        loc_map = {}
        for item in payload.get('locations', []):
            obj, _ = Location.objects.update_or_create(
                name=item['name'],
                defaults={'is_active': item.get('is_active', True)},
            )
            loc_map[item['id']] = obj

        # 3. Service Packages
        pkg_count = 0
        for item in payload.get('service_packages', []):
            ServicePackage.objects.update_or_create(
                name=item['name'],
                defaults={
                    'package_type': item['package_type'],
                    'price': Decimal(str(item['price'])),
                    'duration_days': int(item['duration_days']),
                    'description': item.get('description', ''),
                    'is_active': item.get('is_active', True),
                },
            )
            pkg_count += 1

        # 4. Sample Employers (5 APPROVED + 1 PENDING)
        emp_map = {}
        for item in payload.get('sample_employers', []):
            user, created = User.objects.get_or_create(
                username=item['username'],
                defaults={
                    'email': item['email'],
                    'role': User.Role.EMPLOYER,
                    'full_name': item.get('full_name') or item['company_name'],
                    'phone': item.get('phone', ''),
                    'avatar_url': item['company_logo_url'],
                    'is_active': True,
                },
            )
            if created:
                user.set_password(default_password)
                user.save(update_fields=['password'])
            else:
                user.email = item['email']
                user.role = User.Role.EMPLOYER
                user.avatar_url = item['company_logo_url']
                user.save(update_fields=['email', 'role', 'avatar_url'])

            approval_status = item.get('approval_status', EmployerProfile.ApprovalStatus.PENDING)
            ep_defaults = {
                'company_name': item['company_name'],
                'company_logo_url': item['company_logo_url'],
                'tax_code': item['tax_code'],
                'company_address': item['company_address'],
                'company_description': item.get('company_description', item['company_name']),
                'approval_status': approval_status,
                'approved_by': admin_user if approval_status == EmployerProfile.ApprovalStatus.APPROVED else None,
                'approved_at': now if approval_status == EmployerProfile.ApprovalStatus.APPROVED else None,
            }
            ep, _ = EmployerProfile.objects.update_or_create(user=user, defaults=ep_defaults)
            emp_map[item['id']] = ep

        if options['reset']:
            Job.objects.filter(employer__in=list(emp_map.values())).delete()

        # 5. Jobs (45 Active Jobs)
        created_jobs = 0
        updated_jobs = 0
        for item in payload.get('jobs', []):
            employer = emp_map[item['employer_id']]
            category = cat_map[item['category_id']]
            location = loc_map[item['location_id']]
            is_featured = bool(item.get('is_featured', False))
            deadline_val = date.fromisoformat(item['deadline'])

            _, created = Job.objects.update_or_create(
                employer=employer,
                title=item['title'],
                defaults={
                    'category': category,
                    'location': location,
                    'description': item['description'],
                    'requirements': item['requirements'],
                    'experience_years': int(item['experience_years']),
                    'salary_min': Decimal(str(item['salary_min'])),
                    'salary_max': Decimal(str(item['salary_max'])),
                    'benefits': item['benefits'],
                    'deadline': deadline_val,
                    'status': item.get('status', Job.Status.ACTIVE),
                    'is_featured': is_featured,
                    'featured_until': (now + timedelta(days=30)) if is_featured else None,
                },
            )
            if created:
                created_jobs += 1
            else:
                updated_jobs += 1

        self.stdout.write(
            self.style.SUCCESS(
                f'Imported seed data successfully: '
                f'{len(cat_map)} categories, {len(loc_map)} locations, {pkg_count} packages, '
                f'{len(emp_map)} employers (password: {default_password}), '
                f'{created_jobs} jobs created, {updated_jobs} jobs updated.'
            )
        )
