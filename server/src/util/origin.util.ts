export const clientOrigin = (): string => {
    const https = process.env.CLIENT_HTTPS === 'true';
    const port = process.env.CLIENT_PORT;
    const defaultPort = https ? '443' : '80';
    const portSuffix = port && port !== defaultPort ? `:${port}` : '';
    return `${https ? 'https' : 'http'}://${process.env.CLIENT_DOMAIN || 'localhost'}${portSuffix}`;
};
