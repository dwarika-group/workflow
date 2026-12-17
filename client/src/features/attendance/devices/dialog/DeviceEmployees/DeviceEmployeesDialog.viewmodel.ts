import { useState, useEffect, useRef, useCallback } from 'react';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { getProtectedFileUrl, isProtectedPath } from 'hooks/useProtectedFile';
import type { Employee } from 'providers/EmployeeProvider';
import { useContentDialogRows } from 'components';
import { BLE_SERVICE_UUID, BLE_RX_UUID, BLE_TX_UUID } from './DeviceEmployeesDialog.model';
import type { DeviceEmployeesDialogProps } from './DeviceEmployeesDialog.types';
import type { BleMessage } from 'features/attendance/layout/Main/AttendanceLayout.types';

const createRow = () => '';

export function useDeviceEmployeesDialogViewModel({
    isOpen,
    bleDevice,
    onClose,
    initialEmployeeIds,
}: DeviceEmployeesDialogProps) {
    const { enqueue } = useToastContext();
    const { employees } = useEmployeeContext();
    const ownerId = useOptionalAuthContext()?.user?.id ?? null;

    const [loading, setLoading] = useState(true);
    const rowsApi = useContentDialogRows<string>({
        createRow,
        initial: [],
        isRowValid: () => true,
        canAddOnEnter: false,
    });
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
    const [enrolling, setEnrolling] = useState(false);
    const [avatarSrcs, setAvatarSrcs] = useState<Record<string, string>>({});

    const rxCharRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
    const pendingResolveRef = useRef<((msg: BleMessage) => void) | null>(null);
    const activeRef = useRef(false);

    const send = useCallback(
        (payload: object, timeoutMs = 15000): Promise<BleMessage> =>
            new Promise((resolve, reject) => {
                if (!rxCharRef.current) {
                    reject(new Error('Not connected'));
                    return;
                }
                const timeout = setTimeout(() => {
                    pendingResolveRef.current = null;
                    reject(new Error('Device timed out'));
                }, timeoutMs);
                pendingResolveRef.current = (msg) => {
                    clearTimeout(timeout);
                    resolve(msg);
                };
                rxCharRef.current.writeValue(new TextEncoder().encode(JSON.stringify(payload))).catch((e: Error) => {
                    clearTimeout(timeout);
                    pendingResolveRef.current = null;
                    reject(e);
                });
            }),
        [],
    );

    const sendChunked = useCallback(
        (payload: object, timeoutMs = 15000): Promise<string[]> =>
            new Promise((resolve, reject) => {
                if (!rxCharRef.current) {
                    reject(new Error('Not connected'));
                    return;
                }
                const ids: string[] = [];
                const timeout = setTimeout(() => {
                    pendingResolveRef.current = null;
                    reject(new Error('Device timed out'));
                }, timeoutMs);
                const handleMsg = (msg: BleMessage) => {
                    if (msg.employee_id) ids.push(msg.employee_id);
                    if (msg.done) {
                        clearTimeout(timeout);
                        resolve(ids);
                    } else {
                        pendingResolveRef.current = handleMsg;
                    }
                };
                pendingResolveRef.current = handleMsg;
                rxCharRef.current.writeValue(new TextEncoder().encode(JSON.stringify(payload))).catch((e: Error) => {
                    clearTimeout(timeout);
                    pendingResolveRef.current = null;
                    reject(e);
                });
            }),
        [],
    );

    useEffect(() => {
        if (!bleDevice) return;
        const onDisconnect = () => {
            rxCharRef.current = null;
        };
        bleDevice.addEventListener('gattserverdisconnected', onDisconnect);
        return () => bleDevice.removeEventListener('gattserverdisconnected', onDisconnect);
    }, [bleDevice]);

    useEffect(() => {
        if (isOpen && bleDevice) {
            activeRef.current = true;
            setDeletingId(null);
            setSelectedEmployee(null);
            setEnrolling(false);

            const hasPreloaded = initialEmployeeIds !== undefined;
            if (hasPreloaded) {
                rowsApi.setRows(initialEmployeeIds!);
                setLoading(false);
            } else {
                setLoading(true);
                rowsApi.setRows([]);
            }

            (async () => {
                try {
                    if (!bleDevice.gatt) return;
                    if (!bleDevice.gatt.connected || !rxCharRef.current) {
                        const server = await bleDevice.gatt.connect();
                        if (!activeRef.current) return;
                        const service = await server.getPrimaryService(BLE_SERVICE_UUID);
                        const txChar = await service.getCharacteristic(BLE_TX_UUID);
                        const rxChar = await service.getCharacteristic(BLE_RX_UUID);
                        rxCharRef.current = rxChar;

                        await txChar.startNotifications();
                        txChar.addEventListener('characteristicvaluechanged', (e: Event) => {
                            try {
                                const msg = JSON.parse(
                                    new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
                                );
                                const resolver = pendingResolveRef.current;
                                if (resolver) {
                                    pendingResolveRef.current = null;
                                    resolver(msg);
                                }
                            } catch {}
                        });
                    }

                    if (!hasPreloaded) {
                        const ids = await sendChunked({ action: 'list_employees' });
                        if (!activeRef.current) return;
                        rowsApi.setRows(ids);
                    }
                } catch {
                    if (!activeRef.current) return;
                    if (!hasPreloaded) {
                        enqueue({ message: 'Failed to fetch device employees', immediate: true });
                        onClose();
                    }
                } finally {
                    if (activeRef.current) setLoading(false);
                }
            })();
        } else {
            activeRef.current = false;
            pendingResolveRef.current = null;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const enrolledAvatarKey = rowsApi.rows.map((id) => employees.find((e) => e.id === id)?.avatar_url ?? '').join(',');

    useEffect(() => {
        if (rowsApi.rows.length === 0) return;
        const matched = employees.filter((e) => rowsApi.rows.includes(e.id));
        let cancelled = false;
        for (const emp of matched) {
            const url = emp.avatar_url;
            if (!url || !isProtectedPath(url) || avatarSrcs[url]) continue;
            getProtectedFileUrl(url, ownerId).then((objectUrl) => {
                if (cancelled || !objectUrl) return;
                setAvatarSrcs((prev) => ({ ...prev, [url]: objectUrl }));
            });
        }
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enrolledAvatarKey, ownerId]);

    const handleDelete = useCallback(
        async (employeeId: string) => {
            if (deletingId || enrolling) return;
            setDeletingId(employeeId);
            try {
                const ids = await sendChunked({ action: 'delete_employee', employee_id: employeeId });
                rowsApi.setRows(ids);
            } catch {
                enqueue({ message: 'Failed to delete device employee', immediate: true });
            } finally {
                setDeletingId(null);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [deletingId, enrolling, sendChunked, enqueue, rowsApi.setRows],
    );

    const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
    const requestDelete = useCallback(
        (employeeId: string) => {
            if (deletingId || enrolling) return;
            setDeleteTarget(employeeId);
        },
        [deletingId, enrolling],
    );
    const cancelDelete = () => setDeleteTarget(null);
    const confirmDelete = () => {
        if (deleteTarget) handleDelete(deleteTarget);
        setDeleteTarget(null);
    };

    const handleEnroll = useCallback(async () => {
        if (!selectedEmployee || enrolling || !!deletingId) return;
        setEnrolling(true);
        try {
            const res = await send({ action: 'enroll', employee_id: selectedEmployee.id }, 60000);
            if (res.success) {
                const ids = await sendChunked({ action: 'list_employees' });
                rowsApi.setRows(ids);
                setSelectedEmployee(null);
            } else {
                enqueue({ message: 'Fingerprint enrollment failed', immediate: true });
            }
        } catch {
            enqueue({ message: 'Failed to enroll employee', immediate: true });
        } finally {
            setEnrolling(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedEmployee, enrolling, deletingId, send, sendChunked, enqueue, rowsApi.setRows]);

    const [enrollTarget, setEnrollTarget] = useState(false);
    const requestEnroll = () => {
        if (!selectedEmployee || enrolling || !!deletingId) return;
        setEnrollTarget(true);
    };
    const cancelEnroll = () => setEnrollTarget(false);
    const confirmEnroll = () => {
        setEnrollTarget(false);
        handleEnroll();
    };

    const handleClose = useCallback(() => {
        activeRef.current = false;
        pendingResolveRef.current = null;
        onClose();
    }, [onClose]);

    const busy = !!deletingId || enrolling;
    const items = rowsApi.rows.map((id) => ({ id, emp: employees.find((e) => e.id === id) }));
    const pickerOptions = employees.filter((e) => !rowsApi.rows.includes(e.id));

    return {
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
    };
}
