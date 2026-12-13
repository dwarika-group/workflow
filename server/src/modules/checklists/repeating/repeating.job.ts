import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { emitChecklistEvent } from 'modules/checklists/checklists.socket';
import { REPEATING_LIST_REVISION_KEY } from 'modules/checklists/checklists.constants';
import { invalidateEmployeeChecklistSearch, refreshTaskCache } from 'modules/checklists/checklists.cache';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { REMINDER_CHECKLIST_TASKS_REVISION } from 'modules/checklists/reminder.constants';
import logger from 'util/logger.util';
import { scheduleDailyAtMidnight } from 'job/manager.job';
import { createCalendar } from 'util/office.util';
import { toZonedUTCDay } from 'util/timezone.util';
import { findMatchingTask, lockChecklistDoer, runTransaction } from 'modules/checklists/checklists.model';
import { notifyChecklistTasks } from 'modules/checklists/checklists.notify';
import { findBlueprintForDiscontinue, setBlueprintExecutedAt } from './repeating.model';
import { planRepeatingOccurrences } from './repeating.schedule';

const SPAWN_SELECT = {
    id: true,
    assigner_id: true,
    doer_id: true,
    name: true,
    priority: true,
    planned_at: true,
};

export const run = async (): Promise<void> => {
    const today = toZonedUTCDay(new Date());
    const cal = await createCalendar();

    const rules = await prisma.checklistTaskRepeating.findMany({
        select: {
            id: true,
            doer_id: true,
            doer: { select: { deleted_at: true } },
            name: true,
            priority: true,
            frequency: true,
            starts_at: true,
            executed_at: true,
        },
    });

    for (const rule of rules) {
        try {
            if (rule.doer.deleted_at) {
                logger.warn(`[ChecklistJob] Skipping rule ${rule.id}, doer ${rule.doer_id} is deactivated.`);
                continue;
            }

            const { dates, resumeFrom, hasDueDates } = await planRepeatingOccurrences(
                cal,
                rule,
                today,
                rule.executed_at,
            );
            if (!hasDueDates) continue;
            const plannedAt = dates.find((day) => day.getTime() === today.getTime());

            const result = await runTransaction(async (tx) => {
                await lockChecklistDoer(tx, rule.doer_id);
                const current = await findBlueprintForDiscontinue(rule.id, tx);
                if (!current || current.executed_at?.getTime() !== rule.executed_at?.getTime()) return;

                let task;
                if (plannedAt && !(await findMatchingTask(tx, rule.doer_id, rule.name, plannedAt))) {
                    [task] = await tx.checklistTask.createManyAndReturn({
                        data: [
                            {
                                repeating_id: rule.id,
                                assigner_id: rule.doer_id,
                                doer_id: rule.doer_id,
                                name: rule.name,
                                priority: rule.priority,
                                planned_at: plannedAt,
                            },
                        ],
                        skipDuplicates: true,
                        select: SPAWN_SELECT,
                    });
                }
                await setBlueprintExecutedAt(rule.id, resumeFrom ?? new Date(), tx);
                return task && { task, remarks: current.remarks };
            });
            if (!result) continue;

            const { task, remarks } = result;
            await Promise.all([
                redis.del(REPEATING_LIST_REVISION_KEY(rule.doer_id)),
                invalidateEmployeeChecklistSearch(rule.doer_id),
                invalidateAnalyze(rule.doer_id),
                redis.del(REMINDER_CHECKLIST_TASKS_REVISION(rule.doer_id)),
            ]);
            await refreshTaskCache(task.id);
            await emitChecklistEvent(rule.doer_id, rule.doer_id, 'checklists:create', {
                task: { ...task, repeating_id: rule.id, frequency: rule.frequency, ...(remarks && { remarks }) },
            });
            await notifyChecklistTasks([task]);
        } catch (e) {
            logger.error(`[ChecklistJob] Failed for rule ${rule.id}: ${(e as Error).message}`);
        }
    }
};

export const start = scheduleDailyAtMidnight(run, (error) => {
    logger.error(`[ChecklistJob] Run failed: ${(error as Error).message}`);
});
