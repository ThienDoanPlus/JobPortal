import axios from 'axios';
import apiClient, {
  API_BASE_URL,
  OAUTH2_CLIENT_ID,
  OAUTH2_CLIENT_SECRET,
  clearTokens,
  getAccessToken,
  saveTokens,
} from './apiClient';

export const authService = {
  async login(username, password) {
    const params = new URLSearchParams();
    params.append('grant_type', 'password');
    params.append('username', username.trim());
    params.append('password', password);
    params.append('client_id', OAUTH2_CLIENT_ID);
    params.append('client_secret', OAUTH2_CLIENT_SECRET);

    const res = await axios.post(`${API_BASE_URL}/o/token/`, params.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'ngrok-skip-browser-warning': 'true',
      },
    });
    const { access_token, refresh_token } = res.data;
    await saveTokens(access_token, refresh_token);
    return res.data;
  },

  async register(formData) {
    const res = await apiClient.post('/api/auth/register/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async getMe() {
    const res = await apiClient.get('/api/auth/me/');
    return res.data;
  },

  async updateMe(formData) {
    const res = await apiClient.patch('/api/auth/me/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  async logout() {
    const token = await getAccessToken();
    if (token) {
      try {
        const params = new URLSearchParams();
        params.append('token', token);
        params.append('client_id', OAUTH2_CLIENT_ID);
        params.append('client_secret', OAUTH2_CLIENT_SECRET);
        await axios.post(`${API_BASE_URL}/o/revoke_token/`, params.toString(), {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'ngrok-skip-browser-warning': 'true',
          },
        });
      } catch {
        // Ignore network errors during revoke and always wipe local tokens
      }
    }
    await clearTokens();
  },
};
