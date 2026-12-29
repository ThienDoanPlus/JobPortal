import apiClient from './apiClient';

export const applicationService = {
  async applyJob(jobId, formData) {
    const res = await apiClient.post(`/api/jobs/${jobId}/apply/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async getMyApplications() {
    const res = await apiClient.get('/api/candidate/applications/');
    return res.data;
  },

  async getJobApplicants(jobId) {
    const res = await apiClient.get(`/api/employer/jobs/${jobId}/applications/`);
    return res.data;
  },

  async evaluateApplication(appId, payload) {
    const res = await apiClient.patch(`/api/employer/applications/${appId}/evaluate/`, payload);
    return res.data;
  },
};
