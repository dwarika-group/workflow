import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { listDevices, createDevice, updateDevice, removeDevice, getTime } from './devices.controller';
import { iDeviceParam, iDeviceCreate, iDeviceUpdate } from './devices.validation';

const router = safeRouter();

router.get('/:device_id/time', getTime, [validate(iDeviceParam)]);

router.use([csrf, access]);

router.use(
    group(permit('ATTENDANCE', 'READ'), (r) => {
        r.get('/list', listDevices);
    }),
);

router.use(
    group(permit('ATTENDANCE', 'WRITE'), (r) => {
        r.post('/create', createDevice, [validate(iDeviceCreate)]);
        r.put('/:device_id/modify', updateDevice, [validate(iDeviceParam), validate(iDeviceUpdate)]);
        r.delete('/:device_id/remove', removeDevice, [validate(iDeviceParam)]);
    }),
);

export = router;
