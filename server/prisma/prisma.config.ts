import { defineConfig } from 'prisma/config';

const buildDatabaseUrl = (host: string | undefined, port: string | undefined): string =>
    `postgresql://${process.env.DB_USER}:` +
    `${encodeURIComponent(process.env.DB_PASSWORD as string)}` +
    `@${host}:${port}/${process.env.DB_NAME}${process.env.DB_SSL === 'true' ? '?sslmode=require' : ''}`;

const DB_URL = buildDatabaseUrl(process.env.DB_DIRECT_HOST, process.env.DB_DIRECT_PORT);

const config = defineConfig({
    schema: 'schema.prisma',
    datasource: {
        url: DB_URL,
    },
});

export = Object.assign(config, { DB_URL, buildDatabaseUrl });
