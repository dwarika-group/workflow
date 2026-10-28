export const API_ORIGIN: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

export const apiUrl = (path: string): string => (path.startsWith('/') ? `${API_ORIGIN}${path}` : path);
