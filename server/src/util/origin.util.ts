import { clientDomain, clientHttps, clientPort } from 'config/env.config';

export const clientOrigin = (): string => {
    const https = clientHttps();
    const port = clientPort();
    const defaultPort = https ? '443' : '80';
    const portSuffix = port && port !== defaultPort ? `:${port}` : '';
    return `${https ? 'https' : 'http'}://${clientDomain() || 'localhost'}${portSuffix}`;
};
