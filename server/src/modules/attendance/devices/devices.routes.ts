import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { fieldsOnly, screensaverUpload } from 'middleware/upload.middleware';
import {
    listDevices,
    searchDevices,
    createDevice,
    updateDevice,
    removeDevice,
    createDevicePairing,
    issueDeviceTokens,
    refreshDeviceToken,
    listDeviceEmployees,
    showDeviceEmployeePhoto,
    createDevicePunches,
    downloadDeviceApp,
    listScreensavers,
    showScreensaver,
    createScreensaver,
    modifyScreensaver,
    removeScreensaver,
} from './devices.controller';
import {
    iDeviceParam,
    iDeviceForm,
    iList,
    iSearch,
    iPairingCode,
    iDeviceEmployeeParam,
    iDeviceEmployees,
    iPunchBatch,
    iDeviceScreensavers,
    iScreensaverFileParam,
    iScreensaverCreate,
    iScreensaverModify,
} from './devices.validation';
import { deviceAccess, deviceRefresh } from './devices.auth.middleware';

const router = safeRouter();

const attendanceWriter = express.Router().use([csrf, access, permit('ATTENDANCE', 'WRITE')]);
const deviceOrWriter = (req: Request, res: Response, next: NextFunction) =>
    req.headers.authorization ? deviceAccess(req, res, next) : attendanceWriter(req, res, next);

router.post('/:device_id/code/verify', issueDeviceTokens, [validate(iDeviceParam), validate(iPairingCode)]);
router.post('/:device_id/token/refresh', refreshDeviceToken, [validate(iDeviceParam), deviceRefresh]);
router.get('/:device_id/employees', listDeviceEmployees, [
    validate(iDeviceParam),
    deviceAccess,
    validate(iDeviceEmployees),
]);
router.get('/:device_id/employees/:employee_id/photo', showDeviceEmployeePhoto, [
    validate(iDeviceEmployeeParam),
    deviceAccess,
]);
router.get('/:device_id/screensavers', listScreensavers, [
    validate(iDeviceParam),
    deviceOrWriter,
    validate(iDeviceScreensavers),
]);
router.get('/:device_id/screensavers/:filename/show', showScreensaver, [
    validate(iScreensaverFileParam),
    deviceOrWriter,
]);
router.post('/:device_id/records/create', createDevicePunches, [
    validate(iDeviceParam),
    deviceAccess,
    validate(iPunchBatch),
]);

router.use([csrf, access]);

router.use(
    group(permit('ATTENDANCE', 'WRITE'), (r) => {
        r.get('/list', listDevices, [validate(iList)]);
        r.get('/search', searchDevices, [validate(iSearch)]);
        r.get('/download', downloadDeviceApp);
        r.post('/create', createDevice, [validate(iDeviceForm)]);
        r.put('/:device_id/modify', updateDevice, [validate(iDeviceParam), validate(iDeviceForm)]);
        r.delete('/:device_id/remove', removeDevice, [validate(iDeviceParam)]);
        r.post('/:device_id/code/generate', createDevicePairing, [validate(iDeviceParam)]);
        r.use(
            group('/:device_id/screensavers', (r2) => {
                r2.post('/create', createScreensaver, [
                    validate(iDeviceParam),
                    screensaverUpload,
                    validate(iScreensaverCreate),
                ]);
                r2.put('/:filename/modify', modifyScreensaver, [
                    validate(iScreensaverFileParam),
                    fieldsOnly,
                    validate(iScreensaverModify),
                ]);
                r2.delete('/:filename/remove', removeScreensaver, [validate(iScreensaverFileParam)]);
            }),
        );
    }),
);

export = router;
