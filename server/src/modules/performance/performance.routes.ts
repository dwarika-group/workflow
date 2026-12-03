import { safeRouter } from 'middleware/error.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import analyzeRoutes from './analyze/analyze.routes';
import discreditsRoutes from './discredits/discredits.routes';
import detailsRoutes from './details/details.routes';
import leaderboardRoutes from './leaderboard/leaderboard.routes';

const router = safeRouter();

router.use([csrf, access]);

router.use('/analyze', analyzeRoutes);
router.use('/discredits', discreditsRoutes);
router.use('/details', detailsRoutes);
router.use('/leaderboard', leaderboardRoutes);

export = router;
