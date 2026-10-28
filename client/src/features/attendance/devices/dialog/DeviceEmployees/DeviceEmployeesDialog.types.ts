export interface DeviceEmployeesDialogProps {
    isOpen: boolean;
    bleDevice: BluetoothDevice | null;
    onClose: () => void;
    initialEmployeeIds?: string[];
}
