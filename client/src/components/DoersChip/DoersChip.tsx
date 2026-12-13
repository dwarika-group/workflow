import { memo } from 'react';
import { Chip } from '@mui/material';
import { EmployeeTooltip, type EmployeeTooltipPerson } from 'components/EmployeeTooltip/EmployeeTooltip';
import { useAuthContext } from 'providers/AuthProvider';
import { getFirstName } from 'utils/name';

export type DoersChipDoer = EmployeeTooltipPerson;

export interface DoersChipProps {
    doers: DoersChipDoer[];
    isEmployeeDisabled?: (id: string) => boolean;
}

const SINGLE_DOER_NAME_LIMIT = 10;
const MULTIPLE_DOER_NAME_LIMIT = 5;

const shortenName = (name: string, limit: number): string => (name.length > limit ? `${name.slice(0, limit)}…` : name);

export const DoersChip = memo(function DoersChip({ doers, isEmployeeDisabled }: DoersChipProps) {
    const { user } = useAuthContext();
    if (doers.length === 0) return null;

    const authDoer = doers.find((d) => d.id === user?.id);
    const primary = authDoer ?? doers[0];
    const othersCount = doers.length - 1;
    const label =
        doers.length === 1
            ? shortenName(getFirstName(primary.name), SINGLE_DOER_NAME_LIMIT)
            : `${shortenName(getFirstName(primary.name), MULTIPLE_DOER_NAME_LIMIT)} + ${othersCount} other${othersCount > 1 ? 's' : ''}`;

    const chip = (
        <Chip
            label={label}
            variant="outlined"
            color="secondary"
            size="small"
            sx={{ bgcolor: 'searchBar.background' }}
        />
    );

    return (
        <EmployeeTooltip employees={doers} isEmployeeDisabled={isEmployeeDisabled}>
            {chip}
        </EmployeeTooltip>
    );
});
