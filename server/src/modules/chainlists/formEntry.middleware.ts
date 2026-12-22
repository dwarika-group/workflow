import type { Request, Response, NextFunction } from 'express';
import { requireAuthenticatedFormEntry } from './chainlists.service';
import { FORM_PASSWORD_HEADER } from 'util/formPassword';
import type { ProjectBlueprintParam } from './chainlists.validation';
import { cookieValues, verifyAccess, verifyFirst } from 'util/token.util';
import { resolveUser } from 'util/user.util';
import type { HttpError } from 'util/errors.util';
import { formPassword } from 'middleware/formPassword.middleware';

export const authorizeFormEntry = async (req: Request, res: Response, next: NextFunction) => {
    const { project_id, blueprint_id } = req.params as unknown as ProjectBlueprintParam;
    res.locals.formProject = await requireAuthenticatedFormEntry(
        project_id,
        blueprint_id,
        req.get(FORM_PASSWORD_HEADER) || null,
    );
    next();
};

const signedInUser = async (req: Request) => {
    const tokens = cookieValues(req.headers.cookie, 'access');
    const csrfToken = req.headers['x-csrf-token'];
    if (tokens.length === 0 || !req.cookies?.csrf || req.cookies.csrf !== csrfToken) return null;
    try {
        const { decoded } = await verifyFirst(tokens, verifyAccess);
        const user = await resolveUser(decoded.sub);
        return user && !user.deleted_at ? user : null;
    } catch {
        return null;
    }
};

export const authorizeFormUpload = async (req: Request, res: Response, next: NextFunction) => {
    const user = await signedInUser(req);
    if (!user) return formPassword(req, res, next);
    req.user = user;
    try {
        await authorizeFormEntry(req, res, next);
    } catch (error) {
        const { code } = error as HttpError;
        if (code !== 403 && code !== 404) throw error;
        return formPassword(req, res, next);
    }
};

export const mergeFormQuery = (wrapped: boolean) => (req: Request, _res: Response, next: NextFunction) => {
    const queryStart = req.originalUrl.indexOf('?');
    if (queryStart === -1) return next();

    const body: unknown = req.body;
    if (wrapped && body !== undefined && (body === null || typeof body !== 'object' || Array.isArray(body))) {
        return next();
    }
    const wrapper = wrapped ? (body as { items?: unknown } | undefined) : undefined;
    const items = wrapped ? wrapper?.items : body;
    if (items !== undefined && !Array.isArray(items)) return next();

    const bodyLabels = new Set(
        (items ?? []).flatMap((entry) => (typeof entry?.label === 'string' ? [entry.label] : [])),
    );
    const queryItems = [...new URLSearchParams(req.originalUrl.slice(queryStart + 1))]
        .filter(([label]) => !bodyLabels.has(label))
        .map(([label, data]) => ({ label, data }));
    if (queryItems.length > 0) {
        const merged = [...(items ?? []), ...queryItems];
        req.body = wrapped ? { ...wrapper, items: merged } : merged;
    }
    next();
};
