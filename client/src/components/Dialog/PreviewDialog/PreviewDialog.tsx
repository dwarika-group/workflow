import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import DownloadIcon from '@mui/icons-material/DownloadTwoTone';
import PrintIcon from '@mui/icons-material/PrintTwoTone';
import ZoomInIcon from '@mui/icons-material/AddTwoTone';
import ZoomOutIcon from '@mui/icons-material/RemoveTwoTone';
import RecenterIcon from '@mui/icons-material/MyLocationTwoTone';
import PrevPageIcon from '@mui/icons-material/ChevronLeftTwoTone';
import NextPageIcon from '@mui/icons-material/ChevronRightTwoTone';
import BrokenFileIcon from '@mui/icons-material/BrokenImageTwoTone';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { TooltipButton } from 'components';
import { ContentDialog } from 'components/Dialog/ContentDialog';
import { ConfirmDialog } from 'components/Dialog/ConfirmDialog';
import { isPdfFile, isLocationFile } from 'providers/PreviewProvider/PreviewProvider.model';
import type { ResolvedPreviewFile, PreviewLocation } from 'providers/PreviewProvider/PreviewProvider.types';
import { PDF_TARGET_HEIGHT, MAP_ZOOM, printFile } from './PreviewDialog.model';
import { usePreviewDialogViewModel } from './PreviewDialog.viewmodel';
import type { PreviewDialogProps } from './PreviewDialog.types';
import { APP_SPACING } from 'config/theme';

function PreviewError({ file }: { file: ResolvedPreviewFile }) {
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
            <Typography variant="body2">{`Could not load ${isPdfFile(file) ? 'document' : 'photo'}`}</Typography>
        </Box>
    );
}

function PreviewImage({ file }: { file: ResolvedPreviewFile }) {
    const [broken, setBroken] = useState(false);
    if (broken) return <PreviewError file={file} />;

    return (
        <Box
            component="img"
            src={file.src}
            alt={file.label ?? ''}
            onError={() => setBroken(true)}
            sx={{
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

function PdfPageCanvas({ pdf, pageNumber }: { pdf: PDFDocumentProxy; pageNumber: number }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        let cancelled = false;
        let renderTask: ReturnType<import('pdfjs-dist').PDFPageProxy['render']> | null = null;

        pdf.getPage(pageNumber).then((page) => {
            if (cancelled) return;
            const canvas = canvasRef.current;
            if (!canvas) return;
            const unscaled = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: PDF_TARGET_HEIGHT / unscaled.height });
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            renderTask = page.render({ canvas, viewport });
            renderTask.promise.catch(() => {});
        });

        return () => {
            cancelled = true;
            renderTask?.cancel();
        };
    }, [pdf, pageNumber]);

    return <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: 'auto' }} />;
}

function PreviewPdf({ file, pageNumber }: { file: ResolvedPreviewFile; pageNumber: number }) {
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

function OverlayIcon({ children }: { children: ReactNode }) {
    return (
        <Box
            component="span"
            sx={{
                width: 56,
                height: 56,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid',
                borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
                borderRadius: 1,
                bgcolor: 'searchBar.background',
                '&:hover': { borderColor: 'text.primary' },
            }}
        >
            {children}
        </Box>
    );
}

function PreviewMap({ location }: { location: PreviewLocation }) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<L.Map | null>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const map = L.map(container, {
            zoomControl: false,
            scrollWheelZoom: false,
            dragging: false,
            touchZoom: false,
            doubleClickZoom: false,
            boxZoom: false,
            keyboard: false,
        }).setView([location.lat, location.lng], MAP_ZOOM);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
        }).addTo(map);
        L.marker([location.lat, location.lng]).addTo(map);
        mapRef.current = map;

        L.DomEvent.off(container, 'wheel', L.DomEvent.stopPropagation);

        return () => {
            map.remove();
            mapRef.current = null;
        };
    }, [location.lat, location.lng]);

    return (
        <Box
            sx={{
                position: 'relative',
                height: '100%',
                width: '100%',
                flexShrink: 0,
                borderRadius: 1,
                overflow: 'hidden',
                bgcolor: 'action.hover',
                isolation: 'isolate',
            }}
        >
            <Box
                ref={containerRef}
                sx={{
                    height: '100%',
                    width: '100%',
                    position: 'relative',
                    zIndex: 0,
                    '&.leaflet-container, & .leaflet-grab, & .leaflet-interactive': { cursor: 'default' },
                }}
            />
            <Box
                sx={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    display: 'flex',
                    gap: 1,
                    zIndex: 1200,
                }}
            >
                <OverlayIcon>
                    <TooltipButton label="Zoom in" aria-label="zoom in" onClick={() => mapRef.current?.zoomIn()}>
                        <ZoomInIcon />
                    </TooltipButton>
                </OverlayIcon>
                <OverlayIcon>
                    <TooltipButton label="Zoom out" aria-label="zoom out" onClick={() => mapRef.current?.zoomOut()}>
                        <ZoomOutIcon />
                    </TooltipButton>
                </OverlayIcon>
                <OverlayIcon>
                    <TooltipButton
                        label="Recenter"
                        aria-label="recenter map"
                        onClick={() => mapRef.current?.setView([location.lat, location.lng], MAP_ZOOM)}
                    >
                        <RecenterIcon />
                    </TooltipButton>
                </OverlayIcon>
            </Box>
        </Box>
    );
}

