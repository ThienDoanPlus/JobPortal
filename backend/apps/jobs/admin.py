import csv
import io
from ckeditor_uploader.widgets import CKEditorUploadingWidget
from django import forms
from django.contrib import admin
from django.http import HttpResponse
from django.utils.html import escape
from django.utils.safestring import mark_safe
from openpyxl import Workbook

from apps.core.admin_site import admin_site
from apps.jobs.models import Application, Category, Job, Location


def export_csv_action(modeladmin, request, queryset):
    meta = modeladmin.model._meta
    field_names = [f.name for f in meta.fields]
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{meta.model_name}_export.csv"'
    response.write('\ufeff')
    writer = csv.writer(response)
    writer.writerow(field_names)
    for obj in queryset:
        writer.writerow([getattr(obj, f) for f in field_names])
    return response


export_csv_action.short_description = 'Xuất file CSV'


def export_xlsx_action(modeladmin, request, queryset):
    meta = modeladmin.model._meta
    field_names = [f.name for f in meta.fields]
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


export_xlsx_action.short_description = 'Xuất file Excel (.xlsx)'


# --- InlineModelAdmin ---
class ApplicationInline(admin.TabularInline):
    model = Application
    extra = 0
    fields = ('candidate', 'status', 'rating_score', 'employer_note', 'cv_preview', 'applied_at')
    readonly_fields = ('cv_preview', 'applied_at')
    show_change_link = True
    verbose_name_plural = 'Danh sách Hồ sơ Ứng tuyển của Tin này'

    @admin.display(description='CV')
    def cv_preview(self, obj):
        if obj and obj.cv_url:
            return mark_safe(f'<a href="{escape(obj.cv_url)}" target="_blank" rel="noopener">Xem CV</a>')
        return '—'


# --- CKEditor ModelForm ---
class JobAdminForm(forms.ModelForm):
    description = forms.CharField(label='Mô tả công việc', widget=CKEditorUploadingWidget())
    requirements = forms.CharField(label='Yêu cầu ứng viên', widget=CKEditorUploadingWidget())
    benefits = forms.CharField(label='Phúc lợi / Đãi ngộ', widget=CKEditorUploadingWidget())

    class Meta:
        model = Job
        fields = '__all__'


# --- ModelAdmins ---
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'slug', 'is_active')
    list_filter = ('is_active',)
    search_fields = ('name', 'slug')
    prepopulated_fields = {'slug': ('name',)}

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}


class LocationAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'is_active')
    list_filter = ('is_active',)
    search_fields = ('name',)

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}


class JobAdmin(admin.ModelAdmin):
    form = JobAdminForm
    list_display = (
        'id',
        'title',
        'employer',
        'category',
        'location',
        'salary_min',
        'salary_max',
        'deadline',
        'status_badge',
        'is_featured',
        'created_at',
    )
    list_filter = ('status', 'is_featured', 'category', 'location', 'created_at')
    search_fields = ('title', 'employer__company_name', 'description')
    readonly_fields = ('created_at', 'updated_at', 'employer_logo_preview')
    inlines = [ApplicationInline]
    actions = ['hide_selected_jobs', export_csv_action, export_xlsx_action]

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}
        js = ('admin/js/custom_admin.js',)

    @admin.display(description='Logo Doanh nghiệp')
    def employer_logo_preview(self, obj):
        if obj and obj.employer and obj.employer.company_logo_url:
            return mark_safe(
                f'<img src="{escape(obj.employer.company_logo_url)}" class="jp-thumb-square" alt="company_logo" />'
            )
        return mark_safe('<span class="jp-muted">—</span>')

    @admin.display(description='Trạng thái')
    def status_badge(self, obj):
        cls_map = {
            'ACTIVE': 'jp-badge-green',
            'HIDDEN': 'jp-badge-amber',
            'EXPIRED': 'jp-badge-gray',
            'DELETED': 'jp-badge-red',
        }
        cls = cls_map.get(obj.status, 'jp-badge-gray')
        return mark_safe(f'<span class="jp-badge {cls}">{escape(obj.get_status_display())}</span>')

    @admin.action(description='Ẩn các tin tuyển dụng đã chọn')
    def hide_selected_jobs(self, request, queryset):
        queryset.update(status=Job.Status.HIDDEN)


class ApplicationAdmin(admin.ModelAdmin):
    list_display = ('id', 'job', 'candidate', 'status_badge', 'rating_stars', 'cv_preview', 'applied_at')
    list_filter = ('status', 'rating_score', 'applied_at')
    search_fields = ('job__title', 'candidate__user__full_name', 'candidate__user__email')
    readonly_fields = ('job', 'candidate', 'cv_url', 'cv_preview', 'cover_letter', 'applied_at', 'updated_at')
    actions = [export_csv_action, export_xlsx_action]

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}

    @admin.display(description='CV Đính kèm')
    def cv_preview(self, obj):
        if obj and obj.cv_url:
            return mark_safe(f'<a href="{escape(obj.cv_url)}" target="_blank" rel="noopener">Mở file CV</a>')
        return mark_safe('<span class="jp-muted">—</span>')

    @admin.display(description='Trạng thái')
    def status_badge(self, obj):
        cls_map = {
            'PENDING': 'jp-badge-gray',
            'REVIEWING': 'jp-badge-blue',
            'INTERVIEW': 'jp-badge-amber',
            'OFFERED': 'jp-badge-green',
            'REJECTED': 'jp-badge-red',
        }
        cls = cls_map.get(obj.status, 'jp-badge-gray')
        return mark_safe(f'<span class="jp-badge {cls}">{escape(obj.get_status_display())}</span>')

    @admin.display(description='Đánh giá')
    def rating_stars(self, obj):
        if obj.rating_score:
            stars = '★' * obj.rating_score + '☆' * (5 - obj.rating_score)
            return mark_safe(f'<span class="jp-stars">{stars} ({obj.rating_score}/5)</span>')
        return mark_safe('<span class="jp-muted">Chưa chấm</span>')


# Đăng ký tường minh bằng admin_site.register(Model, ModelAdmin)
admin_site.register(Category, CategoryAdmin)
admin_site.register(Location, LocationAdmin)
admin_site.register(Job, JobAdmin)
admin_site.register(Application, ApplicationAdmin)
