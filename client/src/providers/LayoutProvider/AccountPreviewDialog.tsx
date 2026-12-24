import { EmployeeDialog } from 'features/employees/dialog/Main';
import { toFormData } from 'features/employees/utility';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { Employee } from 'providers/EmployeeProvider';

const noConfirm = () => {};

export default function AccountPreviewDialog({
    employee,
    isOpen,
    onCancel,
}: {
    employee: Employee;
    isOpen: boolean;
    onCancel: () => void;
}) {
    const { user } = useAuthContext();
    const { getEmployeeById } = useEmployeeContext();
    if (!user || employee.id !== user.id) return null;

    return (
        <EmployeeDialog
            isOpen={isOpen}
            mode="view"
            employeeId={employee.id}
            initialData={toFormData(employee)}
            storage={getEmployeeById(user.id)?.storage ?? user.storage}
            is_owner={employee.is_owner}
            actingIsOwner={user.is_owner}
            onConfirm={noConfirm}
            onCancel={onCancel}
        />
    );
}
