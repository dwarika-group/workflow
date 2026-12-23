import fs from 'fs';
import { Bucket } from '@upstash/blob';
import { DEVICE_APP } from '../modules/attendance/devices/devices.constants';

/**
 * Uploads the attendance app CI built to the bucket's attendance/android folder, replacing the previous one:
 *   npm run android:publish -- <local apk>
 */
const main = async (): Promise<void> => {
    const [source] = process.argv.slice(2);
    const token = process.env.UPSTASH_BLOB_TOKEN?.trim();
    if (!source) throw new Error('Usage: android:publish <local apk>');
    if (!token) throw new Error('UPSTASH_BLOB_TOKEN is required.');
    const body = fs.readFileSync(source);
    await new Bucket({ token }).put(DEVICE_APP.key, body, { contentType: DEVICE_APP.contentType });
    console.log(`Published ${source} to ${DEVICE_APP.key} (${body.length} bytes)`);
};

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});
