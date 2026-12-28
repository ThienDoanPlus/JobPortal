import apiClient from './apiClient';

export const jobService = {
  async getCategories() {
    const res = await apiClient.get('/api/categories/');
    return res.data;
  },

  async getLocations() {
    const res = await apiClient.get('/api/locations/');
    return res.data;
  },

  async listJobs(params = {}) {
    const res = await apiClient.get('/api/jobs/', { params });
    return res.data;
  },

  async getJobDetail(id) {
    const res = await apiClient.get(`/api/jobs/${id}/`);
    return res.data;
  },

  async compareJobs(ids) {
    const res = await apiClient.get('/api/jobs/compare/', {
      params: { ids: ids.join(',') },
    });
    return res.data;
  },

  // Employer CRUD
  async listEmployerJobs() {
    const res = await apiClient.get('/api/employer/jobs/');
    return res.data;
  },

  async createEmployerJob(payload) {
    const res = await apiClient.post('/api/employer/jobs/', payload);
    return res.data;
  },

  async updateEmployerJob(id, payload) {
    const res = await apiClient.patch(`/api/employer/jobs/${id}/`, payload);
    return res.data;
  },

  async deleteEmployerJob(id) {
    const res = await apiClient.delete(`/api/employer/jobs/${id}/`);
    return res.data;
  },
};
