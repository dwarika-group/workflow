import { Box, Tooltip, Typography } from '@mui/material';
import type { TooltipProps } from '@mui/material';
import type { ReactNode } from 'react';

const TEXT_LIMIT = 25;

function truncateText(text: string) {
    const characters = Array.from(text);
    return characters.length > TEXT_LIMIT ? `${characters.slice(0, TEXT_LIMIT - 1).join('')}…` : text;
}

type DetailsTooltipProps = Pick<TooltipProps, 'children' | 'placement' | 'enterDelay'> & {
    rows: ReactNode;
};

export function DetailsTooltip({ rows, children, ...props }: DetailsTooltipProps) {
    return (
        <Tooltip
            {...props}
            title={
                <Box component="ul" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, m: 0, p: 1.5 }}>
                    {rows}
                </Box>
            }
            slotProps={{
                tooltip: {
                    sx: {
                        maxWidth: 'min(320px, calc(100vw - 24px))',
                        width: 'max-content',
                        boxSizing: 'border-box',
                        p: 0,
                    },
                },
            }}
        >
            {children}
        </Tooltip>
    );
}

export function DetailsTooltipRow({
    leading,
    primaryText,
    secondaryText,
    disabled = false,
}: {
    leading: ReactNode;
    primaryText: string;
    secondaryText?: string;
    disabled?: boolean;
}) {
    return (
        <Box
            component="li"
            aria-disabled={disabled || undefined}
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                opacity: (theme) => (disabled ? theme.palette.action.disabledOpacity : 1),
            }}
        >
            {leading}
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography variant="body2">{truncateText(primaryText)}</Typography>
                {secondaryText && (
                    <Typography variant="caption" component="p" sx={{ m: 0 }}>
                        {truncateText(secondaryText)}
                    </Typography>
                )}
            </Box>
        </Box>
    );
}