export default function PreviewDialog({
    isOpen,
    files,
    onRemove,
    removeDisabled,
    confirmTarget,
    onClose,
    onWheel,
    onRequestRemove,
    onCancelRemove,
    onConfirmRemove,
    onDownload,
}: PreviewDialogProps) {
    const { pageFor, setPageFor } = usePreviewDialogViewModel();

    return (
        <>
            <ContentDialog isOpen={isOpen} title="Preview" onCancel={onClose} fullHeight>
                <Box
                    onWheel={onWheel}
                    sx={{
                        display: 'flex',
                        gap: APP_SPACING,
                        flex: 1,
                        minHeight: 0,
                        overflowX: 'auto',
                        overflowY: 'hidden',
                    }}
                >
                    {files.map((file, index) => {
                        const fileKey = file.url ?? file.src ?? String(index);
                        return (
                            <Box
                                key={fileKey}
                                sx={{
                                    position: 'relative',
                                    height: '100%',
                                    flexShrink: 0,
                                    width: isLocationFile(file) || file.error || isPdfFile(file) ? '100%' : undefined,
                                }}
                            >
                                {isLocationFile(file) ? (
                                    <PreviewMap location={file.location!} />
                                ) : file.error ? (
                                    <PreviewError file={file} />
                                ) : isPdfFile(file) ? (
                                    <PreviewPdf file={file} pageNumber={pageFor(fileKey)} />
                                ) : (
                                    <PreviewImage file={file} />
                                )}
                                {!isLocationFile(file) && (
                                    <Box
                                        sx={{
                                            position: 'absolute',
                                            top: 8,
                                            right: 8,
                                            display: 'flex',
                                            gap: 1,
                                            zIndex: 10,
                                        }}
                                    >
                                        {isPdfFile(file) && file.pdf && file.pdf.numPages > 1 && (
                                            <>
                                                <OverlayIcon>
                                                    <TooltipButton
                                                        label="Previous"
                                                        aria-label="previous"
                                                        disabled={pageFor(fileKey) <= 1}
                                                        onClick={() => setPageFor(fileKey, pageFor(fileKey) - 1)}
                                                    >
                                                        <PrevPageIcon />
                                                    </TooltipButton>
                                                </OverlayIcon>
                                                <OverlayIcon>
                                                    <TooltipButton
                                                        label="Next"
                                                        aria-label="next"
                                                        disabled={pageFor(fileKey) >= file.pdf.numPages}
                                                        onClick={() => setPageFor(fileKey, pageFor(fileKey) + 1)}
                                                    >
                                                        <NextPageIcon />
                                                    </TooltipButton>
                                                </OverlayIcon>
                                            </>
                                        )}
                                        {!file.error && (
                                            <OverlayIcon>
                                                <TooltipButton
                                                    label="Download"
                                                    aria-label="download file"
                                                    onClick={() => onDownload(file)}
                                                >
                                                    <DownloadIcon />
                                                </TooltipButton>
                                            </OverlayIcon>
                                        )}
                                        {!file.error && (
                                            <OverlayIcon>
                                                <TooltipButton
                                                    label="Print"
                                                    aria-label="print file"
                                                    onClick={() => printFile(file)}
                                                >
                                                    <PrintIcon />
                                                </TooltipButton>
                                            </OverlayIcon>
                                        )}
                                        {onRemove && (
                                            <OverlayIcon>
                                                <TooltipButton
                                                    label="Remove"
                                                    aria-label="remove file"
                                                    color="error"
                                                    disabled={removeDisabled}
                                                    onClick={() => onRequestRemove(index)}
                                                >
                                                    <DeleteIcon />
                                                </TooltipButton>
                                            </OverlayIcon>
                                        )}
                                    </Box>
                                )}
                            </Box>
                        );
                    })}
                </Box>
            </ContentDialog>
            <ConfirmDialog
                isOpen={confirmTarget !== null}
                description="Do you really want to remove this file?"
                onCancel={onCancelRemove}
                onConfirm={onConfirmRemove}
            />
        </>
    );
}
