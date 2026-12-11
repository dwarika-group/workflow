import type { Request, Response, NextFunction } from 'express';
import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import {
    list,
    search,
    show,
    showSessionEmployee,
    create,
    update,
    deactivate,
    reactivate,
    updateNote,
    uploadAttachment,
    removeAttachment,
    getAttachment,
    uploadRecordFile,
    removeRecordFile,
    getRecordFile,
    check,
} from './employees.controller';
import {
    iCreate,
    iUpdate,
    iEmployeeParam,
    iNote,
    iCheck,
    iAttachmentParam,
    iReadAttachmentParam,
    iRecordParam,
    iRecordFileParam,
    iSearch,
    iList,
} from './employees.validation';
import { attachmentUpload } from 'middleware/upload.middleware';

const router = safeRouter();
const ownOrRead = (req: Request, res: Response, next: NextFunction) =>
    req.params.employee_id === req.user!.id ? next() : permit('EMPLOYEES', 'READ')(req, res, next);

router.use([csrf, access]);

router.get('/list', list, [validate(iList)]);

router.get('/me/show', showSessionEmployee);

router.get('/:employee_id/show', show, [validate(iEmployeeParam), ownOrRead]);

router.get('/:employee_id/upload/:type/:filename/show', getAttachment, [
    validate(iReadAttachmentParam),
    (req: Request, res: Response, next: NextFunction) =>
        req.params.type === 'avatar' ? next() : ownOrRead(req, res, next),
]);

router.get('/:employee_id/records/:filename/show', getRecordFile, [validate(iRecordFileParam), ownOrRead]);

router.get('/search', search, [permit('EMPLOYEES', 'READ'), validate(iSearch)]);

router.use(
    group('/me', (r) => {
        r.put('/note/modify', updateNote, [validate(iNote)]);
    }),
);

router.use(
    group(permit('EMPLOYEES', 'WRITE'), (r) => {
        r.post('/check', check, [validate(iCheck)]);

        r.post('/create', create, [validate(iCreate)]);

        r.patch('/:employee_id/modify', update, [validate(iEmployeeParam), validate(iUpdate)]);

        r.delete('/:employee_id/deactivate', deactivate, [validate(iEmployeeParam)]);

        r.patch('/:employee_id/reactivate', reactivate, [validate(iEmployeeParam)]);

        r.use(
            group('/:employee_id/upload/:type', (r2) => {
                r2.put('/modify', uploadAttachment, [validate(iAttachmentParam), attachmentUpload]);
                r2.delete('/remove', removeAttachment, [validate(iAttachmentParam)]);
            }),
        );

        r.use(
            group('/:employee_id/records/:record_id', (r2) => {
                r2.put('/upload', uploadRecordFile, [validate(iRecordParam), attachmentUpload]);
                r2.delete('/upload', removeRecordFile, [validate(iRecordParam)]);
            }),
        );
    }),
);

export = router;
