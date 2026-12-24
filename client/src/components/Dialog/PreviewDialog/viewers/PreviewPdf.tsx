import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { PDF_TARGET_HEIGHT } from '../PreviewDialog.model';

function PdfPageCanvas({ pdf, pageNumber }: { pdf: PDFDocumentProxy; pageNumber: number }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        let cancelled = false;
        let renderTask: ReturnType<import('pdfjs-dist').PDFPageProxy['render']> | null = null;

        pdf.getPage(pageNumber)
            .then((page) => {
                if (cancelled) return;
                const canvas = canvasRef.current;
                if (!canvas) return;
                const unscaled = page.getViewport({ scale: 1 });
                const viewport = page.getViewport({ scale: PDF_TARGET_HEIGHT / unscaled.height });
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                renderTask = page.render({ canvas, viewport });
                renderTask.promise.catch(() => {});
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            renderTask?.cancel();
        };
    }, [pdf, pageNumber]);

    return <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: 'auto' }} />;
}

export function PreviewPdf({ file, pageNumber }: { file: ResolvedPreviewFile; pageNumber: number }) {
    if (!file.pdf) return null;

    return (
        <Box
            sx={{
                height: '100%',
                width: '100%',
                flexShrink: 0,
                borderRadius: 1,
                overflow: 'hidden',
                bgcolor: 'action.hover',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}
        >
            <PdfPageCanvas pdf={file.pdf} pageNumber={pageNumber} />
        </Box>
    );
}
