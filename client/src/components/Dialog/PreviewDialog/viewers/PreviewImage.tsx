import { useState } from 'react';
import { Box } from '@mui/material';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import { PreviewError } from './PreviewError';

export function PreviewImage({ file }: { file: ResolvedPreviewFile }) {
    const [broken, setBroken] = useState(false);
    if (broken) return <PreviewError file={file} />;

    return (
        <Box
            component="img"
            src={file.src}
            alt={file.label ?? ''}
            onError={() => setBroken(true)}
            {...PROTECTED_IMAGE_PROPS}
            sx={{
                ...PROTECTED_IMAGE_STYLE,
                display: 'block',
                height: '100%',
                width: 'auto',
                flexShrink: 0,
                borderRadius: 1,
                objectFit: 'cover',
                bgcolor: 'action.hover',
            }}
        />
    );
}
