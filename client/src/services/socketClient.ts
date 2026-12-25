import type { StorageSummary } from 'providers/AuthProvider';
import type { OperationReconciliation } from 'services/apiClient';
import type { ProjectFormEntry } from 'features/pipelines/projects/series/ProjectItem.types';
import type { FormFieldConfig } from 'components/FormEngine';
import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import type {
    AttendanceDevice,
    AttendanceDeviceScreensaver,
} from 'features/attendance/shared/service/AttendanceService';
import { io, type Socket } from 'socket.io-client';
import { API_ORIGIN } from 'services/apiOrigin';
import type { Frequency } from 'components';
import type { EmployeeActivity, EmployeeActivityUpdate } from 'providers/EmployeeProvider/employeePresence';

import type { DeviceActivityUpdate } from 'features/attendance/devices/devicePresence';
import type { DeviceRingerMode, DeviceVitals, DeviceVolumeDirection } from 'features/attendance/devices/deviceVitals';
import type { PinRemoval } from './PinService';

export interface SocketEmployee {
    id: string;
    created_at?: string;
    is_owner: boolean;
    is_deleted?: boolean;
    name: string;
    phone_code?: string;
    phone: string;
    gender: string;
    designation: string;
    department: string;
    start_time: string;
    working_hours: number;
    break_duration: number;
    qualification?: string | null;
    permissions: Array<{ module: string; status: 'READ' | 'WRITE'; amount?: number }>;
    blood_group: string;
    email?: string;
    avatar?: string | null;
    photo?: string | null;
    activity?: EmployeeActivity;
}

interface SocketBroadcast {
    id: string;
    employee_id: string;
    broadcast: {
        is_scheduled: boolean;
        scheduled_at?: string;
        executed_at?: string;
        created_at: string;
        message: string;
        recipient_ids: string[];
        cc_family: boolean;
        frequency?: Frequency;
    };
}

interface SocketStorageFile {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    public: boolean;
    recipient_ids: string[];
    created_at: string;
    updated_at: string;
}

interface SocketReceivedStorageFile {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    created_at: string;
    updated_at: string;
    suspended: boolean;
}

export interface SocketClosure {
    id: string;
    employee_id: string;
    note: string;
    date: string;
    status: 'HALF_DAY' | 'CLOSED';
}

export interface SocketLeave {
    id: string;
    date: string;
    note: string;
    status: 'HALF_DAY' | 'LEAVE' | 'ON_DUTY';
    employee_id: string;
}

export interface SocketDiscredit {
    id: string;
    deductor_id: string;
    deductee_id: string;
    note: string;
    points: number;
    created_at: string;
    updated_at: string;
}

export interface SocketWeek {
    id: string;
    day: number;
    status: 'OPEN' | 'HALF_DAY' | 'CLOSED';
}

export interface SocketTask {
    id: string;
    repeating_id?: string;
    frequency?: string;
    name: string;
    remarks?: string | null;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    planned_at: string;
    completed_at?: string | null;
    verified_at?: string | null;
    assigner_id?: string;
    doer_id: string;
}

export interface SocketBlueprintRule {
    id: string;
    doer_id: string;
    name: string;
    frequency: string;
}

interface SocketChainlistStep {
    id: string;
    position: number;
    name: string;
    color: string | null;
    type: 'STEP' | 'LINK';
    duration: number;
    setting_async_mode: boolean;
    setting_inherit_time: boolean;
    setting_examine_timetable: boolean;
    setting_notify_doers: boolean;
    setting_choose_doer: boolean;
    setting_remarks: boolean;
    setting_form_submit: boolean;
    form_links: StepFormLink[];
    setting_file_upload: 'DISABLED' | 'OPTIONAL' | 'BLOCK_YES' | 'BLOCK_NO' | 'BLOCK_BOTH';
    setting_record_location: boolean;
    setting_additional_duration: boolean;
    setting_utility_mode: boolean;
    setting_independent_form: boolean;
    setting_forward_uploads: boolean;
    setting_computed_columns: boolean;
    formula_data: { label: string; formula: string }[];
    setting_yes_action:
        'CONTINUE_NEXT' | 'CONTINUE_JUMP' | 'PREVIOUS_PURGE' | 'RESTART_PURGE' | 'RESTART_DUPLICATE' | 'STOP';
    setting_yes_jump_step_id: string | null;
    setting_no_action:
        'CONTINUE_NEXT' | 'CONTINUE_JUMP' | 'PREVIOUS_PURGE' | 'RESTART_PURGE' | 'RESTART_DUPLICATE' | 'STOP';
    setting_no_jump_step_id: string | null;
    setting_skip_action:
        'CONTINUE_NEXT' | 'CONTINUE_JUMP' | 'PREVIOUS_PURGE' | 'RESTART_PURGE' | 'RESTART_DUPLICATE' | 'STOP';
    setting_skip_jump_step_id: string | null;
    link_blueprint: { id: string; name: string } | null;
    doer_ids: string[];
    created_at: string;
    updated_at: string;
}

