import { light, dark } from './src/config/theme';
import { readClientEnv } from './src/config/env.rules';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tsconfigPaths from 'vite-tsconfig-paths';
import { execFileSync } from 'child_process';
import { readFileSync, readdirSync, writeFileSync } from 'fs';
import { resolve, dirname, extname, relative } from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const configDir = dirname(fileURLToPath(import.meta.url));

const entityDecoderWithoutDom = createRequire(import.meta.url).resolve('decode-named-character-reference');

const getGitCommit = () => {
    try {
        return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: configDir, encoding: 'utf8' }).trim().slice(0, 7);
    } catch {
        return '';
    }
};

const placeholderPattern = /%VITE_[A-Z0-9_]+%/g;
const placeholderTextFiles = new Set(['.html', '.webmanifest', '.json', '.xml', '.txt']);

const listFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = resolve(dir, entry.name);
        return entry.isDirectory() ? listFiles(path) : [path];
    });

const webManifestPlugin = (env: Record<string, string>): Plugin => {
    const templatePath = resolve(configDir, 'public', 'site.webmanifest');
    const lightBackground = light.palette.background.default;
    const darkBackground = dark.palette.background.default;
    const appName = (env.VITE_APP_NAME ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('"', '&quot;');
    const variants = { 'site.webmanifest': light, 'site.dark.webmanifest': dark };
    const render = ({ palette: { background } }: typeof light) =>
        readFileSync(templatePath, 'utf-8')
            .replaceAll('%BODY_COLOR%', background.default)
            .replaceAll('%NAVIGATION_COLOR%', background.paper)
            .replace(placeholderPattern, (placeholder) => {
                const name = placeholder.slice(1, -1);
                if (!env[name]) throw new Error(`site.webmanifest uses ${placeholder} but ${name} is empty or not set`);
                return JSON.stringify(env[name]).slice(1, -1);
            });
    let outDir = 'dist';
    let isBuild = false;
    return {
        name: 'web-manifest',
        transformIndexHtml: {
            order: 'pre',
            handler: (html) =>
                html
                    .replaceAll('%BODY_LIGHT%', lightBackground)
                    .replaceAll('%BODY_DARK%', darkBackground)
                    .replaceAll('%VITE_APP_NAME%', () => appName),
        },
        configResolved(config) {
            outDir = resolve(config.root, config.build.outDir);
            isBuild = config.command === 'build';
        },
        configureServer(server) {
            for (const [file, theme] of Object.entries(variants)) {
                server.middlewares.use('/' + file, (_req, res, next) => {
                    try {
                        res.setHeader('Content-Type', 'application/manifest+json');
                        res.end(render(theme));
                    } catch (error) {
                        next(error);
                    }
                });
            }
        },
        closeBundle() {
            if (!isBuild) return;
            for (const [file, theme] of Object.entries(variants)) writeFileSync(resolve(outDir, file), render(theme));
            const unreplaced = listFiles(outDir)
                .filter((file) => placeholderTextFiles.has(extname(file)))
                .flatMap((file) =>
                    [...new Set(readFileSync(file, 'utf-8').match(placeholderPattern) ?? [])].map(
                        (placeholder) => `${relative(outDir, file)} still contains ${placeholder}`,
                    ),
                );
            if (unreplaced.length > 0) {
                throw new Error(`These placeholders were not replaced in the build output:\n${unreplaced.join('\n')}`);
            }
        },
    };
};

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const commitId = getGitCommit();
    readClientEnv({ ...env, VITE_FEEDBACK_FORM: env.FEEDBACK_FORM, VITE_COMMIT_ID: commitId });
    return {
        plugins: [react(), tsconfigPaths(), webManifestPlugin(env)],
        define: {
            'import.meta.env.VITE_COMMIT_ID': JSON.stringify(commitId),
            'import.meta.env.VITE_FEEDBACK_FORM': JSON.stringify(env.FEEDBACK_FORM ?? ''),
        },
        resolve: {
            alias: {
                'decode-named-character-reference': entityDecoderWithoutDom,
            },
        },
        worker: {
            format: 'es',
        },
        server: {
            fs: {
                allow: [
                    searchForWorkspaceRoot(configDir),
                    resolve(configDir, '../server/src/util/checklistLimits.ts'),
                    resolve(configDir, '../server/src/util/repeatDay.ts'),
                    resolve(configDir, '../server/src/util/formPassword.ts'),
                    resolve(configDir, '../server/src/util/projectForms.ts'),
                    resolve(configDir, '../server/src/util/searchMatch.ts'),
                    resolve(configDir, '../server/src/util/chainlistSearch.ts'),
                    resolve(configDir, '../server/src/util/deviceLimits.ts'),
                    resolve(configDir, '../server/src/util/deviceCountries.json'),
                    resolve(configDir, '../server/src/util/deviceOrder.ts'),
                    resolve(configDir, '../server/src/util/storageLimits.ts'),
                ],
            },
            proxy: {
                '/api/v1/ws': {
                    target: `http://${env.VITE_API_HOST}:${env.VITE_API_PORT}`,
                    changeOrigin: true,
                    ws: true,
                },
                '/api': {
                    target: `http://${env.VITE_API_HOST}:${env.VITE_API_PORT}`,
                    changeOrigin: true,
                },
                '/uploads': {
                    target: `http://${env.VITE_API_HOST}:${env.VITE_API_PORT}`,
                    changeOrigin: true,
                },
            },
        },
    };
});
