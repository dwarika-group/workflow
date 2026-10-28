import express from 'express';
import devices from './devices/devices.routes';
import records from './records/records.routes';

const router = express.Router();

router.use('/devices', devices);
router.use('/records', records);

export = router;
