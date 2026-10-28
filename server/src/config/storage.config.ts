import { Bucket } from '@upstash/blob';

export const blob: Bucket | null = process.env.UPSTASH_BLOB_TOKEN ? Bucket.fromEnv() : null;
