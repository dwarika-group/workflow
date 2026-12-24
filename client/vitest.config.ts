import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const srcRoot = resolve(fileURLToPath(new URL('.', import.meta.url)), 'src');
const srcDir = (name: string) => ({ find: name, replacement: resolve(srcRoot, name) });

export default defineConfig({
    plugins: [tsconfigPaths()],
    resolve: {
        alias: [
            srcDir('components'),
            srcDir('config'),
            srcDir('features'),
            srcDir('hooks'),
            srcDir('layouts'),
            srcDir('providers'),
            srcDir('routes'),
            srcDir('services'),
            srcDir('utils'),
        ],
    },
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        env: {
            VITE_APP_NAME: 'Workflow',
            VITE_APP_KEY: 'test-app-key',
            VITE_ORG_NAME: 'Test Org',
            VITE_ORG_TYPE: 'Test Type',
            VITE_TIMEZONE: 'Asia/Kolkata',
            VITE_COUNTRY_CODE: '+91',
            VITE_TOAST_TTL: '15000',
            VITE_TIMELINE_TABS: '3',
            VITE_PAGINATION_MAX: '100',
            VITE_CLOUD_STORAGE_MAX: '5',
            VITE_LS_KEY: 'test',
        },
    },
});
