import type { TooltipProps } from '@mui/material';
import { DetailsTooltip, DetailsTooltipRow } from 'components/DetailsTooltip/DetailsTooltip';
import { EmployeeAvatar } from 'components/EmployeeAvatar/EmployeeAvatar';
import { useProtectedFile } from 'hooks/useProtectedFile';
import type { Employee } from 'providers/EmployeeProvider/EmployeeProvider.types';
import { avatarSx } from 'providers/LayoutProvider/LayoutProvider.model';

export type EmployeeTooltipPerson = Pick<Employee, 'id' | 'name' | 'designation' | 'avatar_url'>;

function EmployeeTooltipEntry({
    person,
    isEmployeeDisabled,
}: {
    person: EmployeeTooltipPerson;
    isEmployeeDisabled?: (id: string) => boolean;
}) {
    const avatar = useProtectedFile(person.avatar_url);
    return (
        <DetailsTooltipRow
            disabled={isEmployeeDisabled?.(person.id)}
            leading={
                <EmployeeAvatar
                    employeeId={person.id}
                    src={avatar}
                    alt={person.name}
                    sx={{ ...avatarSx, width: 34, height: 34 }}
                />
            }
            primaryText={person.name}
            secondaryText={person.designation || '—'}
        />
    );
}

interface EmployeeTooltipProps extends Pick<TooltipProps, 'children' | 'placement' | 'enterDelay'> {
    employees: EmployeeTooltipPerson[];
    isEmployeeDisabled?: (id: string) => boolean;
}

export function EmployeeTooltip({ employees, isEmployeeDisabled, children, ...props }: EmployeeTooltipProps) {
    return (
        <DetailsTooltip
            {...props}
            rows={employees.map((person) => (
                <EmployeeTooltipEntry key={person.id} person={person} isEmployeeDisabled={isEmployeeDisabled} />
            ))}
        >
            {children}
        </DetailsTooltip>
    );
}
