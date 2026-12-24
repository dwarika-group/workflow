import { Box, CircularProgress } from '@mui/material';
import { PREVIEW_FRAME_SX } from './previewFrame';

export function PreviewLoading() {
    return (
        <Box sx={{ ...PREVIEW_FRAME_SX, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CircularProgress size={32} />
        </Box>
    );
}
