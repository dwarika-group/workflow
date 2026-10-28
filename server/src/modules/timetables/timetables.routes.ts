import express from 'express';
import weeks from './weeks/weeks.routes';
import closures from './closures/closures.routes';
import holidays from './holidays/holidays.routes';
import leaves from './leaves/leaves.routes';

const router = express.Router();

router.use('/weeks', weeks);
router.use('/closures', closures);
router.use('/holidays', holidays);
router.use('/leaves', leaves);

export = router;