type SocketChainlistFormField = Pick<FormFieldConfig, 'type' | 'label'>;

export interface SocketChainlistBlueprint {
    id: string;
    name: string;
    description: string;
    form: FormFieldConfig[];
    created_at: string;
    updated_at: string;
    steps: SocketChainlistStep[];
    has_projects: boolean;
    parents: { id: string; name: string }[];
    setting_independent_form: boolean;
}

export interface SocketChainlistProject {
    id: string;
    name: string;
    blueprint: { id: string; name: string };
    start_number: number | null;
    forms?: ProjectFormEntry[];
    doer_ids: string[];
    doer_mode: 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';
    doer_list: string[];
    setting_internal_form_enabled: boolean;
    setting_external_form_enabled: boolean;
    created_at: string;
    updated_at: string;
}

export interface SocketChainlistFormSetting {
    setting_internal_form_enabled: boolean;
    setting_external_form_enabled: boolean;
    password_required: boolean;
}

export interface SocketGrantedChainlistProject extends Omit<SocketChainlistProject, 'doer_ids' | 'forms'> {
    form_settings: Record<string, SocketChainlistFormSetting>;
}

export interface SocketTaskAttachment {
    type: 'photo' | 'document';
    name: string;
}

export type SocketChainlistFormData = string | (string | SocketTaskAttachment)[];

export interface SocketChainlistTask {
    id: string;
    step_id: string;
    blueprint_id: string;
    planned_at: string | null;
    resolution: 'COMPLETED' | 'CANCELLED' | null;
    resolved_at: string | null;
    attachments: SocketTaskAttachment[];
    remarks: string | null;
    location: { lat: number; lng: number } | null;
    chosen_doer_id: string | null;
    linked_row_id: string | null;
    link_serial_number: number | null;
    link_form_data: (SocketChainlistFormField & { data: SocketChainlistFormData })[] | null;
}

export interface SocketChainlistBackfillTask extends SocketChainlistTask {
    row_id: string;
    project_id: string;
}

export interface SocketWorkspaceTask {
    id: string;
    step_id: string;
    step_name: string;
    planned_at: string | null;
    duration: number;
    setting_file_upload: 'DISABLED' | 'OPTIONAL' | 'BLOCK_YES' | 'BLOCK_NO' | 'BLOCK_BOTH';
    setting_remarks: boolean;
    setting_record_location: boolean;
    attachments: SocketTaskAttachment[];
    remarks: string | null;
    location: { lat: number; lng: number } | null;
    row_id: string;
    serial_number: number;
    form_data: (SocketChainlistFormField & { data: SocketChainlistFormData })[];
    row_created_at: string;
    project_id: string;
    project_name: string;
    blueprint_id: string;
    blueprint_name: string;
    chosen_doer_id: string | null;
}

export interface SocketChainlistTimelineRow {
    id: string;
    serial_number: number;
    form_data: (SocketChainlistFormField & { data: SocketChainlistFormData })[];
    created_at: string;
    repeating: { name: string; frequency: string } | null;
    points: SocketChainlistTask[];
}

export interface SocketChainlistRepeating {
    id: string;
    blueprint: { id: string; name: string };
    project: { id: string; name: string };
    name: string;
    frequency: 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';
    starts_at: string;
    created_at: string;
}

interface SocketAttendanceRecord {
    id: string;
    employee_id: string;
    device_id: string;
    status: 'IN' | 'OUT';
    checked_at: string;
    created_at: string;
}

export interface SocketEmployeeRecord {
    id: string;
    name: string;
    number: string;
    url: string | null;
}

