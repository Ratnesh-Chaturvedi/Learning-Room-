import apiClient from './client';
import {
  cachedFetch,
  peekCachedData,
  subscribeCacheKey,
  invalidateCachePrefix,
} from '../utils/apiCache';

function getSearchRoomsKey(params = {}) {
  const normalized = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return `rooms:search:${normalized}`;
}

function invalidateRoomLists() {
  invalidateCachePrefix('my-rooms:');
  invalidateCachePrefix('rooms:');
}

export const roomApi = {
  // Search and filter rooms (cached + deduplicated + SWR)
  searchRooms: async (params = {}, options = {}) => {
    return cachedFetch(
      getSearchRoomsKey(params),
      () => apiClient.get('/rooms', { params }),
      options
    );
  },

  // Synchronously read cached room search results
  peekSearchRooms: (params = {}) => peekCachedData(getSearchRoomsKey(params)),

  // Subscribe to background revalidation updates for a room search query
  subscribeSearchRooms: (params = {}, cb) => subscribeCacheKey(getSearchRoomsKey(params), cb),

  // Fetch standard room categories
  getCategories: async (options = {}) => {
    return cachedFetch(
      'rooms:categories',
      () => apiClient.get('/rooms/categories'),
      { freshMs: 5 * 60 * 1000, ...options }
    );
  },

  // Get complete room details by code or ID (always live for accurate status)
  getRoomDetails: async (roomCode) => {
    return apiClient.get(`/rooms/${encodeURIComponent(roomCode)}`);
  },

  // Create instant room
  createInstantRoom: async (payload) => {
    const res = await apiClient.post('/rooms/instant', payload);
    invalidateRoomLists();
    return res;
  },

  // Schedule future collaborative room
  scheduleRoom: async (payload) => {
    const res = await apiClient.post('/rooms/schedule', payload);
    invalidateRoomLists();
    return res;
  },

  // Register user as room participant
  joinRoom: async (roomCode) => {
    const res = await apiClient.post(`/rooms/${encodeURIComponent(roomCode)}/join`);
    invalidateRoomLists();
    return res;
  },

  // Remove user from room participants
  leaveRoom: async (roomCode) => {
    const res = await apiClient.post(`/rooms/${encodeURIComponent(roomCode)}/leave`);
    invalidateRoomLists();
    return res;
  },

  // Update room settings (Host only)
  updateRoom: async (roomId, updates) => {
    const res = await apiClient.patch(`/rooms/${roomId}`, updates);
    invalidateRoomLists();
    return res;
  },

  // Start scheduled room early (Host only)
  startRoom: async (roomId) => {
    const res = await apiClient.patch(`/rooms/${roomId}/start`);
    invalidateRoomLists();
    return res;
  },

  // End meeting room (Host only)
  endRoom: async (roomId) => {
    const res = await apiClient.patch(`/rooms/${roomId}/end`);
    invalidateRoomLists();
    return res;
  },

  // Regenerate private invite token (Host only)
  regenerateInvite: async (roomId) => {
    const res = await apiClient.post(`/rooms/${roomId}/regenerate-invite`);
    invalidateRoomLists();
    return res;
  },
};

export default roomApi;

