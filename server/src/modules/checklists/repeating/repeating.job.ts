import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { emitToUser } from 'core/emitter';
import { REPEATING_LIST_REVISION_KEY } from 'modules/checklists/checklists.constants';
import { dropEmployeeCache } from 'modules/checklists/checklists.cache';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { REMINDER_CHECKLIST_TASKS_REVISION } from '../reminder.constants';
import { getDueDates } from 'util/repeating.util';
import logger from 'util/logger.util';
import { register } from 'job/manager.job';
import { createCalendar } from 'util/office.util';
import { isZonedMidnightHour } from 'util/timezone.util';

const SPAWN_SELECT = {
    id: true,
    assigner_id: true,
    doer_id: true,
    name: true,
    priority: true,
    planned_at: true,
};

const toDateStr = (d: Date): string => d.toISOString().slice(0, 10);

export const run = async (): Promise<void> => {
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

            const dueDates = getDueDates(rule.starts_at, rule.frequency, rule.updated_at);
            if (dueDates.length === 0) continue;

            for (const dueDate of dueDates) {
                const plannedAt = await cal.nextAvailable(dueDate, rule.doer_id);

                if (!plannedAt) {
                    logger.warn(`[ChecklistJob] No available date found for rule ${rule.id} due ${toDateStr(dueDate)}`);
                    continue;
                }

                const duplicate = await prisma.checklistTask.findFirst({
                    where: { repeating_id: rule.id, planned_at: plannedAt },
                    select: { id: true },
                });
                if (duplicate) continue;

                const task = await prisma.checklistTask.create({
                    data: {
                        repeating_id: rule.id,
                        assigner_id: rule.doer_id,
                        doer_id: rule.doer_id,
                        name: rule.name,
                        priority: rule.priority,
                        planned_at: plannedAt,
                    },
                    select: SPAWN_SELECT,
                });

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

                emitToUser(rule.doer_id, 'checklists:create', { task: shaped });
                await Promise.all([
                    redis.del(REPEATING_LIST_REVISION_KEY(rule.doer_id)),
                    dropEmployeeCache(rule.doer_id),
                    invalidateAnalyze(rule.doer_id),
                    redis.del(REMINDER_CHECKLIST_TASKS_REVISION(rule.doer_id)),
                ]);
            }

            await prisma.checklistTaskRepeating.update({
                where: { id: rule.id },
                data: {},
            });
        } catch (e) {
            logger.error(`[ChecklistJob] Failed for rule ${rule.id}: ${(e as Error).message}`);
        }
    }
};

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[ChecklistJob] Run failed: ${e.message}`));
    register(() => {
        if (isZonedMidnightHour()) {
            run().catch((e: Error) => logger.error(`[ChecklistJob] Run failed: ${e.message}`));
        }
    });
};
