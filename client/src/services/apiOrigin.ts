import { API_URL } from 'config/env';

export const API_ORIGIN: string = API_URL.replace(/\/+$/, '');

export const apiUrl = (path: string): string => (path.startsWith('/') ? `${API_ORIGIN}${path}` : path);
