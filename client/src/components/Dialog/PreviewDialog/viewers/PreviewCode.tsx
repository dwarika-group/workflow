import { Box } from '@mui/material';
import { useMemo } from 'react';
import { codeLanguageOf } from 'providers/PreviewProvider/previewKinds';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { SYNTAX_COLORS_SX } from 'utils/syntaxHighlight';
import { CodeBlock } from './CodeBlock';
import { highlightCode } from './codeHighlight';
import { PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { PreviewTruncatedNote } from './PreviewTruncatedNote';
import { useBlobText } from './useBlobText';
import { useHighlighter } from './useHighlighter';
import { usePreviewBlob } from './usePreviewBlob';

export function PreviewCode({ file }: { file: ResolvedPreviewFile }) {
    const { blob, error } = usePreviewBlob(file.src);
    const { text, truncated } = useBlobText(blob);
    const lowlight = useHighlighter();
    const language = codeLanguageOf(file.label ?? file.url ?? '');
    const highlighted = useMemo(
        () => (text !== null && lowlight ? highlightCode(lowlight, text, language) : text),
        [lowlight, text, language],
    );
    if (error) return <PreviewError file={file} />;
    if (text === null) return <PreviewLoading />;

    return (
        <Box sx={PREVIEW_SCROLL_SX}>
            <Box sx={{ p: 2, ...SYNTAX_COLORS_SX }}>
                <CodeBlock>{highlighted}</CodeBlock>
            </Box>
            {truncated && <PreviewTruncatedNote />}
        </Box>
    );
}
