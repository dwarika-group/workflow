import express from 'express';
import blueprints from './blueprints/blueprints.routes';
import projects from './projects/projects.routes';
import repeating from './repeating/repeating.routes';

const router = express.Router();

router.use('/', blueprints);
router.use('/', projects);
router.use('/', repeating);

export = router;
