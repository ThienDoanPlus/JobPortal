import csv
import io
from django.http import HttpResponse
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill


def export_report_to_csv(report_data: dict, filename: str = 'admin_report.csv') -> HttpResponse:
    """BR-44: Xuất báo cáo CSV UTF-8 BOM khớp 100% số liệu trên màn hình."""
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    response.write('\ufeff')  # UTF-8 BOM for Excel Vietnamese compatibility

    writer = csv.writer(response)
    kpis = report_data['kpis']
    meta = report_data['filters']

    writer.writerow(['BAO CAO TONG QUAN & TUY BIEN HE THONG JOBPORTAL'])
    writer.writerow(['Chi so', meta['metric'], 'Chu ky', meta['group_by'], 'Tu ngay', meta['from_date'] or 'ALL', 'Den ngay', meta['to_date'] or 'ALL'])
    writer.writerow([])
    writer.writerow(['KPI TONG QUAN', 'GIA TRI'])
    writer.writerow(['Tong so tin dang', kpis['total_jobs']])
    writer.writerow(['Tong so ung vien', kpis['total_candidates']])
    writer.writerow(['Tong so NTD da duyet', kpis['approved_employers']])
    writer.writerow(['Tong doanh thu dich vu (VND)', kpis['total_revenue']])
    writer.writerow([])
    writer.writerow(['Ky thoi gian (Bucket)', 'Gia tri', 'So luong ban ghi'])

    for row in report_data['series']:
        writer.writerow([row['bucket'], row['value'], row['count']])

    writer.writerow(['TONG CONG', report_data['series_total'], sum(r['count'] for r in report_data['series'])])
    return response


def export_report_to_xlsx(report_data: dict, filename: str = 'admin_report.xlsx') -> HttpResponse:
    """BR-44: Xuất báo cáo Excel (.xlsx) theo bộ lọc tùy biến."""
    wb = Workbook()
    ws = wb.active
    ws.title = 'BaoCaoTongHop'

    header_font = Font(bold=True, color='FFFFFF')
    header_fill = PatternFill(start_color='1E3A8A', end_color='1E3A8A', fill_type='solid')
    bold_font = Font(bold=True)

    kpis = report_data['kpis']
    meta = report_data['filters']

    ws.append(['BÁO CÁO TỔNG QUAN & TÙY BIẾN HỆ THỐNG JOBPORTAL'])
    ws['A1'].font = Font(bold=True, size=14)
    ws.append(['Chỉ số', meta['metric'], 'Chu kỳ', meta['group_by'], 'Từ ngày', meta['from_date'] or 'Tất cả', 'Đến ngày', meta['to_date'] or 'Tất cả'])
    ws.append([])

    ws.append(['KPI Tổng quan', 'Giá trị'])
    for col in ('A4', 'B4'):
        ws[col].font = header_font
        ws[col].fill = header_fill

    ws.append(['Tổng số tin đăng', kpis['total_jobs']])
    ws.append(['Tổng số ứng viên', kpis['total_candidates']])
    ws.append(['Tổng số NTD đã duyệt', kpis['approved_employers']])
    ws.append(['Tổng doanh thu dịch vụ (VNĐ)', kpis['total_revenue']])
    ws.append([])

    series_header_row = ws.max_row + 1
    ws.append(['Kỳ thời gian', 'Giá trị', 'Số lượng bản ghi'])
    for col_letter in ('A', 'B', 'C'):
        cell = ws[f'{col_letter}{series_header_row}']
        cell.font = header_font
        cell.fill = header_fill

    for row in report_data['series']:
        ws.append([row['bucket'], row['value'], row['count']])

    total_row = ws.max_row + 1
    ws.append(['TỔNG CỘNG', report_data['series_total'], sum(r['count'] for r in report_data['series'])])
    for col_letter in ('A', 'B', 'C'):
        ws[f'{col_letter}{total_row}'].font = bold_font

    for col in ws.columns:
        max_len = max(len(str(c.value or '')) for c in col)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 42)

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    response = HttpResponse(
        buf.getvalue(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    response['Content-Disposition'] = f'attachment; filename="{filename}"'
    return response
