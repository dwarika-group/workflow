import { Box } from '@mui/material';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { PreviewTruncatedNote } from './PreviewTruncatedNote';
import { useBlobText } from './useBlobText';
import { usePreviewBlob } from './usePreviewBlob';

export function PreviewText({ file }: { file: ResolvedPreviewFile }) {
    const { blob, error } = usePreviewBlob(file.src);
    const { text, truncated } = useBlobText(blob);
    if (error) return <PreviewError file={file} />;
    if (text === null) return <PreviewLoading />;

    return (
        <Box sx={PREVIEW_SCROLL_SX}>
            <Box
                component="pre"
                sx={{
                    m: 0,
                    p: 2,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: '0.8125rem',
                    lineHeight: 1.6,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    userSelect: 'text',
                }}
            >
                {text}
            </Box>
            {truncated && <PreviewTruncatedNote />}
        </Box>
    );
}
