export interface ActivityPoint {
    id: string;
    ts: number;
}

export interface ActivityDateGroup {
    dateKey: string;
    scheduledStart: number;
    points: ActivityPoint[];
}

export interface ActivityWorkerInput {
    employeeId: string;
    workingHours: number;
    breakDuration: number;
    groups: ActivityDateGroup[];
}

export interface ActivityWinner {
    id: string;
    center: number;
}

export interface ActivityDateResult {
    dateKey: string;
    winners: ActivityWinner[] | null;
}

export interface ActivityWorkerResult {
    employeeId: string;
    results: ActivityDateResult[];
}
