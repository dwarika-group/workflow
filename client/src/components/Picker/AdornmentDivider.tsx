import { Divider } from '@mui/material';

export function AdornmentDivider({ symmetric = false }: { symmetric?: boolean } = {}) {
    return (
        <Divider
            orientation="vertical"
            sx={{ height: '1.4375em', flexShrink: 0, ml: symmetric ? 1.5 : 0.5, mr: 1.5, my: 0.5 }}
        />
    );
}
