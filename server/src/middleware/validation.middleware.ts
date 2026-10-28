import type { Request, Response, NextFunction } from 'express';
import type { ZodType, ZodIssue } from 'zod';
import { sendError } from 'util/response.util';
import logger from 'util/logger.util';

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

const describeIssue = (issue: ZodIssue, input: unknown, type: ValidationTarget): string => {
    const key = issue.path.length > 0 ? issue.path.join('.') : type;
    const rawValue = getAtPath(input, issue.path);

    if (issue.code === 'invalid_type' && rawValue === undefined) {
        return `Missing required field ${key}.`;
    }
    if (issue.code === 'too_big') {
        if (!issue.message.startsWith('Too big:')) return issue.message;
        return `Field ${key} is too long.`;
    }
    if (issue.code === 'too_small') {
        if (!issue.message.startsWith('Too small:')) return issue.message;
        return `Field ${key} is too short.`;
    }
    if (issue.code === 'custom' && issue.message) {
        return issue.message;
    }
    return `Invalid value for field ${key}.`;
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
            if (process.env.APP_DEBUG === 'true') {
                logger.warn(`[Validation] ${req.method} ${req.originalUrl}` + ` - Field "${key}" in ${type}: ${text}`);
            }
        });

        const primaryIssue = result.error.issues[0];
        const message = primaryIssue ? describeIssue(primaryIssue, req[type], type) : `Invalid data in ${type}.`;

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
