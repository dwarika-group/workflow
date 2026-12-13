import { expect, it } from 'vitest';
import { iCreate as checklistRequest, iPostpone } from 'modules/checklists/checklists.validation';
import { iCreate as discreditRequest } from 'modules/performance/discredits/discredits.validation';
import { iCreateClosure } from 'modules/timetables/closures/closures.validation';
import { iCreateLeave, iUpdateLeave } from 'modules/timetables/leaves/leaves.validation';

const id = 'c000000000000000000000001';
const date = '2026-12-11';
const note = 'Correct employee record';
const closure = { note, date, status: 'CLOSED' };
const leave = { note, date, status: 'LEAVE' };
const task = { name: note, planned_at: date };
const discredit = { note, points: -5 };

it.each([
    [checklistRequest, task, { doer_id: id }],
    [checklistRequest, { ...task, frequency: 'DAILY', backfill_dates: [date] }, { doer_id: id }],
    [iCreateClosure, closure, { employee_id: id }],
    [iCreateLeave, leave, { employee_id: id }],
    [discreditRequest, { ...discredit, deductee_id: id }, { deductor_id: id }],
    [discreditRequest, { ...discredit, deductor_id: id }, { deductee_id: id }],
])('requires the employee ID in the creation body', (validation, fields, ids) => {
    expect(validation.schema.safeParse([fields]).success).toBe(false);
    expect(validation.schema.safeParse([{ ...fields, ...ids }]).success).toBe(true);
});

it('requires an employee ID when modifying a leave', () => {
    expect(iUpdateLeave.schema.safeParse(leave).success).toBe(false);
    expect(iUpdateLeave.schema.safeParse({ ...leave, employee_id: id }).success).toBe(true);
});

it('requires calendar dates when creating or postponing checklist tasks', () => {
    const timestamp = '2026-12-11T00:00:00.000Z';
    expect(checklistRequest.schema.safeParse([{ ...task, doer_id: id, planned_at: date }]).success).toBe(true);
    expect(checklistRequest.schema.safeParse([{ ...task, doer_id: id, planned_at: timestamp }]).success).toBe(false);
    expect(iPostpone.schema.safeParse({ planned_at: date }).success).toBe(true);
    expect(iPostpone.schema.safeParse({ planned_at: timestamp }).success).toBe(false);
});
