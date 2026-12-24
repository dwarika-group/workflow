import { Box } from '@mui/material';
import type { ReactNode } from 'react';

export const CODE_FONT = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export function CodeBlock({ children }: { children: ReactNode }) {
    return (
        <Box
            component="pre"
            sx={{
                m: 0,
                p: 1.5,
                bgcolor: 'action.hover',
                borderRadius: 1,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                userSelect: 'text',
            }}
        >
            <Box component="code" sx={{ fontFamily: CODE_FONT, fontSize: '0.8125rem', lineHeight: 1.6 }}>
                {children}
            </Box>
        </Box>
    );
}
