import winston from 'winston';

const { combine, timestamp, errors, json, colorize, printf } = winston.format;

const consoleFormat = printf(({ level, message, timestamp, stack }) => {
    return `${timestamp} → ${level}: ${stack || message}`;
});

const logger = winston.createLogger({
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    format: combine(timestamp(), errors({ stack: true }), json()),
    transports: [
        new winston.transports.Console({
            format:
                process.env.NODE_ENV !== 'production'
                    ? combine(colorize(), timestamp({ format: 'DD/MM/YYYY HH:mm:ss' }), consoleFormat)
                    : json(),
        }),
    ],
});

export = logger;
