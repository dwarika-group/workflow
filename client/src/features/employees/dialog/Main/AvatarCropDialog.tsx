import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Box, CircularProgress, Slider, Stack, Typography } from '@mui/material';
import { ContentDialog, FieldValidity } from 'components';
import { APP_SPACING } from 'config/theme';
import { CENTERED_PHOTO, cropAvatar, getPhotoCrop, movePhoto, zoomPhotoAt } from './AvatarCropDialog.model';
import type { PhotoPosition, PhotoSize } from './AvatarCropDialog.model';

interface AvatarCropDialogProps {
    file: File;
    onCancel: () => void;
    onConfirm: (file: File) => void;
}

const KEYBOARD_OFFSETS: Record<string, PhotoPosition> = {
    ArrowLeft: { x: -0.025, y: 0 },
    ArrowRight: { x: 0.025, y: 0 },
    ArrowUp: { x: 0, y: -0.025 },
    ArrowDown: { x: 0, y: 0.025 },
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

const clampZoom = (zoom: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));

const midpoint = (a: PhotoPosition, b: PhotoPosition): PhotoPosition => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
});

const distance = (a: PhotoPosition, b: PhotoPosition): number => Math.hypot(a.x - b.x, a.y - b.y);

const relativePosition = ({ x, y }: PhotoPosition, rect: DOMRect): PhotoPosition => ({
    x: (x - rect.left) / rect.width,
    y: (y - rect.top) / rect.height,
});

const GRID_LINES = Array.from({ length: 2 }, (_, i) => (i + 1) * (100 / 3));

