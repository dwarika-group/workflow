export type ChainlistFileType = 'photo' | 'document';

export interface ChainlistFile {
    type: ChainlistFileType;
    name: string;
}

const CHAINLIST_FILE_NAME = /^\d{26}\.(webp|pdf)$/;
const CHAINLIST_FILE_PATH =
    /^\/api\/v1\/chainlists\/projects\/[^/]+\/blueprints\/[^/]+\/(?:steps\/[^/]+\/)?types\/(?:photo|document)\/files\/\d{26}\.(?:webp|pdf)\/show$/;

export const isChainlistFile = (value: unknown): value is ChainlistFile =>
    typeof value === 'object' &&
    value !== null &&
    ((value as ChainlistFile).type === 'photo' || (value as ChainlistFile).type === 'document') &&
    typeof (value as ChainlistFile).name === 'string' &&
    CHAINLIST_FILE_NAME.test((value as ChainlistFile).name);

const EMPLOYEE_FILE_PATH =
    /^\/api\/v1\/employees\/[^/]+\/types\/(?:avatar|photo|document)\/files\/(\d{26}\.(?:webp|pdf))\/show$/;

export const isEmployeeFilePath = (path: string): boolean => EMPLOYEE_FILE_PATH.test(path);

export const employeeFileName = (url: string | null | undefined): string | null =>
    (url && EMPLOYEE_FILE_PATH.exec(url)?.[1]) || null;

export const isChainlistFilePath = (path: string): boolean => CHAINLIST_FILE_PATH.test(path);

const DEVICE_SCREENSAVER_PATH = /^\/api\/v1\/attendance\/devices\/[^/]+\/screensavers\/\d{26}\.mp4\/show$/;

export const isDeviceScreensaverPath = (path: string): boolean => DEVICE_SCREENSAVER_PATH.test(path);

export const deviceScreensaverUrl = (deviceId: string, filename: string): string =>
    `/api/v1/attendance/devices/${encodeURIComponent(deviceId)}/screensavers/${encodeURIComponent(filename)}/show`;

export const storageFileUrl = (fileId: string): string =>
    `/api/v1/storage/${encodeURIComponent(fileId)}/show?download=1`;

const segment = (id: string) => encodeURIComponent(id);

export function blueprintFileUrl(projectId: string, blueprintId: string, file: ChainlistFile): string {
    return `/api/v1/chainlists/projects/${segment(projectId)}/blueprints/${segment(blueprintId)}/types/${file.type}/files/${file.name}/show`;
}

export function stepFileUrl(projectId: string, blueprintId: string, stepId: string, file: ChainlistFile): string {
    return `/api/v1/chainlists/projects/${segment(projectId)}/blueprints/${segment(blueprintId)}/steps/${segment(stepId)}/types/${file.type}/files/${file.name}/show`;
}

export function chainlistFileUrl(
    location: { projectId: string; blueprintId: string; stepId?: string | null },
    file: ChainlistFile | string,
): string {
    if (typeof file === 'string') return file;
    return location.stepId
        ? stepFileUrl(location.projectId, location.blueprintId, location.stepId, file)
        : blueprintFileUrl(location.projectId, location.blueprintId, file);
}

const employeeFileUrl =
    (type: 'avatar' | 'photo' | 'document') =>
    (employeeId: string, name: string | null | undefined): string | undefined =>
        name ? `/api/v1/employees/${segment(employeeId)}/types/${type}/files/${name}/show` : undefined;

export const employeeAvatarUrl = employeeFileUrl('avatar');
export const employeePhotoUrl = employeeFileUrl('photo');
export const employeeRecordUrl = employeeFileUrl('document');
