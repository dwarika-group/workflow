import type { BleMessage } from './AttendanceLayout.types';

export const LOG_STREAM_OUTDATED = '! device firmware has no live logs, update it first';
export const LOG_STREAM_DISCONNECTED = '! device disconnected';

const encode = (payload: object) => new TextEncoder().encode(JSON.stringify(payload));

export async function startDeviceLogStream({
    bleDevice,
    txChar,
    rxChar,
    log,
}: {
    bleDevice: BluetoothDevice;
    txChar: BluetoothRemoteGATTCharacteristic;
    rxChar: BluetoothRemoteGATTCharacteristic;
    log: (line: string) => void;
}): Promise<() => void> {
    let active = true;
    let partial = '';

    const onMessage = (e: Event) => {
        try {
            const msg: BleMessage = JSON.parse(
                new TextDecoder().decode((e.target as BluetoothRemoteGATTCharacteristic).value),
            );
            if (msg.action === 'log' && typeof msg.line === 'string') {
                partial += msg.line;
                if (msg.more) return;
                log(partial);
                partial = '';
            } else if (msg.error === 'unknown_action') log(LOG_STREAM_OUTDATED);
        } catch {}
    };
    const detach = () => {
        txChar.removeEventListener('characteristicvaluechanged', onMessage);
        bleDevice.removeEventListener('gattserverdisconnected', onDisconnect);
    };
    const onDisconnect = () => {
        if (!active) return;
        active = false;
        detach();
        log(LOG_STREAM_DISCONNECTED);
    };

    txChar.addEventListener('characteristicvaluechanged', onMessage);
    bleDevice.addEventListener('gattserverdisconnected', onDisconnect);

    try {
        await rxChar.writeValue(encode({ action: 'logs_start' }));
    } catch (e) {
        active = false;
        detach();
        throw e;
    }

    return () => {
        if (!active) return;
        active = false;
        detach();
        rxChar
            .writeValue(encode({ action: 'logs_stop' }))
            .catch(() => {})
            .finally(() => {
                try {
                    bleDevice.gatt?.disconnect();
                } catch {}
            });
    };
}
