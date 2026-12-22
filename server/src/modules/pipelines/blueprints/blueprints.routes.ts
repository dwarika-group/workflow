import { iPipelineNameList, iPipelineNameSearch } from 'modules/pipelines/pipelines.validation';
import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import {
    list,
    options,
    search,
    create,
    modify,
    remove,
    modifyForm,
    addStep,
    modifyStep,
    removeStep,
    swapSteps,
    moveStep,
    importBlueprints,
} from './blueprints.controller';
import {
    iBlueprintParam,
    iStepParam,
    iCreate,
    iUpdate,
    iFormUpdate,
    iStepCreate,
    iStepUpdate,
    iStepSwap,
    iStepMove,
    iImport,
} from './blueprints.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group('/blueprints', permit('PIPELINES', 'READ'), (r) => {
        r.get('/list', list, [validate(iPipelineNameList)]);
        r.get('/options', options);
        r.get('/search', search, [validate(iPipelineNameSearch)]);
    }),
);

router.use(
    group('/blueprints', permit('PIPELINES', 'WRITE'), (r) => {
        r.post('/create', create, [validate(iCreate)]);
        r.post('/import', importBlueprints, [validate(iImport)]);
        r.put('/:blueprint_id/modify', modify, [validate(iBlueprintParam), validate(iUpdate)]);
        r.delete('/:blueprint_id/remove', remove, [validate(iBlueprintParam)]);
        r.put('/:blueprint_id/form/modify', modifyForm, [validate(iBlueprintParam), validate(iFormUpdate)]);

        r.post('/:blueprint_id/steps/create', addStep, [validate(iBlueprintParam), validate(iStepCreate)]);
        r.patch('/:blueprint_id/steps/swap', swapSteps, [validate(iBlueprintParam), validate(iStepSwap)]);
        r.patch('/:blueprint_id/steps/move', moveStep, [validate(iBlueprintParam), validate(iStepMove)]);
        r.put('/:blueprint_id/steps/:step_id/modify', modifyStep, [validate(iStepParam), validate(iStepUpdate)]);
        r.delete('/:blueprint_id/steps/:step_id/remove', removeStep, [validate(iStepParam)]);
    }),
);

export = router;
