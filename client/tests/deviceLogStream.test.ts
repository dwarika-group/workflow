import { describe, it, expect, vi } from 'vitest';
import {
    LOG_STREAM_DISCONNECTED,
    LOG_STREAM_OUTDATED,
    startDeviceLogStream,
} from 'features/attendance/layout/Main/deviceLogStream';
import { LOG_LINES_MAX, appendLogLine } from 'features/attendance/layout/Main/AttendanceLayout.model';
import { DEVICE_MENU } from 'features/attendance/devices/record/Device/DeviceItemRecord.model';

class FakeCharacteristic extends EventTarget {
    value: DataView | null = null;
    writes: string[] = [];
    failWrites = false;

    writeValue = vi.fn(async (data: Uint8Array) => {
        if (this.failWrites) throw new Error('GATT write failed');
        this.writes.push(new TextDecoder().decode(data));
    });

    notify(message: object) {
        this.value = new DataView(new TextEncoder().encode(JSON.stringify(message)).buffer);
        this.dispatchEvent(new Event('characteristicvaluechanged'));
    }
}

const setup = () => {
    const txChar = new FakeCharacteristic();
    const rxChar = new FakeCharacteristic();
    const bleDevice = Object.assign(new EventTarget(), { gatt: { disconnect: vi.fn() } });
    const lines: string[] = [];
    const start = () =>
        startDeviceLogStream({
            bleDevice: bleDevice as unknown as BluetoothDevice,
            txChar: txChar as unknown as BluetoothRemoteGATTCharacteristic,
            rxChar: rxChar as unknown as BluetoothRemoteGATTCharacteristic,
            log: (line) => lines.push(line),
        });
    return { txChar, rxChar, bleDevice, lines, start };
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('device log stream', () => {
    it('asks the device to start and shows its log lines exactly as sent', async () => {
        const { txChar, rxChar, lines, start } = setup();
        await start();

        expect(rxChar.writes).toEqual([JSON.stringify({ action: 'logs_start' })]);
        txChar.notify({ success: true, action: 'logs_start' });
        txChar.notify({
            action: 'log',
            line: '2026-11-13T09:30:00 @ Debug -> loop(): defer.execute(2): Attendance recorded.',
        });
        txChar.notify({
            action: 'log',
            line: '2026-11-13T09:30:05 @ Error -> httpRequest(): Failed because WiFi is not connected.',
        });

        expect(lines).toEqual([
            '2026-11-13T09:30:00 @ Debug -> loop(): defer.execute(2): Attendance recorded.',
            '2026-11-13T09:30:05 @ Error -> httpRequest(): Failed because WiFi is not connected.',
        ]);
    });

    it('joins a long line the device sends in parts back into one line', async () => {
        const { txChar, lines, start } = setup();
        await start();

        txChar.notify({
            action: 'log',
            line: '2026-11-13T09:30:00 @ Debug -> httpRequest(): requestString: [{',
            more: true,
        });
        txChar.notify({ action: 'log', line: '"employee_id":"cmvj53lq3001dncija4spu7as",', more: true });
        txChar.notify({ action: 'log', line: '"status":"IN"}]' });
        txChar.notify({ action: 'log', line: '2026-11-13T09:30:01 @ Debug -> httpRequest(): httpCode: 201' });

        expect(lines).toEqual([
            '2026-11-13T09:30:00 @ Debug -> httpRequest(): requestString: [{"employee_id":"cmvj53lq3001dncija4spu7as","status":"IN"}]',
            '2026-11-13T09:30:01 @ Debug -> httpRequest(): httpCode: 201',
        ]);
    });

    it('tells the user when the device firmware has no live logs', async () => {
        const { txChar, lines, start } = setup();
        await start();

        txChar.notify({ success: false, error: 'unknown_action' });

        expect(lines).toEqual([LOG_STREAM_OUTDATED]);
    });

    it('stops the stream, stops listening and disconnects when closed', async () => {
        const { txChar, rxChar, bleDevice, lines, start } = setup();
        const stop = await start();

        stop();
        await settle();
        txChar.notify({ action: 'log', line: 'after close' });
        stop();
        await settle();

        expect(rxChar.writes).toEqual([
            JSON.stringify({ action: 'logs_start' }),
            JSON.stringify({ action: 'logs_stop' }),
        ]);
        expect(bleDevice.gatt.disconnect).toHaveBeenCalledTimes(1);
        expect(lines).toEqual([]);
    });

    it('reports a dropped connection once and then ignores closing', async () => {
        const { txChar, rxChar, bleDevice, lines, start } = setup();
        const stop = await start();

        bleDevice.dispatchEvent(new Event('gattserverdisconnected'));
        bleDevice.dispatchEvent(new Event('gattserverdisconnected'));
        txChar.notify({ action: 'log', line: 'late line' });
        stop();
        await settle();

        expect(lines).toEqual([LOG_STREAM_DISCONNECTED]);
        expect(rxChar.writes).toEqual([JSON.stringify({ action: 'logs_start' })]);
        expect(bleDevice.gatt.disconnect).not.toHaveBeenCalled();
    });

    it('stops listening when the start request cannot be sent', async () => {
        const { txChar, rxChar, lines, start } = setup();
        rxChar.failWrites = true;

        await expect(start()).rejects.toThrow('GATT write failed');
        txChar.notify({ action: 'log', line: 'should not show' });

        expect(lines).toEqual([]);
    });
});

describe('debug terminal', () => {
    it('keeps only the latest lines', () => {
        const full = Array.from({ length: LOG_LINES_MAX }, (_, i) => `line ${i}`);
        const next = appendLogLine(full, 'newest');

        expect(next).toHaveLength(LOG_LINES_MAX);
        expect(next[0]).toBe('line 1');
        expect(next[next.length - 1]).toBe('newest');
    });

    it('offers Debug in the device menu, before Remove', () => {
        const ids = DEVICE_MENU.map((item) => item.id);

        expect(DEVICE_MENU.find((item) => item.id === 'debug')?.label).toBe('Debug');
        expect(ids.indexOf('debug')).toBe(ids.indexOf('remove') - 1);
    });
});
