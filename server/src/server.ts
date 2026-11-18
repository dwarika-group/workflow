import 'dotenv/config';
process.env.TZ = process.env.TIMEZONE || 'UTC';

import { addPath } from 'app-module-path';
addPath(__dirname);

import http from 'http';
import app from './core/app';
import logger from './util/logger.util';
import { connectDatabase } from './config/database.config';
import { connectRedis } from './config/cache.config';
import { setup as setupSocketServer, setPublicFormResolver } from './core/socket';
import { resolvePublicFormMessage } from 'modules/chainlists/chainlists.service';
import { start as startBroadcastJob } from 'modules/broadcasts/broadcasts.job';
import { start as startChecklistJob } from 'modules/checklists/repeating/repeating.job';
import { start as startReminderJob } from 'modules/checklists/reminder.job';
import { start as startChainlistJob } from 'modules/pipelines/repeating/repeating.job';
import { start as startNotificationJob } from 'job/notification.job';
import { start as startEmployeeActivityJob } from 'modules/attendance/activity/activity.job';
import { start as startEmployeeBirthdayJob } from 'modules/employees/birthday.job';
import {
    start as startEmployeePresenceJob,
    stop as stopEmployeePresenceJob,
} from 'modules/employees/employees.activity.job';

let server: http.Server | undefined;

const startServer = async (): Promise<void> => {
    try {
        await Promise.all([connectDatabase(), connectRedis()]);

        server = http.createServer(app);
        setupSocketServer(server);
        setPublicFormResolver(resolvePublicFormMessage);

        server.listen(process.env.APP_PORT, () => {
            logger.info(`✅ Server Ready: port ${process.env.APP_PORT}`);
            startBroadcastJob();
            startChecklistJob();
            startReminderJob();
            startChainlistJob();
            startNotificationJob();
            startEmployeeActivityJob();
            startEmployeeBirthdayJob();
            startEmployeePresenceJob();
        });
    } catch (error) {
        logger.error(`❌ Startup Error: ${(error as Error).message}`);
        process.exit(1);
    }
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

function shutdown() {
    stopEmployeePresenceJob();
    logger.warn('⚠️ Shutting down server...');
    if (server) {
        server.close(() => {
            logger.info('✅ Server closed successfully.');
            process.exit(0);
        });
    } else {
        process.exit(0);
    }
}

startServer();
