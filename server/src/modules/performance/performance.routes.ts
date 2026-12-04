import { safeRouter } from 'middleware/error.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import analyzeRoutes from './analyze/analyze.routes';
import discreditsRoutes from './discredits/discredits.routes';
import disputesRoutes from './disputes/disputes.routes';
import leaderboardRoutes from './leaderboard/leaderboard.routes';

const router = safeRouter();

router.use([csrf, access]);

router.use('/analyze', analyzeRoutes);
router.use('/discredits', discreditsRoutes);
router.use('/disputes', disputesRoutes);
router.use('/leaderboard', leaderboardRoutes);

export = router;
