import type { RecurringFrequency } from '@prisma/client';
import type { BroadcastRow } from './broadcasts.model';

interface BroadcastDetail {
    is_scheduled: boolean;
    message: string;
    recipient_ids: string[];
    cc_family: boolean;
    scheduled_at?: Date;
    executed_at?: Date;
    frequency?: RecurringFrequency;
    created_at: Date;
}

export const shapeBroadcast = (b: BroadcastRow) => {
    const broadcast: BroadcastDetail = {
        is_scheduled: b.executed_at == null,
        message: b.message,
        recipient_ids: b.recipients.map((r) => r.employee_id),
        cc_family: b.cc_family,
        ...(b.scheduled_at ? { scheduled_at: b.scheduled_at } : {}),
        ...(b.executed_at ? { executed_at: b.executed_at } : {}),
        ...(b.frequency ? { frequency: b.frequency } : {}),
        created_at: b.created_at,
    };

    return {
        id: b.id,
        employee_id: b.employee_id,
        broadcast,
    };
};
