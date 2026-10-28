import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tsconfigPaths from 'vite-tsconfig-paths'
import { execSync } from 'child_process'
import { readFileSync, readdirSync, writeFileSync } from 'fs'
import { resolve, dirname, extname, relative } from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const configDir = dirname(fileURLToPath(import.meta.url))

const entityDecoderWithoutDom = createRequire(import.meta.url).resolve('decode-named-character-reference')

const getGitCommit = () => {
    try { return execSync('git rev-parse --short HEAD').toString().trim(); }
    catch { return ''; }
}

const placeholderPattern = /%VITE_[A-Z0-9_]+%/g
const placeholderTextFiles = new Set(['.html', '.webmanifest', '.json', '.xml', '.txt'])

const listFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = resolve(dir, entry.name)
        return entry.isDirectory() ? listFiles(path) : [path]
    })

const webManifestPlugin = (env: Record<string, string>): Plugin => {
    const templatePath = resolve(configDir, 'public', 'site.webmanifest')
    const render = () =>
        readFileSync(templatePath, 'utf-8').replace(placeholderPattern, (placeholder) => {
            const name = placeholder.slice(1, -1)
            if (!env[name]) throw new Error(`site.webmanifest uses ${placeholder} but ${name} is empty or not set`)
            return JSON.stringify(env[name]).slice(1, -1)
        })
    let outDir = 'dist'
    let isBuild = false
    return {
        name: 'web-manifest',
        configResolved(config) {
            outDir = resolve(config.root, config.build.outDir)
            isBuild = config.command === 'build'
        },
        configureServer(server) {
            server.middlewares.use('/site.webmanifest', (_req, res, next) => {
                try {
                    const manifest = render()
                    res.setHeader('Content-Type', 'application/manifest+json')
                    res.end(manifest)
                } catch (error) {
                    next(error)
                }
            })
        },
        closeBundle() {
            if (!isBuild) return
            writeFileSync(resolve(outDir, 'site.webmanifest'), render())
            const unreplaced = listFiles(outDir)
                .filter((file) => placeholderTextFiles.has(extname(file)))
                .flatMap((file) =>
                    [...new Set(readFileSync(file, 'utf-8').match(placeholderPattern) ?? [])].map(
                        (placeholder) => `${relative(outDir, file)} still contains ${placeholder}`,
                    ),
                )
            if (unreplaced.length > 0) {
                throw new Error(`These placeholders were not replaced in the build output:\n${unreplaced.join('\n')}`)
            }
        },
    }
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '')
    return {
        plugins: [react(), tsconfigPaths(), webManifestPlugin(env)],
        define: {
            'import.meta.env.VITE_COMMIT_ID': JSON.stringify(getGitCommit()),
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
    }
})
