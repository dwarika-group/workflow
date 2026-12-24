import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import type { OptionMenuItem } from 'components';
import { isLocationFile, previewKind } from 'providers/PreviewProvider/previewKinds';
import type { PreviewKind, ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

export const PDF_TARGET_HEIGHT = 720;
export const MAP_ZOOM = 16;

export const PAGE_ARROW_SX = { position: 'absolute', top: '50%', transform: 'translateY(-50%)', zIndex: 10 } as const;

export const PLAY_BUTTON_SX = {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    zIndex: 10,
} as const;

export const PAGE_COUNTER_SX = {
    position: 'absolute',
    bottom: 8,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 10,
    maxWidth: 'calc(100% - 112px)',
} as const;

const PAGED_KINDS: ReadonlySet<PreviewKind> = new Set(['document', 'word', 'sheet', 'slides']);

const NATURAL_WIDTH_KINDS: ReadonlySet<PreviewKind> = new Set(['photo', 'video']);

export const isPagedFile = (file: ResolvedPreviewFile): boolean => PAGED_KINDS.has(previewKind(file));

export const fillsPreviewWidth = (file: ResolvedPreviewFile): boolean =>
    isLocationFile(file) || !!file.error || !NATURAL_WIDTH_KINDS.has(previewKind(file));

export const pageCounterText = (page: number, count: number, label?: string): string =>
    label ? `${label} · ${page} / ${count}` : `${page} / ${count}`;

const DOWNLOAD_ITEM: OptionMenuItem = { id: 'download', label: 'Download', icon: DownloadIcon };
const REMOVE_ITEM: OptionMenuItem = { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' };

export const previewFileKey = (file: ResolvedPreviewFile, index: number): string =>
    file.url ?? file.src ?? String(index);

export const previewMenuItems = (
    file: ResolvedPreviewFile,
    canRemove: boolean,
    removeDisabled: boolean,
): OptionMenuItem[] => [
    ...(file.error ? [] : [DOWNLOAD_ITEM]),
    ...(canRemove ? [{ ...REMOVE_ITEM, disabled: removeDisabled }] : []),
];
