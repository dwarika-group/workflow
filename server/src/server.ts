import 'dotenv/config';
import { APP_PORT, TIMEZONE } from './config/env.config';
process.env.TZ = TIMEZONE;

import { addPath } from 'app-module-path';
addPath(__dirname);

import http from 'http';
import app from './core/app';
import logger from './util/logger.util';
import { connectDatabase } from './config/database.config';
import { connectRedis } from './config/cache.config';
import {
    setup as setupSocketServer,
    onDeviceSocket,
    onUserSocket,
    setDeviceSocketVerifier,
    setPresenceListener,
    setPublicFormResolver,
} from './core/socket';
import { resolvePublicFormMessage } from 'modules/chainlists/chainlists.service';
import { verifyDeviceSocket } from 'modules/attendance/devices/devices.socket';
import { publishDevicePresence } from 'modules/attendance/devices/devices.activity';
import { handleVitalsDevice, handleVitalsWatcher } from 'modules/attendance/devices/devices.vitals';
import { handleLogsDevice, handleLogsWatcher } from 'modules/attendance/devices/devices.logs';
import { publishEmployeePresence } from 'modules/attendance/activity/activity.service';
import { start as startBroadcastJob } from 'modules/broadcasts/broadcasts.job';
import { start as startChecklistJob } from 'modules/checklists/repeating/repeating.job';
import { start as startReminderJob } from 'modules/checklists/reminder.job';
import { start as startChainlistJob } from 'modules/pipelines/repeating/repeating.job';
import { start as startNotificationJob } from 'job/notification.job';
import { start as startFileDeletionJob } from 'job/fileDeletion.job';
import { start as startPerformanceLeaderboardJob } from 'modules/performance/leaderboard/leaderboard.job';
import { start as startEmployeeBirthdayJob } from 'modules/employees/birthday.job';

let server: http.Server | undefined;

const startServer = async (): Promise<void> => {
    try {
        await Promise.all([connectDatabase(), connectRedis()]);

        server = http.createServer(app);
        setupSocketServer(server);
        setPublicFormResolver(resolvePublicFormMessage);
        setDeviceSocketVerifier(verifyDeviceSocket);
        onUserSocket(handleVitalsWatcher);
        onDeviceSocket(handleVitalsDevice);
        onUserSocket(handleLogsWatcher);
        onDeviceSocket(handleLogsDevice);
        setPresenceListener((kind, id) => {
            const publish = kind === 'employee' ? publishEmployeePresence(id) : publishDevicePresence(id);
            publish.catch((error: Error) =>
                logger.warn(`[Presence] Could not publish ${kind} ${id}: ${error.message}`),
            );
        });

        server.listen(APP_PORT, () => {
            logger.info(`✅ Server Ready: port ${APP_PORT}`);
            startBroadcastJob();
            startChecklistJob();
            startReminderJob();
            startChainlistJob();
            startNotificationJob();
            startFileDeletionJob();
            startPerformanceLeaderboardJob();
            startEmployeeBirthdayJob();
        });
    } catch (error) {
        logger.error(`❌ Startup Error: ${(error as Error).message}`);
        process.exit(1);
    }
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

function shutdown() {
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
