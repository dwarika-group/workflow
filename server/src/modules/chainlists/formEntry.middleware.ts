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
