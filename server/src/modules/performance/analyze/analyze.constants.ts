export const ANALYZE_ITEM_KEY = (employeeId: string, from: string, to: string): string =>
    `v1:performance:analyze:item:${employeeId}:${from}:${to}`;
export const ANALYZE_EMPLOYEE_PATTERN = (employeeId: string): string => `v1:performance:analyze:item:${employeeId}:*`;
export const ANALYZE_ALL_PATTERN = 'v1:performance:analyze:*';
