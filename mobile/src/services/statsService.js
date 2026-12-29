import apiClient, { API_BASE_URL } from './apiClient';

export const statsService = {
  async getEmployerStats(period = 'month', year = new Date().getFullYear()) {
    const res = await apiClient.get('/api/employer/stats/', {
      params: { period, year },
    });
    return res.data;
  },

  async getAdminCustomReport(params = {}) {
    const res = await apiClient.get('/api/admin/reports/custom/', { params });
    return res.data;
  },

  getAdminReportExportUrl(params = {}, format = 'csv') {
    const qs = new URLSearchParams({ ...params, export: format }).toString();
    return `${API_BASE_URL}/api/admin/reports/custom/?${qs}`;
  },
};
