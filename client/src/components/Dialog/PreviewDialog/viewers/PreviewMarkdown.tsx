import { Box } from '@mui/material';
import { MarkdownEditor } from 'components/MarkdownEditor';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { PreviewTruncatedNote } from './PreviewTruncatedNote';
import { useBlobText } from './useBlobText';
import { usePreviewBlob } from './usePreviewBlob';

export function PreviewMarkdown({ file }: { file: ResolvedPreviewFile }) {
    const { blob, error } = usePreviewBlob(file.src);
    const { text, truncated } = useBlobText(blob);
    if (error) return <PreviewError file={file} />;
    if (text === null) return <PreviewLoading />;

    return (
        <Box sx={PREVIEW_SCROLL_SX}>
            <Box sx={{ p: 2 }}>
                <MarkdownEditor content={text} readOnly sx={{ p: 0 }} />
            </Box>
            {truncated && <PreviewTruncatedNote />}
        </Box>
    );
}
