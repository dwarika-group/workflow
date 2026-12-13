import { iPipelineList, iPipelineSearch } from 'modules/pipelines/pipelines.validation';
import { iProjectBlueprintParam } from 'modules/chainlists/chainlists.validation';
import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import {
    listProjects,
    searchProjects,
    createProject,
    modifyProject,
    modifyProjectFormSetting,
    showProjectFormSettings,
    removeProject,
} from './projects.controller';
import { iProjectParam, iProjectCreate, iProjectUpdate, iProjectFormSettingUpdate } from './projects.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group('/projects', permit('PIPELINES', 'READ'), (r) => {
        r.get('/list', listProjects, [validate(iPipelineList)]);
        r.get('/search', searchProjects, [validate(iPipelineSearch)]);
    }),
);

router.use(
    group('/projects', permit('PIPELINES', 'WRITE'), (r) => {
        r.post('/create', createProject, [validate(iProjectCreate)]);
        r.put('/:project_id/modify', modifyProject, [validate(iProjectParam), validate(iProjectUpdate)]);
        r.get('/:project_id/form/settings', showProjectFormSettings, [validate(iProjectParam)]);
        r.put('/:project_id/blueprint/:blueprint_id/form/setting', modifyProjectFormSetting, [
            validate(iProjectBlueprintParam),
            validate(iProjectFormSettingUpdate),
        ]);
        r.delete('/:project_id/remove', removeProject, [validate(iProjectParam)]);
    }),
);

export = router;
