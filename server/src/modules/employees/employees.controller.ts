import type { Request, Response } from 'express';
import {
    listEmployees,
    readSessionEmployee,
    searchEmployees,
    read,
    createEmployee,
    updateEmployee,
    deactivateEmployee,
    restore,
    updateEmployeeNote,
    checkEmployee,
    uploadEmployeeAttachment,
    removeEmployeeAttachment,
    uploadEmployeeRecordFile,
    removeEmployeeRecordFile,
} from './employees.service';
import { resolveAttachmentFile, resolveEmployeeRecordFile } from './employees.storage';
import type { ReadAttachmentType } from './employees.storage';
import { sendSuccess } from 'util/response.util';
import { sendStoredFile } from 'util/file.util';
import { resolvePermissions } from 'util/user.util';
import type { ListQuery } from './employees.validation';
import { emitToAll, emitToUser } from 'core/emitter';
import type {
    EmployeeParam,
    SearchQuery,
    CreateBody,
    UpdateBody,
    NoteBody,
    CheckBody,
    AttachmentParam,
    RecordParam,
    RecordFileParam,
} from './employees.types';

export const showSessionEmployee = async (req: Request, res: Response) => {
    return sendSuccess(res)
        .data({ employee: await readSessionEmployee(req.user!) })
        .send();
};

export const list = async (req: Request, res: Response) => {
    const { page, year } = req.query as unknown as ListQuery;
    const result = await listEmployees(page, year);
    const permissions = await resolvePermissions(req.user!.id);
    if (permissions.some(({ module }) => module === 'EMPLOYEES')) return sendSuccess(res).data(result).send();
    const employees = result.employees.map(
        ({ birth_date, nationality, religion, marital_status, ...employee }) => employee,
    );
    return sendSuccess(res)
        .data({ ...result, employees })
        .send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, status, order } = req.query as unknown as SearchQuery;
    const result = await searchEmployees(q, page, status, order);
    return sendSuccess(res).data(result).send();
};

export const show = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    const employee = await read(id);
    return sendSuccess(res).data(employee).send();
};

export const create = async (req: Request, res: Response) => {
    const { employee, socketEmployee } = await createEmployee(req.body as CreateBody, req.user!.is_owner);
    emitToAll('employees:create', { employee: socketEmployee, profile_changed: true });
    return sendSuccess(res).message('Employee created.').data(employee).code(201).send();
};

export const update = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    const { employee, socketEmployee } = await updateEmployee(id, req.body as UpdateBody, req.user!.is_owner);
    emitToAll('employees:modify', { employee: socketEmployee, profile_changed: true });
    return sendSuccess(res).message('Employee updated.').data(employee).send();
};

export const deactivate = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    await deactivateEmployee(id);
    emitToAll('employees:deactivate', { id });
    emitToUser(id, 'employees:session:invalidate', {});
    return sendSuccess(res).message('Employee deactivated.').send();
};

export const reactivate = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    await restore(id);
    emitToAll('employees:reactivate', { id });
    return sendSuccess(res).message('Employee reactivated.').send();
};

export const updateNote = async (req: Request, res: Response) => {
    const { content } = req.body as NoteBody;
    await updateEmployeeNote(req.user!.id, content);
    emitToUser(req.user!.id, 'employees:note:modify', { content });
    return sendSuccess(res).message('Note saved.').send();
};

export const check = async (req: Request, res: Response) => {
    const body = req.body as CheckBody;
    const result = await checkEmployee(body, body.exclude_id ?? null);
    return sendSuccess(res).data(result).send();
};

export const uploadAttachment = async (req: Request, res: Response) => {
    if (!req.file) {
        throw Object.assign(new Error('No file was provided here.'), { code: 400 });
    }
    const { employee_id: id, type } = req.params as unknown as AttachmentParam;
    const { url, socketEmployee } = await uploadEmployeeAttachment(id, req.file, type);
    emitToAll('employees:modify', { employee: socketEmployee });
    return sendSuccess(res).message('File uploaded.').data({ url }).send();
};

export const removeAttachment = async (req: Request, res: Response) => {
    const { employee_id: id, type } = req.params as unknown as AttachmentParam;
    const { socketEmployee } = await removeEmployeeAttachment(id, type);
    emitToAll('employees:modify', { employee: socketEmployee });
    return sendSuccess(res).message('File removed.').send();
};

export const getAttachment = (req: Request, res: Response) => {
    const {
        employee_id: id,
        type,
        filename,
    } = req.params as unknown as {
        employee_id: string;
        type: ReadAttachmentType;
        filename: string;
    };
    return sendStoredFile(res, resolveAttachmentFile(id, type, filename));
};

export const uploadRecordFile = async (req: Request, res: Response) => {
    if (!req.file) {
        throw Object.assign(new Error('No file was provided here.'), { code: 400 });
    }
    const { employee_id: id, record_id: recordId } = req.params as unknown as RecordParam;
    const { url, socketEmployee } = await uploadEmployeeRecordFile(id, recordId, req.file);
    emitToAll('employees:modify', { employee: socketEmployee });
    return sendSuccess(res).message('File uploaded.').data({ url }).send();
};

export const removeRecordFile = async (req: Request, res: Response) => {
    const { employee_id: id, record_id: recordId } = req.params as unknown as RecordParam;
    const { socketEmployee } = await removeEmployeeRecordFile(id, recordId);
    emitToAll('employees:modify', { employee: socketEmployee });
    return sendSuccess(res).message('File removed.').send();
};

export const getRecordFile = (req: Request, res: Response) => {
    const { employee_id: id, filename } = req.params as unknown as RecordFileParam;
    return sendStoredFile(res, resolveEmployeeRecordFile(id, filename));
};
