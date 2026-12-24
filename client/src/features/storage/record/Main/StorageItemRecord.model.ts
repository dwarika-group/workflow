import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import RenameIcon from '@mui/icons-material/DriveFileRenameOutlineTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import ShareIcon from '@mui/icons-material/ShareTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';

export const STORAGE_ITEM_GRID_MIN = 385;

export const PREVIEW_ITEM = { id: 'preview', label: 'Preview', icon: PreviewIcon };
export const RENAME_ITEM = { id: 'rename', label: 'Rename', icon: RenameIcon };
export const DOWNLOAD_ITEM = { id: 'download', label: 'Download', icon: DownloadIcon };
export const SHARE_ITEM = { id: 'share', label: 'Share', icon: ShareIcon };
export const REMOVE_ITEM = { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const };
