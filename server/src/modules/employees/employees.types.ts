import type { CacheAsideListResult } from 'util/list.util';
import type { ListEmployeeRow } from './employees.model';
import type {
    shapeEmployee,
    shapeListEmployee,
    shapeSocketEmployee,
    shapeSocketEmployeeWithAvatar,
} from './employees.view';

export type {
    EmployeeParam,
    PermissionInput,
    CreateBody,
    UpdateBody,
    NoteBody,
    CheckBody,
    AttachmentParam,
    AttachmentType,
    RecordParam,
    RecordFileParam,
    SearchQuery,
} from './employees.validation';

export type ShapedEmployee = ReturnType<typeof shapeEmployee>;
export type ShapedListEmployee = ReturnType<typeof shapeListEmployee<ListEmployeeRow>>;
export type ShapedSocketEmployee = ReturnType<typeof shapeSocketEmployee | typeof shapeSocketEmployeeWithAvatar>;

export interface EmployeeListResult {
    employees: ShapedListEmployee[];
    pagination: CacheAsideListResult<ShapedListEmployee>['pagination'];
}

export interface CheckResult {
    conflicts: string[];
}

export interface FileUploadResult {
    url: string;
    socketEmployee: ShapedSocketEmployee;
}

export interface SocketOnlyResult {
    socketEmployee: ShapedSocketEmployee;
}

export interface EmployeeMutationResult {
    employee: ShapedEmployee;
    socketEmployee: ShapedSocketEmployee;
}