export interface ServerToClientEvents {
    'employees:pin:modify': (data: { locked_at: string } | PinRemoval) => void;
    'attendance:records:create': (data: { record: SocketAttendanceRecord }) => void;
    'attendance:device:create': (data: { device: AttendanceDevice }) => void;
    'attendance:device:modify': (data: { device: AttendanceDevice }) => void;
    'attendance:device:remove': (data: { id: string }) => void;
    'attendance:device:activity': (data: { devices: DeviceActivityUpdate[] }) => void;
    'attendance:device:vitals': (data: { id: string; vitals: DeviceVitals }) => void;
    'attendance:device:vitals:end': (data: { id: string }) => void;
    'attendance:device:logs': (data: { id: string; lines: string[] }) => void;
    'attendance:device:logs:end': (data: { id: string }) => void;
    'attendance:device:screensavers:create': (data: {
        device_id: string;
        screensaver: AttendanceDeviceScreensaver;
    }) => void;
    'attendance:device:screensavers:modify': (data: {
        device_id: string;
        screensaver: AttendanceDeviceScreensaver;
    }) => void;
    'attendance:device:screensavers:remove': (data: { device_id: string; id: string }) => void;
    'employees:note:modify': (data: { content: string }) => void;
    'employees:create': (data: { employee: SocketEmployee; profile_changed?: boolean }) => void;
    'employees:modify': (data: { employee: SocketEmployee; profile_changed?: boolean }) => void;
    'employees:records:modify': (data: { employee_id: string; records: SocketEmployeeRecord[] }) => void;
    'employees:activity': (data: { employees: EmployeeActivityUpdate[] }) => void;
    'employees:deactivate': (data: { id: string }) => void;
    'employees:reactivate': (data: { id: string }) => void;
    'employees:session:invalidate': (data: Record<string, never>) => void;
    'broadcasts:create': (data: { broadcast: SocketBroadcast }) => void;
    'broadcasts:withdraw': (data: { id: string }) => void;
    'broadcasts:discontinue': (data: { broadcast: SocketBroadcast }) => void;
    'broadcasts:send': (data: { broadcast: SocketBroadcast }) => void;
    'timetables:closure:create': (data: { closure: SocketClosure }) => void;
    'timetables:closure:modify': (data: { closure: SocketClosure }) => void;
    'timetables:closure:withdraw': (data: { id: string }) => void;
    'timetables:leave:create': (data: { leave: SocketLeave }) => void;
    'timetables:leave:modify': (data: { leave: SocketLeave }) => void;
    'timetables:leave:withdraw': (data: { id: string }) => void;
    'timetables:week:modify': (data: { week: SocketWeek }) => void;
    'storage:owned:create': (data: { file: SocketStorageFile; storage?: StorageSummary }) => void;
    'storage:owned:modify': (data: { file: SocketStorageFile }) => void;
    'storage:owned:remove': (data: { id: string; storage?: StorageSummary }) => void;
    'storage:received:create': (data: { file: SocketReceivedStorageFile }) => void;
    'storage:received:modify': (data: { file: SocketReceivedStorageFile }) => void;
    'storage:received:remove': (data: { id: string }) => void;
    'checklists:create': (data: { task: SocketTask }) => void;
    'checklists:complete': (data: { id: string; isSelf?: boolean; completed_at?: string }) => void;
    'checklists:verify': (data: { id: string; completed_at?: string; verified_at?: string }) => void;
    'checklists:postpone': (data: { id: string; planned_at: string; remarks?: string | null }) => void;
    'checklists:remarks': (data: { id: string; remarks: string | null }) => void;
    'checklists:repeating:remarks': (data: { repeating_id: string; remarks: string }) => void;
    'checklists:withdraw': (data: { id: string }) => void;
    'checklists:discontinue': (data: { id: string; optimistic?: boolean }) => void;
    'checklists:revision': (data: { task: SocketTask }) => void;
    'checklists:blueprint:create': (data: { rule: SocketBlueprintRule }) => void;
    'pipelines:blueprint:create': (data: { blueprint: SocketChainlistBlueprint }) => void;
    'pipelines:blueprint:modify': (data: { blueprint: SocketChainlistBlueprint }) => void;
    'pipelines:blueprint:remove': (data: { id: string }) => void;
    'pipelines:step:create': (data: {
        blueprint_id: string;
        step: SocketChainlistStep;
        tasks: SocketChainlistBackfillTask[];
        replacesId?: string;
    }) => void;
    'pipelines:step:modify': (data: { blueprint_id: string; step: SocketChainlistStep }) => void;
    'pipelines:step:remove': (data: { blueprint_id: string; id: string }) => void;
    'pipelines:step:swap': (data: { blueprint_id: string; steps: SocketChainlistStep[] }) => void;
    'pipelines:project:create': (data: { project: SocketChainlistProject }) => void;
    'chainlists:project:create': (data: { project: SocketGrantedChainlistProject }) => void;
    'chainlists:project:modify': (data: { project: SocketGrantedChainlistProject }) => void;
    'chainlists:project:remove': (data: { id: string }) => void;
    'pipelines:project:modify': (data: { project: SocketChainlistProject }) => void;
    'pipelines:project:remove': (data: { id: string; blueprint_id: string; has_projects: boolean }) => void;
    'chainlists:project:access:granted': (data: { project: SocketGrantedChainlistProject }) => void;
    'chainlists:project:access:revoked': (data: { id: string }) => void;
    'forms:change': (
        change:
            | { kind: 'invalidate'; projectId: string; blueprintId: string }
            | { kind: 'schema'; blueprint: SocketChainlistBlueprint },
    ) => void;
    'chainlists:project:form-setting:modify': (data: {
        project_id: string;
        blueprint_id: string;
        setting_internal_form_enabled: boolean;
        setting_external_form_enabled: boolean;
        password_required: boolean;
        serial_number_limit?: number | null;
        date_limit?: string | null;
    }) => void;
    'chainlists:timeline:row:create': (data: {
        project_id: string;
        blueprint_id: string;
        row: SocketChainlistTimelineRow;
    }) => void;
    'chainlists:timeline:row:modify': (data: {
        project_id: string;
        blueprint_id: string;
        row: SocketChainlistTimelineRow;
    }) => void;
    'chainlists:timeline:task:resolve': (data: {
        project_id: string;
        tasks: SocketChainlistTask[];
        optimistic?: boolean;
    }) => void;
    'chainlists:reconcile': (event: OperationReconciliation) => void;
    'chainlists:timeline:row:remove': (data: { id: string; project_id: string; blueprint_id: string }) => void;
    'chainlists:workspace:task:create': (data: { task: SocketWorkspaceTask }) => void;
    'pipelines:repeating:create': (data: { repeating: SocketChainlistRepeating }) => void;
    'pipelines:repeating:modify': (data: { repeating: SocketChainlistRepeating }) => void;
    'pipelines:repeating:discontinue': (data: { id: string }) => void;
    'performance:leaderboard:update': (data: { date: string }) => void;
    'performance:discredit:create': (data: { discredit: SocketDiscredit }) => void;
    'performance:discredit:modify': (data: { discredit: SocketDiscredit }) => void;
    'performance:discredit:withdraw': (data: { id: string; deductee_id: string }) => void;
    'performance:disputes:invalidate': (data: { employee_id: string }) => void;
    'timetables:holiday:modify': (data: {
        holiday: {
            id: string;
            name: string;
            date: string;
            status: 'OPEN' | 'HALF_DAY' | 'CLOSED';
        };
    }) => void;
    'app:socket:reconnected': () => void;
}

