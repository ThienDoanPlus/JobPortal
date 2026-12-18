import csv
import io
from ckeditor_uploader.widgets import CKEditorUploadingWidget
from django import forms
from django.contrib import admin, messages
from django.contrib.auth.admin import GroupAdmin, UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group, Permission
from django.http import HttpResponse
from django.utils import timezone
from django.utils.html import escape
from django.utils.safestring import mark_safe
from oauth2_provider.models import Application as OAuthApplication
from openpyxl import Workbook

from apps.accounts.models import CandidateProfile, EmployerProfile, User
from apps.core.admin_site import admin_site
from apps.jobs.models import Job


def export_queryset_csv(modeladmin, request, queryset):
    meta = modeladmin.model._meta
    field_names = [f.name for f in meta.fields if f.name != 'password']
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{meta.model_name}_export.csv"'
    response.write('\ufeff')
    writer = csv.writer(response)
    writer.writerow(field_names)
    for obj in queryset:
        writer.writerow([getattr(obj, f) for f in field_names])
    return response


export_queryset_csv.short_description = 'Xuất dữ liệu đã chọn ra file CSV'


def export_queryset_xlsx(modeladmin, request, queryset):
    meta = modeladmin.model._meta
    field_names = [f.name for f in meta.fields if f.name != 'password']
    wb = Workbook()
    ws = wb.active
    ws.title = meta.model_name[:30]
    ws.append(field_names)
    for obj in queryset:
        ws.append([str(getattr(obj, f) or '') for f in field_names])
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    response = HttpResponse(
        buf.getvalue(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = f'attachment; filename="{meta.model_name}_export.xlsx"'
    return response


export_queryset_xlsx.short_description = 'Xuất dữ liệu đã chọn ra file Excel (.xlsx)'


# --- InlineModelAdmin (StackedInline & TabularInline) ---
class CandidateProfileInline(admin.StackedInline):
    model = CandidateProfile
    extra = 0
    can_delete = False
    verbose_name_plural = 'Hồ sơ Ứng viên (Inline)'


class EmployerProfileInline(admin.StackedInline):
    model = EmployerProfile
    fk_name = 'user'
    extra = 0
    can_delete = False
    verbose_name_plural = 'Hồ sơ Nhà tuyển dụng (Inline)'


class EmployerJobInline(admin.TabularInline):
    model = Job
    extra = 0
    fields = ('title', 'category', 'location', 'salary_min', 'salary_max', 'status', 'is_featured', 'deadline')
    show_change_link = True
    verbose_name_plural = 'Danh sách Tin tuyển dụng của Doanh nghiệp'


# --- CKEditor ModelForm ---
class EmployerProfileAdminForm(forms.ModelForm):
    company_description = forms.CharField(
        label='Mô tả doanh nghiệp',
        widget=CKEditorUploadingWidget(),
    )

    class Meta:
        model = EmployerProfile
        fields = '__all__'


# --- ModelAdmins ---
class UserAdmin(BaseUserAdmin):
    list_display = (
        'id',
        'avatar_preview',
        'username',
        'email',
        'full_name',
        'role_badge',
        'is_active',
        'created_at',
    )
    list_filter = ('role', 'is_active', 'groups', 'created_at')
    search_fields = ('username', 'email', 'full_name', 'phone')
    readonly_fields = ('avatar_preview', 'created_at')
    ordering = ('-created_at',)
    inlines = [CandidateProfileInline, EmployerProfileInline]
    actions = ['lock_selected_users', 'unlock_selected_users', export_queryset_csv, export_queryset_xlsx]

    fieldsets = BaseUserAdmin.fieldsets + (
        ('Thông tin JobPortal', {'fields': ('role', 'full_name', 'phone', 'avatar_url', 'avatar_preview', 'created_at')}),
    )

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}
        js = ('admin/js/custom_admin.js',)

    @admin.display(description='Avatar')
    def avatar_preview(self, obj):
        if obj and obj.avatar_url:
            return mark_safe(
                f'<img src="{escape(obj.avatar_url)}" class="jp-thumb-circle" alt="avatar" />'
            )
        return mark_safe('<span class="jp-muted">—</span>')

    @admin.display(description='Vai trò')
    def role_badge(self, obj):
        color_map = {'ADMIN': 'jp-badge-blue', 'EMPLOYER': 'jp-badge-amber', 'CANDIDATE': 'jp-badge-teal'}
        cls = color_map.get(obj.role, 'jp-badge-gray')
        return mark_safe(f'<span class="jp-badge {cls}">{escape(obj.get_role_display())}</span>')

    @admin.action(description='Khóa tài khoản đã chọn (bỏ qua chính mình)')
    def lock_selected_users(self, request, queryset):
        locked = queryset.exclude(pk=request.user.pk).update(is_active=False)
        self.message_user(request, f'Đã khóa {locked} tài khoản.', level=messages.WARNING)

    @admin.action(description='Mở khóa tài khoản đã chọn')
    def unlock_selected_users(self, request, queryset):
        unlocked = queryset.update(is_active=True)
        self.message_user(request, f'Đã mở khóa {unlocked} tài khoản.', level=messages.SUCCESS)


class CandidateProfileAdmin(admin.ModelAdmin):
    list_display = ('id', 'user', 'experience_years', 'is_priority', 'priority_until', 'cv_link')
    list_filter = ('is_priority',)
    search_fields = ('user__username', 'user__full_name', 'user__email')
    readonly_fields = ('cv_link',)
    actions = [export_queryset_csv, export_queryset_xlsx]

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}

    @admin.display(description='CV mặc định')
    def cv_link(self, obj):
        if obj and obj.default_cv_url:
            return mark_safe(
                f'<a href="{escape(obj.default_cv_url)}" target="_blank" rel="noopener">Mở CV</a>'
            )
        return mark_safe('<span class="jp-muted">Chưa có</span>')


