import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { getTimelineOptions, listTimelineRows, searchTimelineRows, removeTimelineRow } from './timeline.controller';
import { iProjectParam, iRowParam, iRowListQuery, iRowSearchQuery } from './timeline.validation';

const router = safeRouter();

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/options', getTimelineOptions);
        r.get('/projects/:project_id/list', listTimelineRows, [validate(iProjectParam), validate(iRowListQuery)]);
        r.get('/projects/:project_id/search', searchTimelineRows, [validate(iProjectParam), validate(iRowSearchQuery)]);
    }),
);

router.delete('/projects/:project_id/rows/:row_id/remove', removeTimelineRow, [
    permit('CHAINLISTS', 'WRITE'),
    validate(iRowParam),
]);

export = router;