export function AvatarCropDialog({ file, onCancel, onConfirm }: AvatarCropDialogProps) {
    const [url, setUrl] = useState('');
    const [photo, setPhoto] = useState<PhotoSize | null>(null);
    const [{ position, zoom }, setViewport] = useState({ position: CENTERED_PHOTO, zoom: MIN_ZOOM });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const imageRef = useRef<HTMLImageElement>(null);
    const cropRef = useRef<HTMLDivElement>(null);
    const pointers = useRef(new Map<number, PhotoPosition>());

    useEffect(() => {
        const source = URL.createObjectURL(file);
        setUrl(source);
        return () => URL.revokeObjectURL(source);
    }, [file]);

    useEffect(() => {
        const element = cropRef.current;
        if (!element || !photo || saving) return;

        const handleWheel = (event: WheelEvent) => {
            event.preventDefault();
            if (pointers.current.size) return;
            const rect = element.getBoundingClientRect();
            if (!rect.width) return;
            const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
            const anchor = relativePosition({ x: event.clientX, y: event.clientY }, rect);
            setViewport((current) => {
                const nextZoom = clampZoom(current.zoom * Math.exp(-delta * 0.002));
                return {
                    zoom: nextZoom,
                    position: zoomPhotoAt(photo, current.position, current.zoom, nextZoom, anchor),
                };
            });
        };

        element.addEventListener('wheel', handleWheel, { passive: false });
        return () => element.removeEventListener('wheel', handleWheel);
    }, [photo, saving]);

    const crop = photo && getPhotoCrop(photo, zoom, position);

    const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (!photo || saving || event.button !== 0 || pointers.current.size >= 2) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const previous = pointers.current.get(event.pointerId);
        if (!photo || !previous || saving) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (!rect.width) return;

        const next = { x: event.clientX, y: event.clientY };
        pointers.current.set(event.pointerId, next);
        const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
        if (!other) {
            const offset = { x: (next.x - previous.x) / rect.width, y: (next.y - previous.y) / rect.height };
            setViewport((current) => ({
                ...current,
                position: movePhoto(photo, current.zoom, current.position, offset),
            }));
            return;
        }

        const previousDistance = distance(previous, other);
        if (!previousDistance) return;
        const scale = distance(next, other) / previousDistance;
        const previousAnchor = relativePosition(midpoint(previous, other), rect);
        const nextAnchor = relativePosition(midpoint(next, other), rect);
        setViewport((current) => {
            const nextZoom = clampZoom(current.zoom * scale);
            return {
                zoom: nextZoom,
                position: zoomPhotoAt(photo, current.position, current.zoom, nextZoom, previousAnchor, nextAnchor),
            };
        });
    };

    const endPointer = (event: PointerEvent<HTMLDivElement>) => {
        pointers.current.delete(event.pointerId);
    };

    const handleConfirm = async () => {
        const image = imageRef.current;
        if (!crop || !image || saving) return;
        setSaving(true);
        setError('');
        try {
            const cropped = await cropAvatar(image, file, crop);
            if (imageRef.current === image) onConfirm(cropped);
        } catch {
            setError('Could not crop the photo.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <ContentDialog
            isOpen
            title="Crop profile photo"
            confirmLabel="Use photo"
            maxWidth="xs"
            onCancel={onCancel}
            onConfirm={handleConfirm}
            confirmDisabled={saving}
            cancelDisabled={saving}
        >
            <FieldValidity valid={crop !== null} />
            <Stack spacing={APP_SPACING} sx={{ alignItems: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                    Drag to position the photo. Scroll or pinch to zoom.
                </Typography>
                <Box
                    ref={cropRef}
                    role="group"
                    aria-label="Photo position. Use the arrow keys to reposition."
                    tabIndex={crop ? 0 : undefined}
                    onKeyDown={(event) => {
                        const offset = KEYBOARD_OFFSETS[event.key];
                        if (!photo || saving || !offset) return;
                        event.preventDefault();
                        setViewport((current) => ({
                            ...current,
                            position: movePhoto(photo, current.zoom, current.position, offset),
                        }));
                    }}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={endPointer}
                    onPointerCancel={endPointer}
                    onLostPointerCapture={endPointer}
                    sx={{
                        position: 'relative',
                        width: '100%',
                        maxWidth: 360,
                        aspectRatio: '1 / 1',
                        overflow: 'hidden',
                        touchAction: 'none',
                        cursor: crop && !saving ? 'grab' : 'default',
                        '&:active': { cursor: crop && !saving ? 'grabbing' : 'default' },
                        bgcolor: 'action.hover',
                        display: 'grid',
                        placeItems: 'center',
                    }}
                >
                    {!crop && !error && <CircularProgress aria-label="Loading photo" size={24} />}
                    {url && (
                        <Box
                            component="img"
                            alt=""
                            ref={imageRef}
                            src={url}
                            draggable={false}
                            onLoad={(event) => {
                                const { naturalWidth, naturalHeight } = event.currentTarget;
                                setPhoto({ width: naturalWidth, height: naturalHeight });
                            }}
                            onError={() => setError('Could not open this photo.')}
                            sx={{
                                position: 'absolute',
                                visibility: crop ? 'visible' : 'hidden',
                                pointerEvents: 'none',
                                maxWidth: 'none',
                                ...(crop &&
                                    photo && {
                                        width: `${(photo.width / crop.size) * 100}%`,
                                        left: `${(-crop.left / crop.size) * 100}%`,
                                        top: `${(-crop.top / crop.size) * 100}%`,
                                    }),
                            }}
                        />
                    )}
                    {crop && (
                        <Box
                            aria-hidden
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                pointerEvents: 'none',
                                overflow: 'hidden',
                                borderRadius: '50%',
                                border: '1px solid rgba(255, 255, 255, 0.85)',
                                boxShadow: '0 0 0 999px rgba(0, 0, 0, 0.55)',
                            }}
                        >
                            {GRID_LINES.map((line) => (
                                <Box
                                    key={line}
                                    sx={{
                                        position: 'absolute',
                                        inset: 0,
                                        '&::before, &::after': {
                                            content: '""',
                                            position: 'absolute',
                                            bgcolor: 'rgba(255, 255, 255, 0.65)',
                                        },
                                        '&::before': { left: `${line}%`, top: 0, bottom: 0, width: '1px' },
                                        '&::after': { top: `${line}%`, left: 0, right: 0, height: '1px' },
                                    }}
                                />
                            ))}
                        </Box>
                    )}
                </Box>
                <Box sx={{ width: '100%', maxWidth: 360 }}>
                    <Typography variant="body2" id="avatar-crop-zoom">
                        Zoom
                    </Typography>
                    <Slider
                        aria-labelledby="avatar-crop-zoom"
                        value={zoom}
                        min={MIN_ZOOM}
                        max={MAX_ZOOM}
                        step={0.05}
                        disabled={!crop || saving}
                        onChange={(_, value) => {
                            if (!photo) return;
                            setViewport((current) => ({
                                zoom: value,
                                position: zoomPhotoAt(photo, current.position, current.zoom, value, CENTERED_PHOTO),
                            }));
                        }}
                    />
                    {error && (
                        <Typography role="alert" variant="body2" color="error">
                            {error}
                        </Typography>
                    )}
                </Box>
            </Stack>
        </ContentDialog>
    );
}
