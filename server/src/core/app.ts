import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import helmet from 'helmet';
import cookie from 'cookie';
import client from 'prom-client';
import routes from './routes';
import { sendSuccess, sendError } from 'util/response.util';
import logger from 'util/logger.util';
import { clientOrigin } from 'util/origin.util';
import { limited } from 'middleware/limited.middleware';
import { certify } from 'middleware/certify.middleware';
import { idempotent } from 'middleware/idempotency.middleware';
import { errorHandler } from 'middleware/error.middleware';
import { trackActivity } from 'middleware/activity.middleware';
import { NOTE_MAX_LENGTH } from 'util/noteFormat';

const app = express();

app.set('trust proxy', 1);

const register = new client.Registry();
client.collectDefaultMetrics({ register });

app.use(helmet());
app.use(
    cors({
        origin: clientOrigin(),
        credentials: true,
        allowedHeaders: [
            'Content-Type',
            'certificate',
            'X-CSRF-Token',
            'X-Client-Time',
            'X-Activity',
            'X-Device-Id',
            'X-Form-Password',
            'Idempotency-Key',
        ],
        maxAge: 7200,
    }),
);
app.use((req, res, next) => {
    req.cookies = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
    next();
});

app.use(
    morgan(':method :url :status :res[content-length] - :response-time ms', {
        stream: { write: (message) => logger.info(message.trim()) },
        skip: (req) => req.url === '/health',
    }),
);
app.use(trackActivity);

// A JSON-escaped UTF-16 code unit can take six bytes, plus the request envelope.
app.put('/api/v1/employees/me/note/modify', express.json({ limit: NOTE_MAX_LENGTH * 6 + 1024 }));
app.use(express.json());

app.use('/api/v1', certify);
app.use('/api/v1', limited);
app.use('/api/v1', idempotent);

app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.get('/metrics', async (req, res) => {
    res.setHeader('Content-Type', register.contentType);
    res.send(await register.metrics());
});

app.use('/api/v1', routes);
app.get('/api/v1', (req, res) => {
    return sendSuccess(res).message('Server is running.').send();
});

app.use((req, res) => {
    logger.warn(`[404] ${req.method} ${req.originalUrl} - Route not found.`);
    return sendError(res).message('Route could not be found.').code(404).send();
});

app.use(errorHandler);

export = app;
