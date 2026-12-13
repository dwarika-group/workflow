import { deleteRecords, getRecord, putRecord } from 'services/indexedDb';
import type { FormsPage } from './FormsView.types';

interface FormsCacheRecord extends FormsPage {
    id: string;
    created_at: number;
    updated_at: number;
}

export const readFormsCache = (ownerId: string, id: string) =>
    getRecord<FormsCacheRecord>(ownerId, 'DataChainlistForms', id);
export const writeFormsCache = (ownerId: string, id: string, result: FormsPage) =>
    putRecord<FormsCacheRecord>(ownerId, 'DataChainlistForms', { id, ...result });

export const invalidateFormsCache = (ownerId: string) =>
    deleteRecords(ownerId, 'DataChainlistForms', ['read:NEWEST', 'read:OLDEST', 'write:NEWEST', 'write:OLDEST']);
