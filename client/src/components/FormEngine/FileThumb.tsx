import { Box, CircularProgress } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import { TooltipButton, OverlayIcon } from 'components';

export function FileThumb({
    previewUrl,
    onRemove,
    label,
}: {
    previewUrl?: string;
    onRemove: () => void;
    label: string;
}) {
    return (
        <Box sx={{ position: 'relative', width: 112, height: 112, flexShrink: 0 }}>
            <Box
                sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: 1,
                    overflow: 'hidden',
                    bgcolor: 'action.hover',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {previewUrl ? (
                    <Box
                        component="img"
                        src={previewUrl}
                        alt=""
                        {...PROTECTED_IMAGE_PROPS}
                        sx={{ width: '100%', height: '100%', objectFit: 'cover', ...PROTECTED_IMAGE_STYLE }}
                    />
                ) : (
                    <CircularProgress size={20} />
                )}
            </Box>
            <Box sx={{ position: 'absolute', top: 4, right: 4, transform: 'scale(0.6)', transformOrigin: 'top right' }}>
                <OverlayIcon>
                    <TooltipButton label="Delete" aria-label={label} color="error" onClick={onRemove} sx={{ p: 0.5 }}>
                        <DeleteIcon sx={{ fontSize: '2rem' }} />
                    </TooltipButton>
                </OverlayIcon>
            </Box>
        </Box>
    );
}
