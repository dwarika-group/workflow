import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import RenameIcon from '@mui/icons-material/DriveFileRenameOutlineTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import ShareIcon from '@mui/icons-material/ShareTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import MarkerIcon from '@mui/icons-material/PaletteTwoTone';
import type { OptionMenuItem } from 'components';
import { STEP_COLOR_PICKER_OPTIONS, fromPickerColor } from 'utils/stepColors';

export const STORAGE_ITEM_GRID_MIN = 385;

export const PREVIEW_ITEM = { id: 'preview', label: 'Preview', icon: PreviewIcon };
export const RENAME_ITEM = { id: 'rename', label: 'Rename', icon: RenameIcon };
export const DOWNLOAD_ITEM = { id: 'download', label: 'Download', icon: DownloadIcon };
export const SHARE_ITEM = { id: 'share', label: 'Share', icon: ShareIcon };
export const MARKER_ITEM = { id: 'marker', label: 'Marker', icon: MarkerIcon };
export const MARKER_ITEM_PREFIX = 'marker:';

export const markerItems = (color: string | null | undefined): OptionMenuItem[] =>
    STEP_COLOR_PICKER_OPTIONS.map(({ value, label }) => ({
        id: `${MARKER_ITEM_PREFIX}${value}`,
        label,
        swatch: fromPickerColor(value) ?? 'primary.main',
        selected: (color ?? null) === fromPickerColor(value),
    }));

export const markerColorOf = (itemId: string): string | null | undefined =>
    itemId.startsWith(MARKER_ITEM_PREFIX) ? fromPickerColor(itemId.slice(MARKER_ITEM_PREFIX.length)) : undefined;

export const REMOVE_ITEM = { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const };
