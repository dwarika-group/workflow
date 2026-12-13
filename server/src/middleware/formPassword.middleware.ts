import { checkFormResponseLimit } from 'modules/chainlists/chainlists.service';
import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { sendError } from 'util/response.util';
import { isFormPasswordAccepted } from 'util/settings.util';
import { findProjectBase, findPublicFormNames } from 'modules/chainlists/timeline/timeline.model';
import { findProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { FORM_PASSWORD_HEADER } from 'modules/chainlists/timeline/timeline.constants';

export const formPassword = async (req: Request, res: Response, next: NextFunction) => {
    const { project_id, blueprint_id } = req.params as { project_id: string; blueprint_id: string };
    const setting = await findProjectFormSetting(project_id, blueprint_id);
    if (!setting?.setting_external_form_enabled) {
        return sendError(res).message('Form is not accepting responses.').code(403).send();
    }
    if (setting.serial_number_limit != null || setting.date_limit) {
        const project = setting.serial_number_limit == null ? null : await findProjectBase(project_id);
        await checkFormResponseLimit(
            project_id,
            blueprint_id,
            setting,
            project?.blueprint_id === blueprint_id ? project.start_number : null,
        );
    }
    const expected = setting.setting_password_protect_form;
    const given = req.get(FORM_PASSWORD_HEADER) || null;

    if (isFormPasswordAccepted(expected, given)) return next();

    if (given !== null) logger.warn(`[FormPassword] ${req.method} ${req.originalUrl} - Incorrect password.`);
    const names = await findPublicFormNames(project_id, blueprint_id);
    return sendError(res)
        .message(given === null ? 'Password is required.' : 'Password is incorrect.')
        .error({ form_password: given === null ? 'required' : 'incorrect', ...names })
        .code(401)
        .send();
};
