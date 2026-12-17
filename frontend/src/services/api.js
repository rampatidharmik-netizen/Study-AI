import axios from 'axios';
import { auth, isFirebaseConfigured } from './firebase';

export const LOCAL_TOKEN_KEY = 'studyai_local_token';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

api.interceptors.request.use(async (config) => {
  if (auth?.currentUser) {
    const token = await auth.currentUser.getIdToken();
    config.headers.Authorization = `Bearer ${token}`;
  } else if (!isFirebaseConfigured) {
    const localToken = localStorage.getItem(LOCAL_TOKEN_KEY);
    if (localToken) {
      config.headers.Authorization = `Bearer ${localToken}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const serverMsg = error.response?.data?.error;
    const networkMsg =
      error.code === 'ECONNABORTED'
        ? 'Request timed out. The server or AI service took too long to respond.'
        : !error.response
          ? 'Unable to connect to the StudyAI backend server. Please verify it is running.'
          : null;
    const message = serverMsg || networkMsg || 'Something went wrong. Please try again.';
    return Promise.reject(new Error(message));
  }
);

export default api;
export { API_BASE_URL };