class EmployerProfileAdmin(admin.ModelAdmin):
    form = EmployerProfileAdminForm
    list_display = (
        'id',
        'logo_preview',
        'company_name',
        'user',
        'tax_code',
        'approval_badge',
        'approved_by',
        'approved_at',
    )
    list_filter = ('approval_status', 'approved_at')
    search_fields = ('company_name', 'tax_code', 'user__username', 'user__email')
    readonly_fields = ('logo_preview', 'approved_by', 'approved_at')
    inlines = [EmployerJobInline]
    actions = ['approve_employers', 'reject_employers', export_queryset_csv, export_queryset_xlsx]

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}
        js = ('admin/js/custom_admin.js',)

    @admin.display(description='Logo')
    def logo_preview(self, obj):
        if obj and obj.company_logo_url:
            return mark_safe(
                f'<img src="{escape(obj.company_logo_url)}" class="jp-thumb-square" alt="logo" />'
            )
        return mark_safe('<span class="jp-muted">—</span>')

    @admin.display(description='Trạng thái duyệt')
    def approval_badge(self, obj):
        cls_map = {
            'APPROVED': 'jp-badge-green',
            'PENDING': 'jp-badge-amber',
            'REJECTED': 'jp-badge-red',
        }
        cls = cls_map.get(obj.approval_status, 'jp-badge-gray')
        return mark_safe(f'<span class="jp-badge {cls}">{escape(obj.get_approval_status_display())}</span>')

    @admin.action(description='Phê duyệt các Nhà tuyển dụng đã chọn')
    def approve_employers(self, request, queryset):
        count = queryset.update(
            approval_status=EmployerProfile.ApprovalStatus.APPROVED,
            approved_by=request.user,
            approved_at=timezone.now(),
            rejection_reason='',
        )
        self.message_user(request, f'Đã phê duyệt {count} Nhà tuyển dụng.', level=messages.SUCCESS)

    @admin.action(description='Từ chối các Nhà tuyển dụng đã chọn')
    def reject_employers(self, request, queryset):
        count = queryset.update(
            approval_status=EmployerProfile.ApprovalStatus.REJECTED,
            approved_by=request.user,
            approved_at=timezone.now(),
            rejection_reason='Hồ sơ chưa đạt yêu cầu xác minh doanh nghiệp.',
        )
        self.message_user(request, f'Đã từ chối {count} Nhà tuyển dụng.', level=messages.WARNING)


class PermissionAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'codename', 'content_type')
    list_filter = ('content_type',)
    search_fields = ('name', 'codename')


# Đăng ký tường minh bằng admin_site.register(Model, ModelAdmin)
admin_site.register(User, UserAdmin)
admin_site.register(Group, GroupAdmin)
admin_site.register(Permission, PermissionAdmin)
admin_site.register(CandidateProfile, CandidateProfileAdmin)
admin_site.register(EmployerProfile, EmployerProfileAdmin)
admin_site.register(OAuthApplication)
