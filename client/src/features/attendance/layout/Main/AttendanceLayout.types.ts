export interface BleMessage {
    action?: string;
    device_id?: string;
    mac_address?: string;
    serial_number?: string;
    wifi_ssid_suggestion?: string;
    employee_id?: string;
    message?: string;
    line?: string;
    more?: boolean;
    error?: string;
    content?: string;
    success?: boolean;
    done?: boolean;
    current?: number;
    total?: number;
}

export interface PendingRemove {
    id: string;
    bleDevice: BluetoothDevice;
    rxChar: BluetoothRemoteGATTCharacteristic | null;
    txChar: BluetoothRemoteGATTCharacteristic | null;
}

export interface PendingBleTarget {
    id: string;
    bleDevice: BluetoothDevice;
}
