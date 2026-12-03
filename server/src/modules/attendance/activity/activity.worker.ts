import { parentPort, workerData } from 'worker_threads';
import { inferAttendance } from './activity.attendance';
import type { ActivityWorkerInput, ActivityWorkerResult } from './activity.types';

const { employeeId, workingHours, breakDuration, groups } = workerData as ActivityWorkerInput;
const results = groups.map((group) => inferAttendance(group, workingHours, breakDuration));

parentPort!.postMessage({ employeeId, results } satisfies ActivityWorkerResult);
