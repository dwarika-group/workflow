import type { Request, Response, NextFunction } from 'express';
import { requireAuthenticatedFormEntry } from './chainlists.service';
import { FORM_PASSWORD_HEADER } from './timeline/timeline.constants';

export const authorizeFormEntry = async (req: Request, res: Response, next: NextFunction) => {
    const projectId = req.params.project_id as string;
    const blueprintId = req.params.blueprint_id ?? req.body?.blueprint_id ?? null;
    res.locals.formProject = await requireAuthenticatedFormEntry(
        projectId,
        blueprintId,
        req.user!.id,
        req.get(FORM_PASSWORD_HEADER) || null,
    );
    next();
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
