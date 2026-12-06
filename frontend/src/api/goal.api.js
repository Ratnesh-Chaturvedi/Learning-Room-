import apiClient from './client';
import {
  cachedFetch,
  peekCachedData,
  setCachedData,
  subscribeCacheKey,
  invalidateCachePrefix,
} from '../utils/apiCache';

export const goalApi = {
  // Retrieve user goals and to-dos (cached + deduplicated + SWR)
  getGoals: async (filter = 'all', options = {}) => {
    return cachedFetch(
      `goals:${filter}`,
      () => apiClient.get('/goals', { params: { filter } }),
      options
    );
  },

  // Synchronously read cached goals
  peekGoals: (filter = 'all') => peekCachedData(`goals:${filter}`),

  // Update cached goals directly (keeps Home & Activity widgets synchronized)
  setCachedGoals: (goals, filter = 'all') =>
    setCachedData(`goals:${filter}`, { data: { count: goals.length, goals } }),

  // Subscribe to background revalidation updates
  subscribeGoals: (filter = 'all', cb) => subscribeCacheKey(`goals:${filter}`, cb),

  // Create new goal or to-do task
  createGoal: async (payload) => {
    const res = await apiClient.post('/goals', payload);
    invalidateCachePrefix('goals:');
    return res;
  },

  // Update existing goal or task
  updateGoal: async (goalId, updates) => {
    const res = await apiClient.patch(`/goals/${goalId}`, updates);
    invalidateCachePrefix('goals:');
    return res;
  },

  // Toggle goal completion status
  toggleGoal: async (goalId) => {
    const res = await apiClient.patch(`/goals/${goalId}/toggle`);
    invalidateCachePrefix('goals:');
    return res;
  },

  // Delete goal or to-do item
  deleteGoal: async (goalId) => {
    const res = await apiClient.delete(`/goals/${goalId}`);
    invalidateCachePrefix('goals:');
    return res;
  },
};

export default goalApi;

