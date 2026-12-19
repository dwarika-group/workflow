import { describe, it, expect, afterEach, vi } from 'vitest';
import { clientOrigin } from 'util/origin.util';

const configure = (host: string, port: string, https: boolean) => {
    vi.stubEnv('CLIENT_DOMAIN', host);
    vi.stubEnv('CLIENT_PORT', port);
    vi.stubEnv('CLIENT_HTTPS', String(https));
};

describe('clientOrigin', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('keeps the port for local development', () => {
        configure('localhost', '5173', false);
        expect(clientOrigin()).toBe('http://localhost:5173');
    });

    it('drops the default https port so it matches the browser Origin header', () => {
        configure('app.example.com', '443', true);
        expect(clientOrigin()).toBe('https://app.example.com');
    });

    it('drops the default http port', () => {
        configure('app.example.com', '80', false);
        expect(clientOrigin()).toBe('http://app.example.com');
    });

    it('keeps a non-default https port', () => {
        configure('app.example.com', '8443', true);
        expect(clientOrigin()).toBe('https://app.example.com:8443');
    });

    it('works without a port', () => {
        vi.stubEnv('CLIENT_DOMAIN', 'app.example.com');
        vi.stubEnv('CLIENT_PORT', '');
        vi.stubEnv('CLIENT_HTTPS', 'true');
        expect(clientOrigin()).toBe('https://app.example.com');
    });
});
