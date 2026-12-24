import { useRef, useState } from 'react';
import { Box, Slider, Typography } from '@mui/material';
import PlayIcon from '@mui/icons-material/PlayArrowTwoTone';
import PauseIcon from '@mui/icons-material/PauseTwoTone';
import MusicIcon from '@mui/icons-material/MusicNoteTwoTone';
import { OverlayIcon, TooltipButton } from 'components';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import { PLAY_BUTTON_SX } from '../PreviewDialog.model';
import { PREVIEW_FRAME_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { formatMediaTime } from './mediaTime';

export function PreviewMedia({ file, kind }: { file: ResolvedPreviewFile; kind: 'video' | 'audio' }) {
    const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null);
    const [broken, setBroken] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);
    if (broken) return <PreviewError file={file} />;

    const toggle = () => {
        const media = mediaRef.current;
        if (!media) return;
        if (media.paused || media.ended) void media.play().catch(() => setPlaying(false));
        else media.pause();
    };

    const seek = (value: number) => {
        const media = mediaRef.current;
        if (!media || !Number.isFinite(media.duration)) return;
        media.currentTime = value;
        setTime(value);
    };

    const mediaEvents = {
        src: file.src,
        preload: 'metadata',
        onPlay: () => setPlaying(true),
        onPause: () => setPlaying(false),
        onEnded: () => setPlaying(false),
        onError: () => setBroken(true),
        onTimeUpdate: () => setTime(mediaRef.current?.currentTime ?? 0),
        onLoadedMetadata: () => setDuration(mediaRef.current?.duration ?? 0),
        onDurationChange: () => setDuration(mediaRef.current?.duration ?? 0),
    } as const;

    const isAudio = kind === 'audio';

    return (
        <Box
            sx={{
                ...(isAudio ? PREVIEW_FRAME_SX : { position: 'relative', height: '100%', borderRadius: 1 }),
                overflow: 'hidden',
                '&:hover .preview-play, &:focus-within .preview-play, &:hover .preview-seek, &:focus-within .preview-seek':
                    { opacity: 1 },
            }}
        >
            {isAudio ? (
                <>
                    <Box component="audio" ref={mediaRef} {...mediaEvents} sx={{ display: 'none' }} />
                    <Box
                        onClick={toggle}
                        sx={{
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 1,
                            px: 3,
                            color: 'text.secondary',
                            cursor: 'pointer',
                            textAlign: 'center',
                        }}
                    >
                        <MusicIcon sx={{ fontSize: 96, opacity: 0.6, mb: 8 }} />
                        {file.label && (
                            <Typography variant="body2" sx={{ maxWidth: '100%', overflowWrap: 'anywhere' }}>
                                {file.label}
                            </Typography>
                        )}
                    </Box>
                </>
            ) : (
                <Box
                    component="video"
                    ref={mediaRef}
                    {...mediaEvents}
                    playsInline
                    disablePictureInPicture
                    disableRemotePlayback
                    controlsList="nodownload noplaybackrate noremoteplayback"
                    onClick={toggle}
                    {...PROTECTED_IMAGE_PROPS}
                    sx={{
                        ...PROTECTED_IMAGE_STYLE,
                        display: 'block',
                        height: '100%',
                        width: 'auto',
                        flexShrink: 0,
                        objectFit: 'cover',
                        bgcolor: 'action.hover',
                        cursor: 'pointer',
                    }}
                />
            )}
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
            <Box
                className="preview-seek"
                sx={(theme) => ({
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    zIndex: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    px: 2,
                    py: 0.5,
                    color: 'common.white',
                    background: 'linear-gradient(transparent, rgba(0, 0, 0, 0.6))',
                    opacity: isAudio || !playing ? 1 : 0,
                    transition: theme.transitions.create('opacity'),
                })}
            >
                <Slider
                    size="small"
                    aria-label="seek"
                    min={0}
                    max={duration || 0}
                    step={0.1}
                    value={Math.min(time, duration || 0)}
                    disabled={!duration}
                    onChange={(_, value) => seek(value as number)}
                    sx={{ color: 'common.white', flex: 1 }}
                />
                <Typography variant="caption" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                    {`${formatMediaTime(time)} / ${formatMediaTime(duration)}`}
                </Typography>
            </Box>
        </Box>
    );
}
