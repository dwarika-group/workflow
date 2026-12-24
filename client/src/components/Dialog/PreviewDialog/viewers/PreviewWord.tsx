import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { neutralizeLinks, PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { usePreviewBlob } from './usePreviewBlob';
import { useFitScale } from './useFitScale';
import type { PagedViewerProps } from './pagedViewer.types';

const PAGE_CLASS = 'preview-docx';

export function PreviewWord({ file, page, onPages }: PagedViewerProps) {
    const { blob, error } = usePreviewBlob(file.src);
    const frameRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const styleRef = useRef<HTMLDivElement>(null);
    const onPagesRef = useRef(onPages);
    onPagesRef.current = onPages;
    const [pageWidth, setPageWidth] = useState(0);
    const [broken, setBroken] = useState(false);
    const scale = useFitScale(frameRef, pageWidth);

    useEffect(() => {
        const body = bodyRef.current;
        const styles = styleRef.current;
        if (!blob || !body || !styles) return;
        let cancelled = false;
        import('docx-preview')
            .then(({ renderAsync }) =>
                renderAsync(blob, body, styles, {
                    className: PAGE_CLASS,
                    inWrapper: false,
                    breakPages: true,
                    renderComments: false,
                    renderChanges: false,
                    useBase64URL: true,
                }),
            )
            .then(() => {
                if (cancelled) return;
                neutralizeLinks(body);
                const pages = body.querySelectorAll<HTMLElement>(`section.${PAGE_CLASS}`);
                onPagesRef.current(pages.length);
                setPageWidth(pages[0]?.offsetWidth ?? 0);
            })
            .catch(() => {
                if (!cancelled) setBroken(true);
            });
        return () => {
            cancelled = true;
            body.replaceChildren();
            styles.replaceChildren();
        };
    }, [blob]);

    useEffect(() => {
        bodyRef.current?.querySelectorAll<HTMLElement>(`section.${PAGE_CLASS}`).forEach((section, index) => {
            section.style.display = index === page - 1 ? '' : 'none';
        });
    }, [page, pageWidth]);

    if (error || broken) return <PreviewError file={file} />;

    return (
        <Box ref={frameRef} sx={PREVIEW_SCROLL_SX}>
            {!pageWidth && <PreviewLoading />}
            <Box ref={styleRef} sx={{ display: 'none' }} />
            <Box
                ref={bodyRef}
                sx={{
                    zoom: scale,
                    py: 2,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    userSelect: 'text',
                    [`& section.${PAGE_CLASS}`]: { boxShadow: 3, mx: 'auto', bgcolor: 'common.white' },
                }}
            />
        </Box>
    );
}
