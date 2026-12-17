import type { CacheAsideListResult } from 'util/list.util';
import type { ListEmployeeRow } from './employees.model';
import type { ShapedRecord } from './employees.record';
import type {
    shapeEmployee,
    shapeListEmployee,
    shapeSocketEmployee,
    shapeSocketEmployeeWithImages,
} from './employees.view';

export type {
    EmployeeParam,
    PermissionInput,
    CreateBody,
    UpdateBody,
    NoteBody,
    CheckBody,
    RecordModifyParam,
    RecordUploadBody,
    RecordFileParam,
    EmployeeFileParam,
    SearchQuery,
} from './employees.validation';

export type ShapedEmployee = ReturnType<typeof shapeEmployee>;
export type ShapedListEmployee = ReturnType<typeof shapeListEmployee<ListEmployeeRow>>;
export type ShapedSocketEmployee = ReturnType<typeof shapeSocketEmployee | typeof shapeSocketEmployeeWithImages>;

export interface EmployeeListResult {
    employees: ShapedListEmployee[];
    pagination: CacheAsideListResult<ShapedListEmployee>['pagination'];
}

export interface CheckResult {
    conflicts: string[];
}

export interface FileUploadResult {
    name: string;
    socketEmployee: ShapedSocketEmployee;
    records: ShapedRecord[] | null;
}

export interface SocketOnlyResult {
    socketEmployee: ShapedSocketEmployee;
    records: ShapedRecord[] | null;
}

export interface EmployeeMutationResult {
    employee: ShapedEmployee;
    socketEmployee: ShapedSocketEmployee;
    records: ShapedRecord[] | null;
}
