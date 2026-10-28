import { describe, expect, it } from 'vitest';
import {
    toBlueprintDialogPayload,
    toLinkStepDialogPayload,
    toModifyProjectPayload,
    toStepDialogPayload,
} from 'features/pipelines/layout/Main/PipelinesLayout.model';
import { toClosureDialogData, toLeaveDialogData } from 'features/timetables/layout/Timetable/TimetableLayout.model';
import { toLeaveFormData } from 'features/attendance/layout/Main/AttendanceLayout.model';

const employees = [
    { id: 'e1', name: 'Asha' },
    { id: 'e2', name: 'Ravi' },
] as never[];

describe('pipelines dialog payloads', () => {
    it('maps a blueprint to its dialog values', () => {
        expect(toBlueprintDialogPayload({ name: 'Intake', description: 'First stage' })).toEqual({
            name: 'Intake',
            description: 'First stage',
        });
    });

    it('maps a project, resolving doers and defaulting the doer mode', () => {
        const payload = toModifyProjectPayload(
            {
                id: 'p1',
                name: 'Plant A',
                doer_ids: ['e2', 'missing'],
                doer_mode: undefined,
                doer_list: ['e1'],
            } as never,
            employees,
        );
        expect(payload).toEqual({
            name: 'Plant A',
            doers: [{ id: 'e2', name: 'Ravi' }],
            doer_mode: 'EVERYONE',
            doer_ids: ['e1'],
            project_id: 'p1',
        });
    });

    it('maps every step setting, so a change to any of them reaches an open dialog', () => {
        const step = {
            doer_ids: ['e1'],
            name: 'Inspect',
            color: '#fff',
            duration: 90,
            setting_async_mode: true,
            setting_inherit_time: false,
            setting_examine_timetable: true,
            setting_notify_doers: false,
            setting_choose_doer: true,
            setting_file_upload: 'REQUIRED',
            setting_remarks: true,
            setting_record_location: false,
            setting_additional_duration: true,
            setting_utility_mode: true,
            setting_yes_action: 'CONTINUE_JUMP',
            setting_yes_jump_step_id: 's9',
            setting_no_action: 'STOP',
            setting_no_jump_step_id: null,
        };
        const payload = toStepDialogPayload(step as never, employees);
        expect(payload.doers).toEqual([{ id: 'e1', name: 'Asha' }]);
        const { doers: _doers, ...settings } = payload;
        const { doer_ids: _doerIds, ...expected } = step;
        expect(settings).toEqual(expected);
    });

    it('maps a link step', () => {
        const payload = toLinkStepDialogPayload({
            name: 'Handover',
            color: null,
            link_blueprint: { id: 'b2' },
            setting_async_mode: false,
            setting_independent_schema: true,
            formula_data: [{ label: 'Total', formula: 'a+b' }],
        } as never);
        expect(payload).toEqual({
            name: 'Handover',
            color: null,
            linkBlueprintId: 'b2',
            setting_async_mode: false,
            setting_independent_schema: true,
            formula_data: [{ label: 'Total', formula: 'a+b' }],
        });
        expect(toLinkStepDialogPayload({ link_blueprint: null } as never).linkBlueprintId).toBe('');
    });
});

describe('timetable dialog payloads', () => {
    it('maps a closure to a single-row form', () => {
        expect(
            toClosureDialogData({ id: 'c1', note: 'Renovation', date: '2026-10-12', status: 'CLOSED' } as never),
        ).toEqual({
            note: 'Renovation',
            rows: [{ date: '2026-10-12', status: 'CLOSED' }],
        });
    });

    it('maps a leave to a single-row form', () => {
        expect(
            toLeaveDialogData({
                id: 'l1',
                employee_id: 'e1',
                note: 'Family',
                date: '2026-10-14',
                status: 'HALF_DAY',
            } as never),
        ).toEqual({ employee_id: 'e1', note: 'Family', rows: [{ date: '2026-10-14', status: 'HALF_DAY' }] });
    });
});

describe('attendance dialog payloads', () => {
    it('maps a leave to the modify-leave values, identical to the timetables screen', () => {
        const leave = {
            id: 'l1',
            employee_id: 'e1',
            note: 'Family function',
            date: '2026-10-12',
            status: 'LEAVE',
        } as never;
        expect(toLeaveFormData(leave)).toEqual({
            employee_id: 'e1',
            note: 'Family function',
            rows: [{ date: '2026-10-12', status: 'LEAVE' }],
        });
        expect(toLeaveFormData(leave)).toEqual(toLeaveDialogData(leave));
    });
});
