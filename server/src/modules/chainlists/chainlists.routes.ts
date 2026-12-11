import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { chainlistUpload } from 'middleware/upload.middleware';
import { authorizeFormEntry, mergeFormQuery } from './formEntry.middleware';
import { formPassword } from 'middleware/formPassword.middleware';
import timeline from './timeline/timeline.routes';
import { createTimelineRow } from './timeline/timeline.controller';
import { iRowCreate } from './timeline/timeline.validation';
import workspace from './workspace/workspace.routes';
import {
    getPublicForm,
    getInternalForm,
    submitPublicForm,
    uploadPublicFormFilesController,
    updateProjectFormSetting,
    showFormLimitDefaults,
    removeRowAttachmentController,
    resolveTask,
    chooseTaskDoer,
    updateTaskRemarksController,
    addTaskAttachmentsController,
    removeTaskAttachmentController,
    showFormAttachment,
    showTaskAttachment,
} from './chainlists.controller';
import {
    iProjectParam,
    iProjectBlueprintParam,
    iFormUploadBlueprintParam,
    iFormAttachmentBlueprintFileParam,
    iPublicRowCreate,
    iProjectFormSettingUpdate,
    iRowAttachmentParam,
    iTaskParam,
    iTaskAttachmentParam,
    iTaskAttachmentFileParam,
    iAttachmentRemove,
    iTaskResolve,
    iTaskChooseDoer,
    iTaskRemarks,
} from './chainlists.validation';

const router = safeRouter();

router.get('/project/:project_id/blueprint/:blueprint_id/form/show', getPublicForm, [validate(iProjectBlueprintParam)]);
router.post('/project/:project_id/blueprint/:blueprint_id/form/create', submitPublicForm, [
    validate(iProjectBlueprintParam),
    formPassword,
    mergeFormQuery(false),
    validate(iPublicRowCreate),
]);
router.post('/project/:project_id/blueprint/:blueprint_id/form/upload/:type/create', uploadPublicFormFilesController, [
    validate(iFormUploadBlueprintParam),
    formPassword,
    chainlistUpload,
]);

router.use([csrf, access]);

router.get('/project/:project_id/blueprint/:blueprint_id/timeline/form/show', getInternalForm, [
    validate(iProjectBlueprintParam),
    authorizeFormEntry,
]);
router.post(
    '/project/:project_id/blueprint/:blueprint_id/timeline/form/upload/:type/create',
    uploadPublicFormFilesController,
    [validate(iFormUploadBlueprintParam), authorizeFormEntry, chainlistUpload],
);

router.post('/timeline/project/:project_id/row/create', createTimelineRow, [
    validate(iProjectParam),
    mergeFormQuery(true),
    validate(iRowCreate),
    authorizeFormEntry,
]);

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/project/:project_id/blueprint/:blueprint_id/form/limit-defaults', showFormLimitDefaults, [
            validate(iProjectBlueprintParam),
        ]);
        r.put('/project/:project_id/form/setting', updateProjectFormSetting, [
            validate(iProjectParam),
            validate(iProjectFormSettingUpdate),
        ]);
        r.get('/project/:project_id/blueprint/:blueprint_id/form/upload/:type/:filename/show', showFormAttachment, [
            validate(iFormAttachmentBlueprintFileParam),
        ]);

        r.patch('/project/:project_id/task/:task_id/action', resolveTask, [
            validate(iTaskParam),
            validate(iTaskResolve),
        ]);
        r.patch('/project/:project_id/task/:task_id/doer', chooseTaskDoer, [
            validate(iTaskParam),
            validate(iTaskChooseDoer),
        ]);
        r.patch('/project/:project_id/task/:task_id/remarks', updateTaskRemarksController, [
            validate(iTaskParam),
            validate(iTaskRemarks),
        ]);
        r.post('/project/:project_id/task/:task_id/upload/:type/create', addTaskAttachmentsController, [
            validate(iTaskAttachmentParam),
            chainlistUpload,
        ]);
        r.get('/project/:project_id/task/:task_id/upload/:type/:filename/show', showTaskAttachment, [
            validate(iTaskAttachmentFileParam),
        ]);
    }),
);

router.delete('/project/:project_id/row/:row_id/upload/:type/remove', removeRowAttachmentController, [
    permit('CHAINLISTS', 'WRITE'),
    validate(iRowAttachmentParam),
    validate(iAttachmentRemove),
]);
router.delete('/project/:project_id/task/:task_id/upload/:type/remove', removeTaskAttachmentController, [
    permit('CHAINLISTS', 'WRITE'),
    validate(iTaskAttachmentParam),
    validate(iAttachmentRemove),
]);

router.use('/', timeline);
router.use('/', workspace);

export = router;
