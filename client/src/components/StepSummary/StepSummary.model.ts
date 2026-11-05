import type { Theme } from '@mui/material/styles';

export const stepNameSx = {
    m: 0,
    flex: 1,
    minWidth: 0,
    wordBreak: 'break-word',
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    minHeight: (theme: Theme) => `calc(${theme.typography.caption.lineHeight} * 2em)`,
} as const;
