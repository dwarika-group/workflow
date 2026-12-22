import { Checkbox } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import type { Components } from 'react-markdown';

export function createMarkdownComponents(theme: Theme): Components {
    return {
        input: ({ checked }) => (
            <Checkbox
                checked={!!checked}
                disabled
                size="small"
                sx={{
                    p: 0,
                    width: '20px',
                    flexShrink: 0,
                    '& svg': { fontSize: '0.875rem' },
                }}
            />
        ),
        a: ({ children }) => <a style={{ pointerEvents: 'none' }}>{children}</a>,
        img: ({ src, alt, title }) => (
            <img
                src={src}
                alt={alt ?? ''}
                title={title}
                {...PROTECTED_IMAGE_PROPS}
                style={{ maxWidth: '100%', ...PROTECTED_IMAGE_STYLE }}
            />
        ),
        table: ({ children }) => (
            <table
                style={{
                    borderCollapse: 'separate',
                    borderSpacing: 0,
                    width: '100%',
                    tableLayout: 'fixed',
                    wordBreak: 'break-word',
                    borderRadius: theme.shape.borderRadius,
                    overflow: 'hidden',
                    transform: 'translateZ(0)',
                    boxShadow: `0 0 0 1px ${theme.palette.divider}`,
                    marginBottom: 4,
                }}
            >
                {children}
            </table>
        ),
    };
}
