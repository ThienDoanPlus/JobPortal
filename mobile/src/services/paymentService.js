import apiClient from './apiClient';

export const paymentService = {
  async listPackages(packageType) {
    const res = await apiClient.get('/api/packages/', {
      params: packageType ? { package_type: packageType } : {},
    });
    return res.data;
  },

  async createPayment(payload) {
    const res = await apiClient.post('/api/payments/create/', payload);
    return res.data;
  },

  async listTransactions(params = {}) {
    const res = await apiClient.get('/api/payments/transactions/', { params });
    return res.data;
  },
};
