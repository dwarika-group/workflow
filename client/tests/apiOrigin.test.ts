import { afterEach, describe, expect, it, vi } from 'vitest';

const loadWith = async (value: string) => {
    vi.resetModules();
    vi.stubEnv('VITE_API_URL', value);
    return import('services/apiOrigin');
};

describe('apiOrigin', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('stays same-origin when no API URL is configured', async () => {
        const { API_ORIGIN, apiUrl } = await loadWith('');
        expect(API_ORIGIN).toBe('');
        expect(apiUrl('/api/v1/employees/e1/types/avatar/files/a.webp/show')).toBe(
            '/api/v1/employees/e1/types/avatar/files/a.webp/show',
        );
    });

    it('prefixes root-relative paths with the configured API origin', async () => {
        const { API_ORIGIN, apiUrl } = await loadWith('https://api.example.com');
        expect(API_ORIGIN).toBe('https://api.example.com');
        expect(apiUrl('/api/v1/authenticate/token/refresh')).toBe(
            'https://api.example.com/api/v1/authenticate/token/refresh',
        );
    });

    it('drops trailing slashes from the configured origin', async () => {
        const { API_ORIGIN } = await loadWith('https://api.example.com//');
        expect(API_ORIGIN).toBe('https://api.example.com');
    });

    it('leaves absolute URLs untouched', async () => {
        const { apiUrl } = await loadWith('https://api.example.com');
        expect(apiUrl('https://files.example.com/a.pdf')).toBe('https://files.example.com/a.pdf');
    });
});
