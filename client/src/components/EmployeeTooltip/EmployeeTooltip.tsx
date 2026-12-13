import { Box, Tooltip, Typography } from '@mui/material';
import type { TooltipProps } from '@mui/material';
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
    const disabled = isEmployeeDisabled?.(person.id) ?? false;
    return (
        <Box
            component="li"
            aria-disabled={disabled || undefined}
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                opacity: (theme) => (disabled ? theme.palette.action.disabledOpacity : 1),
            }}
        >
            <EmployeeAvatar
                employeeId={person.id}
                src={avatar}
                alt={person.name}
                sx={{ ...avatarSx, width: 34, height: 34 }}
            />
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography variant="body2">{person.name}</Typography>
                <Typography variant="caption" component="p" sx={{ m: 0 }}>
                    {person.designation || '—'}
                </Typography>
            </Box>
        </Box>
    );
}

interface EmployeeTooltipProps extends Pick<TooltipProps, 'children' | 'placement' | 'enterDelay'> {
    employees: EmployeeTooltipPerson[];
    isEmployeeDisabled?: (id: string) => boolean;
}

export function EmployeeTooltip({ employees, isEmployeeDisabled, children, ...props }: EmployeeTooltipProps) {
    return (
        <Tooltip
            {...props}
            title={
                <Box component="ul" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, m: 0, p: 1.5 }}>
                    {employees.map((person) => (
                        <EmployeeTooltipEntry key={person.id} person={person} isEmployeeDisabled={isEmployeeDisabled} />
                    ))}
                </Box>
            }
            slotProps={{
                tooltip: {
                    sx: {
                        maxWidth: 'min(320px, calc(100vw - 24px))',
                        width: 'max-content',
                        boxSizing: 'border-box',
                        p: 0,
                    },
                },
            }}
        >
            {children}
        </Tooltip>
    );
}
