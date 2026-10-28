import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import logger from 'util/logger.util';

const buildDatabaseUrl = (host: string | undefined, port: string | undefined): string =>
    `postgresql://${process.env.DB_USER}:` +
    `${encodeURIComponent(process.env.DB_PASSWORD as string)}` +
    `@${host}:${port}/${process.env.DB_NAME}${process.env.DB_SSL === 'true' ? '?sslmode=require' : ''}`;

const DATABASE_URL = buildDatabaseUrl(process.env.DB_HOST, process.env.DB_PORT);

const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 15_000 });

export const prisma = new PrismaClient({
    adapter: new PrismaPg(pool),
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
    log: [
        { level: 'warn', emit: 'event' },
        { level: 'error', emit: 'event' },
    ],
});

prisma.$on('warn', (e) => logger.warn(`[Prisma] ${e.message}`));
prisma.$on('error', (e) => logger.error(`[Prisma] ${e.message}`));

export const connectDatabase = async (): Promise<void> => {
    try {
        await prisma.$connect();
        logger.info(`✅ PostgreSQL Ready: ` + `${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`);
    } catch (error) {
        logger.error(`❌ Database Error: ${(error as Error).message}`);
        process.exit(1);
    }
};
