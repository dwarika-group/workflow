import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import {
    getTimelineOptions,
    listTimelineRows,
    searchTimelineRows,
    createTimelineRow,
    removeTimelineRow,
} from './timeline.controller';
import { iProjectParam, iRowParam, iRowListQuery, iRowSearchQuery, iRowCreate } from './timeline.validation';

const router = safeRouter();

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/timeline/options', getTimelineOptions);
        r.get('/timeline/project/:project_id/list', listTimelineRows, [
            validate(iProjectParam),
            validate(iRowListQuery),
        ]);
        r.get('/timeline/project/:project_id/search', searchTimelineRows, [
            validate(iProjectParam),
            validate(iRowSearchQuery),
        ]);
        r.post('/timeline/project/:project_id/row/create', createTimelineRow, [
            validate(iProjectParam),
            validate(iRowCreate),
        ]);
    }),
);

router.delete('/timeline/project/:project_id/row/:row_id/remove', removeTimelineRow, [
    permit('CHAINLISTS', 'WRITE'),
    validate(iRowParam),
]);

export = router;
