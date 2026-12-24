import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { neutralizeLinks, PREVIEW_FRAME_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { usePreviewBlob } from './usePreviewBlob';
import { useFitScale } from './useFitScale';
import type { PagedViewerProps } from './pagedViewer.types';

const SLIDE_WIDTH = 960;
const SLIDE_HEIGHT = 540;

type Previewer = Awaited<ReturnType<typeof import('pptx-preview').init>>;

export function PreviewSlides({ file, page, onPages }: PagedViewerProps) {
    const { blob, error } = usePreviewBlob(file.src);
    const frameRef = useRef<HTMLDivElement>(null);
    const stageRef = useRef<HTMLDivElement>(null);
    const previewerRef = useRef<Previewer | null>(null);
    const onPagesRef = useRef(onPages);
    onPagesRef.current = onPages;
    const [ready, setReady] = useState(false);
    const [broken, setBroken] = useState(false);
    const scale = useFitScale(frameRef, SLIDE_WIDTH, SLIDE_HEIGHT);

    useEffect(() => {
        const stage = stageRef.current;
        if (!blob || !stage) return;
        let cancelled = false;
        Promise.all([import('pptx-preview'), blob.arrayBuffer()])
            .then(async ([{ init }, buffer]) => {
                const previewer = init(stage, { width: SLIDE_WIDTH, height: SLIDE_HEIGHT, mode: 'slide' });
                await previewer.load(buffer);
                if (cancelled) return;
                previewerRef.current = previewer;
                onPagesRef.current(previewer.slideCount);
                setReady(true);
            })
            .catch(() => {
                if (!cancelled) setBroken(true);
            });
        return () => {
            cancelled = true;
            previewerRef.current = null;
            stage.replaceChildren();
        };
    }, [blob]);

    useEffect(() => {
        const previewer = previewerRef.current;
        const stage = stageRef.current;
        if (!ready || !previewer || !stage) return;
        try {
            previewer.renderSingleSlide(Math.min(Math.max(page - 1, 0), previewer.slideCount - 1));
            neutralizeLinks(stage);
        } catch {
            setBroken(true);
        }
    }, [ready, page]);

    if (error || broken) return <PreviewError file={file} />;

    return (
        <Box
            ref={frameRef}
            sx={{ ...PREVIEW_FRAME_SX, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
            {!ready && <PreviewLoading />}
            <Box
                ref={stageRef}
                sx={{
                    zoom: scale,
                    width: SLIDE_WIDTH,
                    height: SLIDE_HEIGHT,
                    flexShrink: 0,
                    boxShadow: ready ? 3 : 0,
                    bgcolor: 'common.white',
                    overflow: 'hidden',
                    display: ready ? 'block' : 'none',
                }}
            />
        </Box>
    );
}
