import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { neutralizeLinks, PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { usePreviewBlob } from './usePreviewBlob';

export function PreviewRtf({ file }: { file: ResolvedPreviewFile }) {
    const { blob, error } = usePreviewBlob(file.src);
    const containerRef = useRef<HTMLDivElement>(null);
    const [broken, setBroken] = useState(false);

    useEffect(() => {
        const container = containerRef.current;
        if (!blob || !container) return;
        let cancelled = false;
        Promise.all([import('rtf.js'), blob.arrayBuffer()])
            .then(([{ RTFJS }, buffer]) => {
                RTFJS.loggingEnabled(false);
                return new RTFJS.Document(buffer, {}).render();
            })
            .then((elements) => {
                if (cancelled) return;
                container.replaceChildren(...elements);
                neutralizeLinks(container);
            })
            .catch(() => {
                if (!cancelled) setBroken(true);
            });
        return () => {
            cancelled = true;
            container.replaceChildren();
        };
    }, [blob]);

    if (error || broken) return <PreviewError file={file} />;

    return (
        <Box sx={{ ...PREVIEW_SCROLL_SX, bgcolor: 'common.white', color: 'common.black' }}>
            <Box ref={containerRef} sx={{ p: 3, userSelect: 'text' }} />
        </Box>
    );
}
