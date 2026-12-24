import { Typography } from '@mui/material';
import { formatStorageBytes } from '@shared/storage-limits';
import { TEXT_PREVIEW_MAX } from './useBlobText';

export function PreviewTruncatedNote() {
    return (
        <Typography variant="caption" component="p" sx={{ m: 0, px: 2, pb: 2, color: 'text.secondary' }}>
            {`Showing the first ${formatStorageBytes(TEXT_PREVIEW_MAX)}. Download the file to see all of it.`}
        </Typography>
    );
}
