import type { Request, Response, NextFunction } from 'express';
import type { ZodType, ZodIssue } from 'zod';
import { sendError } from 'util/response.util';
import logger from 'util/logger.util';
import { APP_DEBUG } from 'config/env.config';

export type ValidationTarget = 'body' | 'query' | 'params' | 'headers';

export interface ValidationSchema {
    schema: ZodType;
    type: ValidationTarget;
}

const getAtPath = (input: unknown, path: ZodIssue['path']): unknown => {
    let cur = input;
    for (const segment of path) {
        if (cur === null || typeof cur !== 'object') return undefined;
        cur = (cur as Record<string | number, unknown>)[segment as string | number];
    }
    return cur;
};

const DEFAULT_MESSAGE = /^(Invalid\b|Too (big|small):|Unrecognized key)/;

const toLabel = (path: ZodIssue['path'], type: ValidationTarget): string => {
    const name = [...path].reverse().find((segment): segment is string => typeof segment === 'string');
    if (!name) return `Request ${type}`;
    if (name === 'id') return 'ID';
    const words = name
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .replace(/_ids$/, 's')
        .replace(/_id$/, '')
        .replace(/_at$/, '_date')
        .split('_')
        .filter(Boolean);
    if (words.length === 0 || words.length > 2) return 'Field';
    const text = words.join(' ').toLowerCase();
    return text.charAt(0).toUpperCase() + text.slice(1);
};

const describeIssue = (issue: ZodIssue, input: unknown, type: ValidationTarget): string => {
    if (!DEFAULT_MESSAGE.test(issue.message)) return issue.message;
    const label = toLabel(issue.path, type);

    switch (issue.code) {
        case 'invalid_type':
            return getAtPath(input, issue.path) === undefined ? `${label} is required.` : `${label} is invalid.`;
        case 'too_big':
            if (issue.origin === 'array' || issue.origin === 'set') return `Too many ${label.toLowerCase()}.`;
            return `${label} is too ${issue.origin === 'string' ? 'long' : issue.origin === 'date' ? 'late' : 'large'}.`;
        case 'too_small':
            if (issue.origin === 'array' || issue.origin === 'set') return `Too few ${label.toLowerCase()}.`;
            if (issue.origin === 'string') {
                return Number(issue.minimum) <= 1 ? `${label} is required.` : `${label} is too short.`;
            }
            return `${label} is too ${issue.origin === 'date' ? 'early' : 'small'}.`;
        default:
            return `${label} is invalid.`;
    }
};

const run = (req: Request, res: Response, next: NextFunction, schema: ZodType, type: ValidationTarget) => {
    const result = schema.safeParse(req[type]);

    if (!result.success) {
        logger.warn(`[Validation] ${req.method} ${req.originalUrl}` + ` - Validation failed in ${type}.`);

        const errors: Record<string, string[]> = {};
        result.error.issues.forEach((issue) => {
            const key = issue.path.length > 0 ? issue.path.join('.') : type;
            const text = describeIssue(issue, req[type], type);
            (errors[key] ??= []).push(text);
            if (APP_DEBUG) {
                logger.warn(`[Validation] ${req.method} ${req.originalUrl}` + ` - Field "${key}" in ${type}: ${text}`);
            }
        });

        const primaryIssue = result.error.issues[0];
        const message = primaryIssue ? describeIssue(primaryIssue, req[type], type) : `Request ${type} is invalid.`;

        return sendError(res).message(message).error(errors).code(422).send();
    }

    if (type === 'query') {
        Object.defineProperty(req, 'query', {
            value: result.data,
            configurable: true,
            enumerable: true,
            writable: true,
        });
    } else {
        (req as Record<ValidationTarget, unknown>)[type] = result.data;
    }
    next();
};

export const validate =
    ({ schema, type }: ValidationSchema) =>
    (req: Request, res: Response, next: NextFunction): void => {
        run(req, res, next, schema, type);
    };
