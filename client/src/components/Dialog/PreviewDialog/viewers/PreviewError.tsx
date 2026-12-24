import { Box, Typography } from '@mui/material';
import BrokenFileIcon from '@mui/icons-material/BrokenImageTwoTone';
import { previewErrorText } from 'providers/PreviewProvider/previewKinds';
import type { PreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

export function PreviewError({ file }: { file: PreviewFile }) {
    return (
        <Box
            sx={{
                height: '100%',
                width: '100%',
                flexShrink: 0,
                borderRadius: 1,
                bgcolor: 'action.hover',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
                color: 'text.secondary',
                px: 2,
                textAlign: 'center',
            }}
        >
            <BrokenFileIcon sx={{ fontSize: 40 }} />
            <Typography variant="body2">{previewErrorText(file)}</Typography>
        </Box>
    );
}
