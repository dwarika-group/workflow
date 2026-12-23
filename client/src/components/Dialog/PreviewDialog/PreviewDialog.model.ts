import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import type { OptionMenuItem } from 'components';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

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
