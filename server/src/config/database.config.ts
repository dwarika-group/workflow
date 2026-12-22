import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import logger from 'util/logger.util';
import { DB_HOST, DB_NAME, DB_PORT } from './env.config';
import { databaseUrl } from './connection.config';

const pool = new Pool({ connectionString: databaseUrl('pooled'), connectionTimeoutMillis: 15_000 });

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
        logger.info(`✅ PostgreSQL Ready: ${DB_HOST}:${DB_PORT}/${DB_NAME}`);
    } catch (error) {
        logger.error(`❌ Database Error: ${(error as Error).message}`);
        process.exit(1);
    }
};
