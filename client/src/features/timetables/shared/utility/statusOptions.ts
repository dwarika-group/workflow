type StatusValue = 'OPEN' | 'HALF_DAY' | 'CLOSED' | 'LEAVE' | 'ON_DUTY';
type StatusOption = { value: StatusValue; label: string };

const ALL_STATUS_OPTIONS: StatusOption[] = [
    { value: 'OPEN', label: 'Open' },
    { value: 'HALF_DAY', label: 'Half Day' },
    { value: 'CLOSED', label: 'Closed' },
    { value: 'LEAVE', label: 'Leave' },
    { value: 'ON_DUTY', label: 'On Duty' },
];

export const getStatusOptions = (exclude?: StatusValue[]): StatusOption[] =>
    exclude?.length ? ALL_STATUS_OPTIONS.filter((o) => !exclude.includes(o.value)) : ALL_STATUS_OPTIONS;

export const STATUS_LABEL: Record<StatusValue, string> = {
    OPEN: 'Open',
    HALF_DAY: 'Half Day',
    CLOSED: 'Closed',
    LEAVE: 'Leave',
    ON_DUTY: 'On Duty',
};
