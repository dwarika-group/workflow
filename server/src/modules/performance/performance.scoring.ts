import type { DailySummary } from 'modules/attendance/records/records.types';

const GRADES = ['A+', 'A-', 'B+', 'B-', 'C+', 'C-', 'D+', 'D-', 'E+', 'E-'] as const;
export type PerformanceGrade = (typeof GRADES)[number];

type TaskCounts = { completed: number; delayed: number; pending: number };
type AttendanceContract = { start_time: string; working_hours: number; break_duration: number };

const clampScore = (score: number) => Math.max(-100, Math.min(0, score));

const taskScore = (total: number, { completed, delayed }: TaskCounts): number => {
    const finished = completed + delayed;
    if (total === 0 || finished === 0) return -100;
    return clampScore(((finished / total + completed / finished) / 2) * 100 - 100);
};

const toMinutes = (time: string): number => {
    if (!time) return 0;
    const [hours, minutes] = time.split(':').map(Number);
    return hours! * 60 + minutes!;
};

const attendancePenalty = (attendance: DailySummary[], employee: AttendanceContract): number => {
    if (!attendance.length) return 0;
    const start = toMinutes(employee.start_time);
    const penalty = attendance.reduce((total, summary) => {
        const arrivedOnTime = summary.avg_check_in_time !== null && toMinutes(summary.avg_check_in_time) <= start;
        const workedEnough = (summary.avg_work_duration ?? 0) >= employee.working_hours * 60;
        const tookAllowedBreak = (summary.avg_break_duration ?? 0) <= employee.break_duration;
        return total - 5 * (3 - Number(arrivedOnTime) - Number(workedEnough) - Number(tookAllowedBreak));
    }, 0);
    return penalty / attendance.length;
};

export function scorePerformance(
    received: TaskCounts & { received: number },
    delegated: TaskCounts & { delegated: number },
    attendance: DailySummary[],
    employee: AttendanceContract,
    discreditPoints: number,
) {
    const receivedScore = taskScore(received.received, received);
    const delegatedScore = taskScore(delegated.delegated, delegated);
    const base =
        received.received || delegated.delegated
            ? (received.received ? receivedScore : 0) + (delegated.delegated ? delegatedScore : 0)
            : -100;
    const score = clampScore(base + discreditPoints + attendancePenalty(attendance, employee));
    const gradeIndex = Math.min(GRADES.length - 1, Math.ceil(-score / 10));
    return {
        received: { ...received, score: receivedScore },
        delegated: { ...delegated, score: delegatedScore },
        grade: GRADES[gradeIndex]!,
    };
}

export const gradePoints = (grade: PerformanceGrade): number => GRADES.length - GRADES.indexOf(grade);
