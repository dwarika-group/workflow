import express from 'express';
import authenticate from 'modules/authenticate/authenticate.routes';
import employee from 'modules/employees/employees.routes';
import broadcast from 'modules/broadcasts/broadcasts.routes';
import timetables from 'modules/timetables/timetables.routes';
import storage from 'modules/storage/storage.routes';
import checklist from 'modules/checklists/checklists.routes';
import chainlists from 'modules/chainlists/chainlists.routes';
import pipelines from 'modules/pipelines/pipelines.routes';
import performance from 'modules/performance/performance.routes';
import attendance from 'modules/attendance/attendance.routes';

const router = express.Router();

router.use('/authenticate', authenticate);
router.use('/employees', employee);
router.use('/broadcasts', broadcast);
router.use('/timetables', timetables);
router.use('/storage', storage);
router.use('/checklists', checklist);
router.use('/chainlists', chainlists);
router.use('/pipelines', pipelines);
router.use('/performance', performance);
router.use('/attendance', attendance);

export = router;
