import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { ContentDialog } from 'components';
import { EmployeeDialog } from 'features/employees/dialog/Main';
import { toFormData } from 'features/employees/utility';
import { useAuthContext } from 'providers/AuthProvider';
import type { Employee } from 'providers/EmployeeProvider';
import { useToastContext } from 'providers/ToastProvider';
import { EmployeeService } from 'services/EmployeeService';
import { failureMessage } from 'services/apiClient';

const noConfirm = () => {};

export default function AccountPreviewDialog({ onCancel }: { onCancel: () => void }) {
    const { user } = useAuthContext();
    const employeeId = user?.id;
    const { enqueue } = useToastContext();
    const [employee, setEmployee] = useState<Employee | null>(null);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        void EmployeeService.getEmployee(employeeId)
            .then((full) => {
                if (!cancelled) setEmployee(full);
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                enqueue({ message: failureMessage(error, 'Failed to load account'), immediate: true });
                onCancel();
            });
        return () => {
            cancelled = true;
        };
    }, [employeeId, enqueue, onCancel]);

    if (!user) return null;

    if (!employee || employee.id !== employeeId) {
        return (
            <ContentDialog isOpen title="Account" onCancel={onCancel} type="preview">
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 3 }}>
                    <CircularProgress size={24} aria-label="Loading account" />
                </Box>
            </ContentDialog>
        );
    }

    return (
        <EmployeeDialog
            isOpen
            mode="view"
            employeeId={employee.id}
            initialData={toFormData(employee)}
            is_owner={employee.is_owner}
            actingIsOwner={user.is_owner}
            onConfirm={noConfirm}
            onCancel={onCancel}
        />
    );
}
