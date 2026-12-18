import csv
import io
from django.contrib import admin, messages
from django.http import HttpResponse
from django.utils.html import escape
from django.utils.safestring import mark_safe
from openpyxl import Workbook

from apps.core.admin_site import admin_site
from apps.payments.models import ServicePackage, Transaction
from apps.payments.services import activate_transaction_atomic


class TransactionInline(admin.TabularInline):
    model = Transaction
    extra = 0
    fields = ('transaction_code', 'user', 'amount', 'payment_method', 'status', 'created_at')
    readonly_fields = ('transaction_code', 'user', 'amount', 'payment_method', 'status', 'created_at')
    can_delete = False
    show_change_link = True
    verbose_name_plural = 'Lịch sử giao dịch thuộc gói này'


class ServicePackageAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'package_type', 'price', 'duration_days', 'is_active')
    list_filter = ('package_type', 'is_active')
    search_fields = ('name',)
    inlines = [TransactionInline]

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}


class TransactionAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'transaction_code',
        'user',
        'package',
        'amount',
        'payment_method',
        'status_badge',
        'confirmed_by',
        'created_at',
    )
    list_filter = ('status', 'payment_method', 'created_at')
    search_fields = ('transaction_code', 'user__username', 'user__email', 'gateway_trans_id')
    readonly_fields = ('transaction_code', 'gateway_raw_response', 'created_at', 'updated_at')
    actions = ['confirm_cash_transactions', 'export_transactions_csv', 'export_transactions_xlsx']

    class Media:
        css = {'all': ('admin/css/custom_admin.css',)}
        js = ('admin/js/custom_admin.js',)

    @admin.display(description='Trạng thái')
    def status_badge(self, obj):
        cls_map = {
            'SUCCESS': 'jp-badge-green',
            'PENDING': 'jp-badge-amber',
            'FAILED': 'jp-badge-red',
            'CANCELLED': 'jp-badge-gray',
        }
        cls = cls_map.get(obj.status, 'jp-badge-gray')
        return mark_safe(f'<span class="jp-badge {cls}">{escape(obj.get_status_display())}</span>')

    @admin.action(description='Xác nhận thu tiền mặt & kích hoạt gói (CASH PENDING)')
    def confirm_cash_transactions(self, request, queryset):
        confirmed = 0
        for txn in queryset.filter(
            payment_method=Transaction.PaymentMethod.CASH,
            status=Transaction.Status.PENDING,
        ):
            activate_transaction_atomic(
                txn_id=txn.id,
                confirmed_by=request.user,
                raw_response={'confirmed_via': 'django_admin', 'admin': request.user.username},
            )
            confirmed += 1
        self.message_user(
            request,
            f'Đã xác nhận thành công {confirmed} giao dịch tiền mặt và kích hoạt gói dịch vụ.',
            level=messages.SUCCESS,
        )

    @admin.action(description='Xuất lịch sử giao dịch ra file CSV')
    def export_transactions_csv(self, request, queryset):
        response = HttpResponse(content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = 'attachment; filename="transactions_export.csv"'
        response.write('\ufeff')
        writer = csv.writer(response)
        writer.writerow(['Ma giao dich', 'Nguoi dung', 'Goi dich vu', 'So tien (VND)', 'Phuong thuc', 'Trang thai', 'Ngay tao'])
        for t in queryset.select_related('user', 'package'):
            writer.writerow([t.transaction_code, t.user.username, t.package.name, t.amount, t.payment_method, t.status, t.created_at])
        return response

    @admin.action(description='Xuất lịch sử giao dịch ra file Excel (.xlsx)')
    def export_transactions_xlsx(self, request, queryset):
        wb = Workbook()
        ws = wb.active
        ws.title = 'Transactions'
        ws.append(['Mã giao dịch', 'Người dùng', 'Gói dịch vụ', 'Số tiền (VNĐ)', 'Phương thức', 'Trạng thái', 'Ngày tạo'])
        for t in queryset.select_related('user', 'package'):
            ws.append([t.transaction_code, t.user.username, t.package.name, float(t.amount), t.payment_method, t.status, str(t.created_at)])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        response = HttpResponse(
            buf.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = 'attachment; filename="transactions_export.xlsx"'
        return response


# Đăng ký tường minh bằng admin_site.register(Model, ModelAdmin)
admin_site.register(ServicePackage, ServicePackageAdmin)
admin_site.register(Transaction, TransactionAdmin)
