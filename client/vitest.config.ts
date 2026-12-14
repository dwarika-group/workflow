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
        env: { VITE_TIMEZONE: 'Asia/Kolkata', VITE_MAX_TIMELINE_TABS: '3' },
    },
});
