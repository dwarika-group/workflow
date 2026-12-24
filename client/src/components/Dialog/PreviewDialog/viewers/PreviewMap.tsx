import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';
import ZoomInIcon from '@mui/icons-material/AddTwoTone';
import ZoomOutIcon from '@mui/icons-material/RemoveTwoTone';
import RecenterIcon from '@mui/icons-material/MyLocationTwoTone';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OverlayIcon, TooltipButton } from 'components';
import type { PreviewLocation } from 'providers/PreviewProvider/PreviewProvider.types';
import { MAP_ZOOM } from '../PreviewDialog.model';

export function PreviewMap({ location }: { location: PreviewLocation }) {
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
