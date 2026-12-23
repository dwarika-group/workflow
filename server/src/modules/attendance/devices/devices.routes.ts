import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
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
} from './devices.validation';
import { deviceAccess, deviceRefresh } from './devices.auth.middleware';

const router = safeRouter();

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
    }),
);

export = router;