const socketOptions = { autoConnect: false, withCredentials: true, path: '/api/v1/ws' };

interface ClientToServerEvents {
    'chainlists:form:watch': (target: { projectId: string; blueprintId: string } | null) => void;
    'employees:lock-undo': (ack?: (recorded: boolean) => void) => void;
    'attendance:device:vitals:watch': (target: { id: string }, ack?: (watching: boolean) => void) => void;
    'attendance:device:vitals:unwatch': (target: { id: string }) => void;
    'attendance:device:logs:watch': (target: { id: string }, ack?: (watching: boolean) => void) => void;
    'attendance:device:logs:unwatch': (target: { id: string }) => void;
    'attendance:device:vitals:volume': (
        target: { id: string; direction: DeviceVolumeDirection },
        ack?: (changed: boolean) => void,
    ) => void;
    'attendance:device:vitals:ringer': (
        target: { id: string; mode: DeviceRingerMode },
        ack?: (changed: boolean) => void,
    ) => void;
}

const rawSocket: Socket<ServerToClientEvents, ClientToServerEvents> = API_ORIGIN
    ? io(API_ORIGIN, socketOptions)
    : io(socketOptions);

type AnyHandler = (...args: never[]) => void;
const localHandlers = new Map<string, Set<AnyHandler>>();

type LooseOn = (event: string, handler: AnyHandler) => typeof rawSocket;
type LooseOff = (event?: string, handler?: AnyHandler) => typeof rawSocket;
const originalOn = rawSocket.on.bind(rawSocket) as unknown as LooseOn;
const originalOff = rawSocket.off.bind(rawSocket) as unknown as LooseOff;

rawSocket.on = ((event: string, handler: AnyHandler) => {
    originalOn(event, handler);
    if (!localHandlers.has(event)) localHandlers.set(event, new Set());
    localHandlers.get(event)!.add(handler);
    return rawSocket;
}) as typeof rawSocket.on;

rawSocket.off = ((event?: string, handler?: AnyHandler) => {
    originalOff(event, handler);
    if (event === undefined) {
        localHandlers.clear();
    } else if (handler === undefined) {
        localHandlers.delete(event);
    } else {
        localHandlers.get(event)?.delete(handler);
    }
    return rawSocket;
}) as typeof rawSocket.off;

function emitLocal<E extends keyof ServerToClientEvents>(event: E, ...args: Parameters<ServerToClientEvents[E]>) {
    const fns = localHandlers.get(event as string);
    fns?.forEach((h) => (h as unknown as (...a: unknown[]) => void)(...(args as unknown[])));
}

const socket = Object.assign(rawSocket, { emitLocal });

export default socket;
export { socket };
