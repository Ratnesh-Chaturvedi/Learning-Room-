import apiClient from './client';
import {
  cachedFetch,
  peekCachedData,
  subscribeCacheKey,
  invalidateCachePrefix,
} from '../utils/apiCache';

export const userApi = {
  // Fetch user profile and stats (cached)
  getProfile: async (options = {}) => {
    return cachedFetch('user:profile', () => apiClient.get('/users/profile'), options);
  },

  // Update profile details (name, avatar)
  updateProfile: async (updates) => {
    const res = await apiClient.patch('/users/profile', updates);
    invalidateCachePrefix('user:profile');
    invalidateCachePrefix('my-rooms:');
    return res;
  },

  // Upload user avatar image
  uploadAvatar: async (fileOrFormData) => {
    let formData;
    if (fileOrFormData instanceof FormData) {
      formData = fileOrFormData;
    } else {
      formData = new FormData();
      formData.append('avatar', fileOrFormData);
    }

    const res = await apiClient.post('/users/avatar', formData);
    invalidateCachePrefix('user:profile');
    invalidateCachePrefix('my-rooms:');
    return res;
  },

  // Fetch rooms created and joined by user (cached + deduplicated + SWR)
  getMyRooms: async (filter = 'all', options = {}) => {
    return cachedFetch(
      `my-rooms:${filter}`,
      () => apiClient.get('/users/my-rooms', { params: { filter } }),
      options
    );
  },

  // Synchronously read cached rooms for instant render without loading flicker
  peekMyRooms: (filter = 'all') => peekCachedData(`my-rooms:${filter}`),

  // Subscribe to background revalidation updates for user rooms
  subscribeMyRooms: (filter = 'all', cb) => subscribeCacheKey(`my-rooms:${filter}`, cb),
};

export default userApi;
