import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

const srcDir = (name: string) => ({ find: name, replacement: resolve(__dirname, 'src', name) });

export default defineConfig({
    resolve: {
        alias: [srcDir('config'), srcDir('core'), srcDir('job'), srcDir('middleware'), srcDir('modules'), srcDir('util')],
    },
    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        setupFiles: ['tests/setup.ts'],
        testTimeout: 30000,
        hookTimeout: 30000,
        fileParallelism: false,
    },
});
