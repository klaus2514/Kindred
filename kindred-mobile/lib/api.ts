import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL } from '../config/api';

export async function getToken() {
  return SecureStore.getItemAsync('kindred_token');
}

export async function apiRequest(
  endpoint: string,
  options: RequestInit = {}
) {
  const token = await getToken();

  if (!token) {
    throw new Error('Your session has expired. Please log in again.');
  }

  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || `Request failed (${response.status})`
    );
  }

  return data;
}