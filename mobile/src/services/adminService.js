import apiClient from './apiClient';

export const adminService = {
  async listEmployers(status) {
    const res = await apiClient.get('/api/admin/employers/', {
      params: status ? { status } : {},
    });
    return res.data.results || [];
  },

  async verifyEmployer(id, approvalStatus, rejectionReason = '') {
    const res = await apiClient.patch(`/api/admin/employers/${id}/verify/`, {
      approval_status: approvalStatus,
      rejection_reason: rejectionReason,
    });
    return res.data;
  },

  async listUsers(params = {}) {
    const res = await apiClient.get('/api/admin/users/', { params });
    return res.data.results || [];
  },

  async toggleUserActive(id, isActive) {
    const res = await apiClient.patch(`/api/admin/users/${id}/toggle-active/`, {
      is_active: isActive,
    });
    return res.data;
  },

  async listAdminCategories() {
    const res = await apiClient.get('/api/admin/categories/');
    return res.data;
  },
  async createCategory(name) {
    const res = await apiClient.post('/api/admin/categories/', { name });
    return res.data;
  },
  async updateCategory(id, payload) {
    const res = await apiClient.patch(`/api/admin/categories/${id}/`, payload);
    return res.data;
  },
  async deleteCategory(id) {
    const res = await apiClient.delete(`/api/admin/categories/${id}/`);
    return res.data;
  },

  async listAdminLocations() {
    const res = await apiClient.get('/api/admin/locations/');
    return res.data;
  },
  async createLocation(name) {
    const res = await apiClient.post('/api/admin/locations/', { name });
    return res.data;
  },
  async updateLocation(id, payload) {
    const res = await apiClient.patch(`/api/admin/locations/${id}/`, payload);
    return res.data;
  },
  async deleteLocation(id) {
    const res = await apiClient.delete(`/api/admin/locations/${id}/`);
    return res.data;
  },

  async listAdminPackages() {
    const res = await apiClient.get('/api/admin/packages/');
    return res.data;
  },
  async createPackage(payload) {
    const res = await apiClient.post('/api/admin/packages/', payload);
    return res.data;
  },
  async updatePackage(id, payload) {
    const res = await apiClient.patch(`/api/admin/packages/${id}/`, payload);
    return res.data;
  },
  async deletePackage(id) {
    const res = await apiClient.delete(`/api/admin/packages/${id}/`);
    return res.data;
  },

  async listAdminJobs(status) {
    const res = await apiClient.get('/api/admin/jobs/', {
      params: status ? { status } : {},
    });
    return res.data;
  },

  async moderateJob(id, payload) {
    const res = await apiClient.patch(`/api/admin/jobs/${id}/moderate/`, payload);
    return res.data;
  },

  async listAdminApplications() {
    const res = await apiClient.get('/api/admin/applications/');
    return res.data;
  },

  async confirmCashTransaction(id, receiptNote = '') {
    const res = await apiClient.patch(`/api/admin/transactions/${id}/confirm-cash/`, {
      receipt_note: receiptNote,
    });
    return res.data;
  },
};
