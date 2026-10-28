import { Box, Typography } from '@mui/material';
import type { AutocompleteRenderGroupParams } from '@mui/material/Autocomplete';

export const groupHeaderBoxSx = {
    display: 'flex',
    alignItems: 'center',
    pl: 0.5,
    pr: 1,
    py: '6px',
    bgcolor: 'background.paper',
    position: 'sticky',
    top: -8,
    zIndex: 1,
    borderBottom: '1px solid',
    borderColor: 'divider',
} as const;

export const groupLabelSx = {
    flex: 1,
    fontWeight: 700,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'text.secondary',
    fontSize: '0.78rem',
    lineHeight: 1.5,
    margin: 0,
} as const;

export function renderPickerGroup(params: AutocompleteRenderGroupParams) {
    return (
        <li key={params.key}>
            <Box sx={{ ...groupHeaderBoxSx, pl: 1.5 }}>
                <Typography component="p" sx={groupLabelSx}>
                    {params.group}
                </Typography>
            </Box>
            <ul style={{ padding: 0, margin: 0 }}>{params.children}</ul>
        </li>
    );
}
