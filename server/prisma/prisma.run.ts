import path from 'path';
import dotenv from 'dotenv';
import { spawnSync } from 'child_process';

dotenv.config({ path: path.join(__dirname, '../.env') });

const { DATABASE_URL } = require('./prisma.config') as { DATABASE_URL: string };

const cmd = process.argv.slice(2).join(' ');
const result = spawnSync(cmd, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, DATABASE_URL },
});
process.exit(result.status ?? 0);
