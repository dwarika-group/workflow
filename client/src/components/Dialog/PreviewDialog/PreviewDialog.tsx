import { useEffect, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import ZoomInIcon from '@mui/icons-material/AddTwoTone';
import ZoomOutIcon from '@mui/icons-material/RemoveTwoTone';
import RecenterIcon from '@mui/icons-material/MyLocationTwoTone';
import PrevPageIcon from '@mui/icons-material/ChevronLeftTwoTone';
import NextPageIcon from '@mui/icons-material/ChevronRightTwoTone';
import BrokenFileIcon from '@mui/icons-material/BrokenImageTwoTone';
import PlayIcon from '@mui/icons-material/PlayArrowTwoTone';
import PauseIcon from '@mui/icons-material/PauseTwoTone';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OptionMenu, TooltipButton, OverlayIcon } from 'components';
import { ContentDialog } from 'components/Dialog/ContentDialog';
import { ConfirmDialog } from 'components/Dialog/ConfirmDialog';
import { isPdfFile, isLocationFile, isVideoFile } from 'providers/PreviewProvider/PreviewProvider.model';
import type { ResolvedPreviewFile, PreviewLocation } from 'providers/PreviewProvider/PreviewProvider.types';
import { PDF_TARGET_HEIGHT, MAP_ZOOM, PAGE_ARROW_SX, PLAY_BUTTON_SX, previewFileKey } from './PreviewDialog.model';
import { usePreviewDialogViewModel } from './PreviewDialog.viewmodel';
import type { PreviewDialogProps } from './PreviewDialog.types';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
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
            <Typography variant="body2">{`Could not load ${isPdfFile(file) ? 'document' : isVideoFile(file) ? 'video' : 'photo'}`}</Typography>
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

function PreviewVideo({ file }: { file: ResolvedPreviewFile }) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [broken, setBroken] = useState(false);
    const [playing, setPlaying] = useState(false);
    if (broken) return <PreviewError file={file} />;

    const toggle = () => {
        const video = videoRef.current;
        if (!video) return;
        if (video.paused || video.ended) void video.play().catch(() => setPlaying(false));
        else video.pause();
    };

    return (
        <Box
            sx={{
                position: 'relative',
                height: '100%',
                '&:hover .preview-play, &:focus-within .preview-play': { opacity: 1 },
            }}
        >
            <Box
                component="video"
                ref={videoRef}
                src={file.src}
                playsInline
                disablePictureInPicture
                disableRemotePlayback
                controlsList="nodownload noplaybackrate noremoteplayback"
                preload="metadata"
                onClick={toggle}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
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
                    cursor: 'pointer',
                }}
            />
            <Box
                className="preview-play"
                sx={(theme) => ({
                    ...PLAY_BUTTON_SX,
                    opacity: playing ? 0 : 1,
                    transition: theme.transitions.create('opacity'),
                })}
            >
                <OverlayIcon>
                    <TooltipButton
                        label={playing ? 'Pause' : 'Play'}
                        aria-label={playing ? 'pause' : 'play'}
                        onClick={toggle}
                    >
                        {playing ? <PauseIcon /> : <PlayIcon />}
                    </TooltipButton>
                </OverlayIcon>
            </Box>
        </Box>
    );
}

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
    canRemove,
    removeDisabled,
    confirmTarget,
    onClose,
    onWheel,
    onRequestRemove,
    onCancelRemove,
    onConfirmRemove,
    onDownload,
}: PreviewDialogProps) {
    const { pageFor, setPageFor, menuItemsFor, openMenu, menuAnchor, menuItems, setMenuAnchor, handleMenuClick } =
        usePreviewDialogViewModel({ files, canRemove, removeDisabled, onDownload, onRequestRemove });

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
                        const fileKey = previewFileKey(file, index);
                        const pageCount = isPdfFile(file) ? (file.pdf?.numPages ?? 0) : 0;
                        const hasMenu = !isLocationFile(file) && menuItemsFor(file).length > 0;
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
                                ) : isVideoFile(file) ? (
                                    <PreviewVideo file={file} />
                                ) : (
                                    <PreviewImage file={file} />
                                )}
                                {pageCount > 1 && (
                                    <>
                                        <Box sx={{ ...PAGE_ARROW_SX, left: 8 }}>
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
                                        </Box>
                                        <Box sx={{ ...PAGE_ARROW_SX, right: 8 }}>
                                            <OverlayIcon>
                                                <TooltipButton
                                                    label="Next"
                                                    aria-label="next"
                                                    disabled={pageFor(fileKey) >= pageCount}
                                                    onClick={() => setPageFor(fileKey, pageFor(fileKey) + 1)}
                                                >
                                                    <NextPageIcon />
                                                </TooltipButton>
                                            </OverlayIcon>
                                        </Box>
                                    </>
                                )}
                                {hasMenu && (
                                    <Box sx={{ position: 'absolute', top: 8, right: 8, zIndex: 10 }}>
                                        <OverlayIcon>
                                            <TooltipButton
                                                label="Options"
                                                aria-label="file options"
                                                onClick={(e) => openMenu(fileKey, e.currentTarget)}
                                            >
                                                <MoreVertIcon />
                                            </TooltipButton>
                                        </OverlayIcon>
                                    </Box>
                                )}
                            </Box>
                        );
                    })}
                </Box>
            </ContentDialog>
            <OptionMenu anchor={menuAnchor} setAnchor={setMenuAnchor} items={menuItems} onClick={handleMenuClick} />
            <ConfirmDialog
                isOpen={confirmTarget !== null}
                description="Do you really want to remove this file?"
                onCancel={onCancelRemove}
                onConfirm={onConfirmRemove}
            />
        </>
    );
}
