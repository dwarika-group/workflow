import { Box, CircularProgress, Stack } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowForwardIcon from '@mui/icons-material/ArrowForwardTwoTone';
import { TooltipButton, ConfirmDialog } from 'components';
import { EmployeePicker, ContentDialog, ContentDialogRowList } from 'components';
import { DeviceEmployeeItem } from 'features/attendance/devices/series/DeviceEmployee';
import type { DeviceEmployeesDialogProps } from './DeviceEmployeesDialog.types';
import { useDeviceEmployeesDialogViewModel } from './DeviceEmployeesDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function DeviceEmployeesDialog(props: DeviceEmployeesDialogProps) {
    const { isOpen } = props;
    const {
        loading,
        deletingId,
        selectedEmployee,
        setSelectedEmployee,
        enrolling,
        avatarSrcs,
        requestDelete,
        deleteTarget,
        cancelDelete,
        confirmDelete,
        requestEnroll,
        enrollTarget,
        cancelEnroll,
        confirmEnroll,
        handleClose,
        busy,
        items,
        pickerOptions,
        rowsApi,
    } = useDeviceEmployeesDialogViewModel(props);

    const deleteTargetName = items.find(({ id }) => id === deleteTarget)?.emp?.name;

    return (
        <>
            <ContentDialog
                isOpen={isOpen}
                title="Employees"
                type="preview"
                onCancel={handleClose}
                cancelDisabled={busy}
            >
                <Stack spacing={APP_SPACING}>
                    <ContentDialogRowList
                        rows={items}
                        scrollRef={rowsApi.scrollRef}
                        innerRef={rowsApi.innerRef}
                        loading={loading}
                        loadingText="Loading employees..."
                        emptyText="No employee records"
                        getRowKey={({ id }) => id}
                        renderRow={({ id, emp }) => (
                            <DeviceEmployeeItem
                                employeeId={id}
                                emp={emp}
                                avatarSrc={emp?.avatar_url ? avatarSrcs[emp.avatar_url] : undefined}
                                isDeleting={deletingId === id}
                                disabled={busy}
                                onDelete={requestDelete}
                            />
                        )}
                    />

                    {!loading && (
                        <Box
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: APP_SPACING,
                                p: 2,
                                border: 1,
                                borderColor: (theme) => alpha(theme.palette.text.primary, 0.23),
                                borderRadius: 1,
                            }}
                        >
                            <Box sx={{ flex: 1 }}>
                                <EmployeePicker
                                    pickerMode="single"
                                    required
                                    label="Employee"
                                    value={selectedEmployee}
                                    onChange={setSelectedEmployee}
                                    options={pickerOptions}
                                    disabled={busy}
                                />
                            </Box>
                            <Box
                                component="span"
                                sx={{
                                    width: 56,
                                    height: 56,
                                    flexShrink: 0,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    border: '1px solid',
                                    borderColor: (t) => alpha(t.palette.text.primary, 0.23),
                                    borderRadius: 1,
                                    '&:hover': { borderColor: 'text.primary' },
                                }}
                            >
                                {enrolling ? (
                                    <CircularProgress size={20} />
                                ) : (
                                    <TooltipButton
                                        label="Continue"
                                        disabled={!selectedEmployee || busy}
                                        onClick={requestEnroll}
                                    >
                                        <ArrowForwardIcon />
                                    </TooltipButton>
                                )}
                            </Box>
                        </Box>
                    )}
                </Stack>
            </ContentDialog>
            <ConfirmDialog
                isOpen={isOpen && deleteTarget !== null}
                itemPresent={items.some(({ id }) => id === deleteTarget)}
                description={
                    deleteTargetName
                        ? `Do you really want to remove ${deleteTargetName} from this device?`
                        : 'Do you really want to remove this employee from the device?'
                }
                onCancel={cancelDelete}
                onConfirm={confirmDelete}
            />
            <ConfirmDialog
                isOpen={isOpen && enrollTarget}
                itemPresent={pickerOptions.some(({ id }) => id === selectedEmployee?.id)}
                description={
                    selectedEmployee
                        ? `Do you really want to enroll ${selectedEmployee.name}'s fingerprint on this device?`
                        : 'Do you really want to enroll this fingerprint on this device?'
                }
                onCancel={cancelEnroll}
                onConfirm={confirmEnroll}
            />
        </>
    );
}
