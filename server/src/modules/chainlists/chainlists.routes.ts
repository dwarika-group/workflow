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
import forms from './forms/forms.routes';
import {
    getPublicForm,
    getInternalForm,
    submitPublicForm,
    uploadPublicFormFilesController,
    removeFormAttachmentController,
    resolveTask,
    chooseTaskDoer,
    updateTaskRemarksController,
    addTaskAttachmentsController,
    removeTaskAttachmentController,
    showChainlistAttachment,
} from './chainlists.controller';
import {
    iProjectBlueprintParam,
    iFormUploadBlueprintParam,
    iFormAttachmentBlueprintFileParam,
    iProjectAttachmentFileParam,
    iPublicRowCreate,
    iTaskParam,
    iTaskAttachmentParam,
    iTaskAttachmentFileParam,
    iTaskResolve,
    iTaskChooseDoer,
    iTaskRemarks,
} from './chainlists.validation';

const router = safeRouter();

router.get('/projects/:project_id/blueprints/:blueprint_id/form/show', getPublicForm, [
    validate(iProjectBlueprintParam),
]);
router.post('/projects/:project_id/blueprints/:blueprint_id/form/create', submitPublicForm, [
    validate(iProjectBlueprintParam),
    formPassword,
    mergeFormQuery(false),
    validate(iPublicRowCreate),
]);
router.post(
    '/projects/:project_id/blueprints/:blueprint_id/form/uploads/:type/create',
    uploadPublicFormFilesController,
    [validate(iFormUploadBlueprintParam), formPassword, chainlistUpload],
);

router.use([csrf, access]);

router.get('/projects/:project_id/blueprints/:blueprint_id/timeline/form/show', getInternalForm, [
    validate(iProjectBlueprintParam),
    authorizeFormEntry,
]);
router.post(
    '/projects/:project_id/blueprints/:blueprint_id/timeline/form/uploads/:type/create',
    uploadPublicFormFilesController,
    [validate(iFormUploadBlueprintParam), authorizeFormEntry, chainlistUpload],
);

router.post('/projects/:project_id/blueprints/:blueprint_id/timeline/form/create', createTimelineRow, [
    validate(iProjectBlueprintParam),
    mergeFormQuery(true),
    validate(iRowCreate),
    authorizeFormEntry,
]);

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/projects/:project_id/:category/uploads/:type/:filename/show', showChainlistAttachment, [
            validate(iProjectAttachmentFileParam),
        ]);
        r.get(
            '/projects/:project_id/blueprints/:blueprint_id/form/uploads/:type/:filename/show',
            showChainlistAttachment,
            [validate(iFormAttachmentBlueprintFileParam)],
        );

        r.patch('/projects/:project_id/tasks/:task_id/action', resolveTask, [
            validate(iTaskParam),
            validate(iTaskResolve),
        ]);
        r.patch('/projects/:project_id/tasks/:task_id/doer', chooseTaskDoer, [
            validate(iTaskParam),
            validate(iTaskChooseDoer),
        ]);
        r.patch('/projects/:project_id/tasks/:task_id/remarks', updateTaskRemarksController, [
            validate(iTaskParam),
            validate(iTaskRemarks),
        ]);
        r.post('/projects/:project_id/tasks/:task_id/uploads/:type/create', addTaskAttachmentsController, [
            validate(iTaskAttachmentParam),
            chainlistUpload,
        ]);
        r.get('/projects/:project_id/tasks/:task_id/uploads/:type/:filename/show', showChainlistAttachment, [
            validate(iTaskAttachmentFileParam),
        ]);
    }),
);

router.delete(
    '/projects/:project_id/blueprints/:blueprint_id/form/uploads/:type/:filename/remove',
    removeFormAttachmentController,
    [permit('CHAINLISTS', 'WRITE'), validate(iFormAttachmentBlueprintFileParam)],
);
router.delete('/projects/:project_id/tasks/:task_id/uploads/:type/:filename/remove', removeTaskAttachmentController, [
    permit('CHAINLISTS', 'WRITE'),
    validate(iTaskAttachmentFileParam),
]);

router.use('/timeline', timeline);
router.use('/workspace', workspace);
router.use('/forms', forms);

export = router;
