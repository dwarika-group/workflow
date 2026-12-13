export const canReadPipelineRecord = (isWrite: boolean, employeeId: string | null, doerIds: readonly string[]) =>
    isWrite || (employeeId !== null && doerIds.includes(employeeId));
