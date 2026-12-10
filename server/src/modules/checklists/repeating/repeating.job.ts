import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { emitToUser } from 'core/emitter';
import { REPEATING_LIST_REVISION_KEY } from 'modules/checklists/checklists.constants';
import { dropEmployeeCache, refreshTaskCache } from 'modules/checklists/checklists.cache';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { REMINDER_CHECKLIST_TASKS_REVISION } from '../reminder.constants';
import { getDueDates } from 'util/repeating.util';
import logger from 'util/logger.util';
import { scheduleDailyAtMidnight } from 'job/manager.job';
import { createCalendar } from 'util/office.util';
import { fromZonedWallClock, toZonedUTCDay } from 'util/timezone.util';
import { findMatchingTask, lockChecklistDoer, runTransaction } from '../checklists.model';
import { notifyChecklistTasks } from '../checklists.notify';
import { findBlueprintForDiscontinue, touchBlueprint } from './repeating.model';
import { getRepeatingPlannedDay } from './repeating.schedule';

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
            updated_at: true,
        },
    });

    for (const rule of rules) {
        try {
            if (rule.doer.deleted_at) {
                logger.warn(`[ChecklistJob] Skipping rule ${rule.id}, doer ${rule.doer_id} is deactivated.`);
                continue;
            }

            const dueDates = getDueDates(fromZonedWallClock(rule.starts_at), rule.frequency, rule.updated_at, {
                through: today,
            });
            if (dueDates.length === 0) continue;

            const generated: { name: string; doer_id: string }[] = [];
            for (const dueDate of dueDates) {
                const plannedAt = await getRepeatingPlannedDay(cal, rule, dueDate);
                if (!plannedAt || plannedAt < today) continue;

                const task = await runTransaction(async (tx) => {
                    await lockChecklistDoer(tx, rule.doer_id);
                    if (!(await findBlueprintForDiscontinue(rule.id, tx))) return;
                    if (await findMatchingTask(tx, rule.doer_id, rule.name, plannedAt)) return;

                    const [created] = await tx.checklistTask.createManyAndReturn({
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
                    return created;
                });
                if (!task) continue;
                generated.push(task);

                const shaped = {
                    id: task.id,
                    repeating_id: rule.id,
                    name: task.name,
                    priority: task.priority,
                    planned_at: task.planned_at,
                    frequency: rule.frequency,
                    assigner_id: task.assigner_id,
                    doer_id: task.doer_id,
                };

                await Promise.all([
                    redis.del(REPEATING_LIST_REVISION_KEY(rule.doer_id)),
                    dropEmployeeCache(rule.doer_id),
                    invalidateAnalyze(rule.doer_id),
                    redis.del(REMINDER_CHECKLIST_TASKS_REVISION(rule.doer_id)),
                ]);
                await refreshTaskCache(task.id);
                emitToUser(rule.doer_id, 'checklists:create', { task: shaped });
            }

            await notifyChecklistTasks(generated);
            await touchBlueprint(rule.id);
        } catch (e) {
            logger.error(`[ChecklistJob] Failed for rule ${rule.id}: ${(e as Error).message}`);
        }
    }
};

export const start = scheduleDailyAtMidnight(run, (error) => {
    logger.error(`[ChecklistJob] Run failed: ${(error as Error).message}`);
});
