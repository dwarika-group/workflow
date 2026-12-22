import { defineConfig } from 'prisma/config';
import { databaseUrl } from '../src/config/connection.config';

const DB_URL = databaseUrl('direct');

const config = defineConfig({
    schema: 'schema.prisma',
    datasource: {
        url: DB_URL,
    },
});

export = Object.assign(config, { DB_URL });
