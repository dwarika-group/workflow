import { Box, Typography } from '@mui/material';
import { useMemo } from 'react';
import { MarkdownEditor } from 'components/MarkdownEditor';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { SYNTAX_COLORS_SX } from 'utils/syntaxHighlight';
import { CODE_FONT, CodeBlock } from './CodeBlock';
import { highlightCode } from './codeHighlight';
import { NOTEBOOK_PREVIEW_MAX, parseNotebook } from './notebookCells';
import type { NotebookOutput } from './notebookCells';
import { PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { useBlobText } from './useBlobText';
import { useHighlighter } from './useHighlighter';
import { usePreviewBlob } from './usePreviewBlob';

const PROMPT_SX = { fontFamily: CODE_FONT, fontSize: '0.75rem', color: 'text.secondary', mb: 0.5 } as const;

function NotebookOutputView({ output }: { output: NotebookOutput }) {
    if (output.kind === 'image')
        return <Box component="img" src={output.src} alt="" sx={{ display: 'block', maxWidth: '100%', mt: 1 }} />;
    if (output.kind === 'markdown') return <MarkdownEditor content={output.text} readOnly sx={{ p: 0, mt: 1 }} />;
    return (
        <Box
            component="pre"
            sx={{
                m: 0,
                mt: 1,
                fontFamily: CODE_FONT,
                fontSize: '0.8125rem',
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                userSelect: 'text',
                color: output.error ? 'error.main' : 'text.primary',
            }}
        >
            {output.text}
        </Box>
    );
}

export function PreviewNotebook({ file }: { file: ResolvedPreviewFile }) {
    const { blob, error } = usePreviewBlob(file.src);
    const { text, truncated } = useBlobText(blob, NOTEBOOK_PREVIEW_MAX);
    const lowlight = useHighlighter();
    const notebook = useMemo(() => (text === null || truncated ? null : parseNotebook(text)), [text, truncated]);
    if (error || (text !== null && !notebook)) return <PreviewError file={file} />;
    if (!notebook) return <PreviewLoading />;

    return (
        <Box sx={PREVIEW_SCROLL_SX}>
            <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 2, ...SYNTAX_COLORS_SX }}>
                {notebook.cells.length === 0 && (
                    <Typography variant="body2" color="text.secondary">
                        This notebook has no cells.
                    </Typography>
                )}
                {notebook.cells.map((cell, index) => {
                    if (cell.kind === 'markdown')
                        return <MarkdownEditor key={index} content={cell.source} readOnly sx={{ p: 0 }} />;
                    if (cell.kind === 'raw') return <CodeBlock key={index}>{cell.source}</CodeBlock>;
                    return (
                        <Box key={index}>
                            <Typography component="div" sx={PROMPT_SX}>{`In [${cell.count ?? ' '}]:`}</Typography>
                            <CodeBlock>
                                {lowlight ? highlightCode(lowlight, cell.source, notebook.language) : cell.source}
                            </CodeBlock>
                            {cell.outputs.map((output, outputIndex) => (
                                <NotebookOutputView key={outputIndex} output={output} />
                            ))}
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
}
