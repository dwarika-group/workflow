export const ACTIVITY_ITEM_KEY = (employeeId: string): string => `v1:attendance:activity:item:${employeeId}`;
export const INTERACTION_ITEM_KEY = (employeeId: string): string =>
    `v1:attendance:activity:item:interaction:${employeeId}`;
export const MIN_MILESTONES = 2;
export const MILESTONE_STATUSES = ['IN', 'OUT', 'IN', 'OUT'] as const;
export const MIN_ACTIVITY_ENTRIES = parseInt(process.env.ATTENDANCE_MIN as string, 10);
export const HALF_DAY_RATIO = 0.5;
export const BREAK_DETECTION_RATIO = 0.25;
export const MIN_BREAK_GAP_MINUTES = 10;
