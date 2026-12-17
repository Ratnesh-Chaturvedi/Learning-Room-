import apiClient from './client';
import {
  cachedFetch,
  peekCachedData,
  subscribeCacheKey,
  invalidateCachePrefix,
} from '../utils/apiCache';

export const userApi = {
  // Update profile details (name, avatar)
  updateProfile: async (updates) => {
    const res = await apiClient.patch('/users/profile', updates);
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
