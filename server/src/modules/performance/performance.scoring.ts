import type { AttendanceDay } from 'modules/attendance/records/records.service';

const GRADES = ['A+', 'A-', 'B+', 'B-', 'C+', 'C-', 'D+', 'D-', 'E+', 'E-'] as const;
export type PerformanceGrade = (typeof GRADES)[number];

export type TaskCounts = { total: number; completed: number; delayed: number; pending: number };
export type AttendanceContract = { start_time: string; working_hours: number; break_duration: number };

export const taskScore = ({ total, completed, delayed }: TaskCounts): number => {
    const finished = completed + delayed;
    if (total === 0 || finished === 0) return -100;
    return ((finished / total + completed / finished) / 2) * 100 - 100;
};

export const deviceScore = (days: AttendanceDay[], rangeDays: number, employee: AttendanceContract): number => {
    const [hour = 0, minute = 0, second = 0] = employee.start_time.split(':').map(Number);
    const startMinutes = hour * 60 + minute + second / 60;
    const passed = days.reduce(
        (total, day) =>
            total +
            Number(day.checkIn <= startMinutes) +
            Number(day.workMinutes !== null && day.workMinutes >= employee.working_hours * 60) +
            Number(day.breakMinutes !== null && day.breakMinutes <= employee.break_duration),
        0,
    );
    return (passed / (3 * rangeDays)) * 100 - 100;
};

export const gradeForScore = (score: number): PerformanceGrade =>
    GRADES[Math.min(GRADES.length - 1, Math.floor(-score / 10))]!;

export const gradeForComponents = (received: number, delegated: number, devices: number[]): PerformanceGrade => {
    const scores = [received, delegated, ...(devices.length ? devices : [-100])];
    return gradeForScore(scores.reduce((total, score) => total + score, 0) / scores.length);
};

export const gradePoints = (grade: PerformanceGrade): number => GRADES.length - GRADES.indexOf(grade);
