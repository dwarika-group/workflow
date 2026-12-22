import { Bucket } from '@upstash/blob';
import { UPSTASH_BLOB_TOKEN } from './env.config';

export const blob: Bucket | null = UPSTASH_BLOB_TOKEN ? new Bucket({ token: UPSTASH_BLOB_TOKEN }) : null;
