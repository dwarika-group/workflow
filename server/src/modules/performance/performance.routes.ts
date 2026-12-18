import { safeRouter } from 'middleware/error.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import leaderboardRoutes from './leaderboard/leaderboard.routes';
import analyzeRoutes from './analyze/analyze.routes';
import disputesRoutes from './disputes/disputes.routes';
import discreditsRoutes from './discredits/discredits.routes';

const router = safeRouter();

router.use([csrf, access]);

router.use('/leaderboard', leaderboardRoutes);
router.use('/analyze', analyzeRoutes);
router.use('/disputes', disputesRoutes);
router.use('/discredits', discreditsRoutes);

export = router;
