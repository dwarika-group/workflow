import type { Request, Response } from 'express';
import {
    listEmployees,
    readSessionEmployee,
    read,
    createEmployee,
    updateEmployee,
    deactivateEmployee,
    restore,
    updateEmployeeNote,
    checkEmployee,
    uploadEmployeeRecordFile,
    removeEmployeeRecordFile,
} from './employees.service';
import { resolveEmployeeFile } from './employees.storage';
import { withoutPrivateFields } from './employees.view';
import { sendSuccess } from 'util/response.util';
import { sendStoredFile } from 'util/file.util';
import { resolvePermissions } from 'util/user.util';
import { NEW_FILE, type ListQuery } from './employees.validation';
import { emitToAll, emitToUser } from 'core/emitter';
import { emitEmployeeRecords } from './employees.socket';
import { emitDeviceEmployee, emitDeviceEmployeeRemoval } from 'modules/attendance/devices/devices.employees';
import type {
    EmployeeParam,
    CreateBody,
    UpdateBody,
    NoteBody,
    CheckBody,
    RecordModifyParam,
    RecordUploadBody,
    RecordFileParam,
    EmployeeFileParam,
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
    return sendSuccess(res)
        .data({ ...result, employees: result.employees.map(withoutPrivateFields) })
        .send();
};

export const show = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    const employee = await read(id);
    return sendSuccess(res).data(employee).send();
};

export const create = async (req: Request, res: Response) => {
    const { employee, socketEmployee, records } = await createEmployee(req.body as CreateBody, req.user!.is_owner);
    emitToAll('employees:create', { employee: socketEmployee, profile_changed: true });
    await Promise.all([emitEmployeeRecords(employee.id, records), emitDeviceEmployee('employees:create', employee.id)]);
    return sendSuccess(res).message('Employee created.').data(employee).code(201).send();
};

export const update = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    const { employee, socketEmployee, records } = await updateEmployee(id, req.body as UpdateBody, req.user!.is_owner);
    emitToAll('employees:modify', { employee: socketEmployee, profile_changed: true });
    await Promise.all([emitEmployeeRecords(id, records), emitDeviceEmployee('employees:modify', id)]);
    return sendSuccess(res).message('Employee updated.').data(employee).send();
};

export const deactivate = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    if (await deactivateEmployee(id)) {
        emitToAll('employees:deactivate', { id });
        emitDeviceEmployeeRemoval(id);
        emitToUser(id, 'employees:session:invalidate', {});
    }
    return res.status(204).end();
};

export const reactivate = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    const employee = await restore(id);
    emitToAll('employees:reactivate', { id });
    await emitDeviceEmployee('employees:reactivate', id);
    return sendSuccess(res).message('Employee reactivated.').data(employee).send();
};

export const updateNote = async (req: Request, res: Response) => {
    const { content } = req.body as NoteBody;
    await updateEmployeeNote(req.user!.id, content);
    emitToUser(req.user!.id, 'employees:note:modify', { content });
    return sendSuccess(res).message('Note saved.').data({ content }).send();
};

export const check = async (req: Request, res: Response) => {
    const body = req.body as CheckBody;
    const result = await checkEmployee(body, body.exclude_id ?? null);
    return sendSuccess(res).data(result).send();
};

export const getEmployeeFile = (req: Request, res: Response) => {
    const { employee_id: id, type, filename } = req.params as unknown as EmployeeFileParam;
    return sendStoredFile(res, resolveEmployeeFile(id, type === 'document' ? 'documents' : type, filename));
};

export const uploadRecordFile = async (req: Request, res: Response) => {
    if (!req.file) {
        throw Object.assign(new Error('No file was provided here.'), { code: 422 });
    }
    const { employee_id: id, type, filename } = req.params as unknown as RecordModifyParam;
    const { record_id: recordId } = req.body as RecordUploadBody;
    const current = filename === NEW_FILE ? null : filename;
    const { name, socketEmployee, records } = await uploadEmployeeRecordFile(id, type, req.file, current, recordId);
    emitToAll('employees:modify', { employee: socketEmployee });
    await Promise.all([
        emitEmployeeRecords(id, records),
        type === 'photo' && emitDeviceEmployee('employees:modify', id),
    ]);
    return sendSuccess(res)
        .message('File uploaded.')
        .data({ name })
        .code(current ? 200 : 201)
        .send();
};

export const removeRecordFile = async (req: Request, res: Response) => {
    const { employee_id: id, type, filename } = req.params as unknown as RecordFileParam;
    const removed = await removeEmployeeRecordFile(id, type, filename);
    if (removed) {
        emitToAll('employees:modify', { employee: removed.socketEmployee });
        await Promise.all([
            emitEmployeeRecords(id, removed.records),
            type === 'photo' && emitDeviceEmployee('employees:modify', id),
        ]);
    }
    return res.status(204).end();
};
