import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { sendStoredFile } from 'util/file.util';
import { emitStorageEvent } from './storage.socket';
import { resolveStorageFile } from './storage.storage';
import { shapeReceivedStorageFile } from './storage.view';
import type { FileParam, ListQuery, ModifyBody, SearchQuery, ShowQuery } from './storage.types';
import {
    authorizeStorageFile,
    createStorageFiles,
    listStorageFiles,
    modifyStorageFile,
    readStorageFile,
    readStorageSummary,
    removeStorageFile,
    searchStorageFiles,
} from './storage.service';

const storageOf = async (employeeId: string) => {
    const storage = await readStorageSummary(employeeId);
    return storage ? { storage } : {};
};

export const list = async (req: Request, res: Response) => {
    const { page, tab, order, year } = req.query as unknown as ListQuery;
    const result = await listStorageFiles(req.user!.id, tab, page, order, year);
    return sendSuccess(res).data(result).send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, tab, order, year } = req.query as unknown as SearchQuery;
    const result = await searchStorageFiles(req.user!.id, q, tab, page, order, year);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const files = await createStorageFiles(req.user!.id, req.files as Express.Multer.File[] | undefined);
    const storage = await storageOf(req.user!.id);
    for (const file of files) emitStorageEvent('storage:owned:create', [req.user!.id], { file, ...storage });
    return sendSuccess(res)
        .message(files.length === 1 ? 'File uploaded.' : 'Files uploaded.')
        .data({ files, ...storage })
        .code(201)
        .send();
};

export const modify = async (req: Request, res: Response) => {
    const { file_id: id } = req.params as unknown as FileParam;
    const { file, added, removed, kept } = await modifyStorageFile(id, req.user!.id, req.body as ModifyBody);
    const received = shapeReceivedStorageFile(file, false);
    emitStorageEvent('storage:owned:modify', [req.user!.id], { file });
    emitStorageEvent('storage:received:create', added, { file: received });
    emitStorageEvent('storage:received:modify', kept, { file: received });
    emitStorageEvent('storage:received:remove', removed, { id });
    return sendSuccess(res).message('File updated.').data(file).send();
};

export const remove = async (req: Request, res: Response) => {
    const { file_id: id } = req.params as unknown as FileParam;
    const removed = await removeStorageFile(id, req.user!.id);
    if (removed?.kind === 'deleted') {
        emitStorageEvent('storage:owned:remove', [req.user!.id], { id, ...(await storageOf(req.user!.id)) });
        emitStorageEvent('storage:received:remove', removed.recipient_ids, { id });
    }
    if (removed?.kind === 'left') {
        emitStorageEvent('storage:received:remove', [req.user!.id], { id });
        emitStorageEvent('storage:owned:modify', [removed.file.employee_id], { file: removed.file });
    }
    return res.status(204).end();
};

export const show = async (req: Request, res: Response) => {
    const { file_id: id } = req.params as unknown as FileParam;
    const { download } = req.query as unknown as ShowQuery;
    const viewerId = req.user?.id ?? null;
    const file = await authorizeStorageFile(id, viewerId);
    if (download) return sendStoredFile(res, resolveStorageFile(file.employee_id, file.data, file.mime), file.name);
    return sendSuccess(res)
        .data(await readStorageFile(file, viewerId))
        .send();
};
