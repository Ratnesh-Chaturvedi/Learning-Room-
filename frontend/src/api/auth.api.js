import apiClient from './client';

export const authApi = {
  // Fetch current user session
  getMe: async () => {
    return apiClient.get('/auth/me');
  },

  // Log out and clear session
  logout: async () => {
    return apiClient.post('/auth/logout');
  },
};

export default authApi;

